import crypto from 'crypto';
import express from 'express';
import multer from 'multer';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../database/index.ts';
import {
  academicYears,
  achievementCategories,
  auditLogs,
  categoryRoutingMatrix,
  externalAchievements,
  notifications,
  odRequests,
  odRosterStudents,
  portfolioEntries,
  studentProfiles,
  users,
} from '../../database/schema.ts';
import {
  type AuthRequest,
  requireAuth,
  requireReviewQueue,
  requireRole,
} from '../../backend/middleware/auth.ts';
import {
  canVerifySubmission,
  detectOdOverlaps,
  formatProvenanceLabel,
  resolveVerifierForCategory,
  sanitizeExternalUrl,
  validateExternalSubmission,
  validateVerificationDecision,
} from '../../frontend/src/domain/rules.ts';
import { isValidPortfolioTheme } from '../../frontend/src/domain/themes.ts';
import {
  createSignedEvidenceToken,
  MAX_EVIDENCE_BYTES,
  resolveSignedEvidenceFile,
  saveEvidenceFile,
} from '../../backend/services/storageService.ts';
import { buildPortfolioTranscriptPdf } from '../../backend/services/pdfService.ts';
import { syncOdLifecycleTransitions } from '../../backend/services/schedulerService.ts';
import {
  sendOdApprovalEmail,
  verifyOdDecisionToken,
} from '../../backend/services/emailService.ts';
import { syncPrincipalEmailReplies } from '../../backend/services/emailReplyService.ts';
import type {
  AdminAnalyticsPayload,
  AchievementLevel,
  DirectoryStudentItem,
  ExternalSubmissionItem,
  OdRequestItem,
  PortfolioEntryItem,
  RoutingMatrixRow,
  StudentPortfolioHeader,
  UserRole,
} from '../../frontend/src/types/crest.ts';

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_EVIDENCE_BYTES },
});

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || '127.0.0.1').slice(0, 64);
}

// ---------- AUTH (Firebase Google SSO only) ----------

router.post('/auth/session', requireAuth, (req: AuthRequest, res) => {
  return res.json({ success: true, data: { user: req.authUser } });
});

router.patch('/users/me/preferences', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    portfolioTheme: z.string().optional(),
    portraitUrl: z.string().max(1_500_000).nullable().optional(),
    portfolioBio: z.string().max(420).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid theme or portfolio preferences payload.' },
    });
  }

  const { portfolioTheme, portraitUrl, portfolioBio } = parsed.data;
  if (portfolioTheme !== undefined && !isValidPortfolioTheme(portfolioTheme)) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_THEME', message: 'Unrecognized portfolio theme identifier.' },
    });
  }

  if (portraitUrl !== undefined && portraitUrl !== null && portraitUrl.trim().length > 0) {
    const trimmed = portraitUrl.trim();
    const isSafe =
      trimmed.startsWith('/src/assets/images/') ||
      trimmed.startsWith('https://') ||
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed);
    if (!isSafe) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_PORTRAIT',
          message: 'Portrait must be a curated studio image, HTTPS image URL, or uploaded PNG/JPEG/WEBP photo.',
        },
      });
    }
  }

  try {
    const userId = req.authUser!.id;
    if (portfolioTheme !== undefined) {
      await db.update(users).set({ portfolioTheme }).where(eq(users.id, userId));
    }

    if (
      req.authUser!.role === 'STUDENT' &&
      (portraitUrl !== undefined || portfolioBio !== undefined)
    ) {
      const profileUpdate: { portraitUrl?: string | null; portfolioBio?: string | null } = {};
      if (portraitUrl !== undefined) {
        profileUpdate.portraitUrl = portraitUrl && portraitUrl.trim() ? portraitUrl.trim() : null;
      }
      if (portfolioBio !== undefined) {
        profileUpdate.portfolioBio =
          portfolioBio && portfolioBio.trim() ? portfolioBio.trim() : null;
      }
      await db
        .update(studentProfiles)
        .set(profileUpdate)
        .where(eq(studentProfiles.userId, userId));
    }

    const updatedUser: typeof req.authUser = {
      ...req.authUser!,
      portfolioTheme: portfolioTheme ?? req.authUser!.portfolioTheme,
      studentProfile: req.authUser!.studentProfile
        ? {
            ...req.authUser!.studentProfile,
            portraitUrl:
              portraitUrl !== undefined
                ? portraitUrl && portraitUrl.trim()
                  ? portraitUrl.trim()
                  : null
                : req.authUser!.studentProfile.portraitUrl,
            portfolioBio:
              portfolioBio !== undefined
                ? portfolioBio && portfolioBio.trim()
                  ? portfolioBio.trim()
                  : null
                : req.authUser!.studentProfile.portfolioBio,
          }
        : null,
    };

    return res.json({ success: true, data: { user: updatedUser } });
  } catch (error) {
    console.error('Failed to update user preferences:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PREFERENCES_ERROR', message: 'Unable to save theme preferences.' },
    });
  }
});

router.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
  return res.json({ success: true, data: req.authUser });
});

// ---------- SHARED METADATA ----------

router.get('/meta', requireAuth, async (_req, res) => {
  try {
    const [years, cats, routing, faculty] = await Promise.all([
      db.select().from(academicYears).orderBy(desc(academicYears.startDate)),
      db
        .select()
        .from(achievementCategories)
        .where(eq(achievementCategories.isActive, true))
        .orderBy(asc(achievementCategories.name)),
      db.select().from(categoryRoutingMatrix),
      db
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          role: users.role,
          canReviewQueue: users.canReviewQueue,
          institutionalId: users.institutionalId,
        })
        .from(users)
        .where(and(inArray(users.role, ['TEACHER', 'ADMIN']), eq(users.isActive, true)))
        .orderBy(asc(users.fullName)),
    ]);

    const facultyById = new Map(faculty.map((f) => [f.id, f]));
    const categoriesWithPrimary = cats.map((cat) => {
      const primary = routing.find((r) => r.categoryId === cat.id && r.isPrimary);
      const verifier = primary ? facultyById.get(primary.verifierId) : undefined;
      return {
        ...cat,
        primaryVerifier:
          primary && verifier
            ? {
                id: verifier.id,
                fullName: verifier.fullName,
                departmentLabel: primary.departmentLabel,
              }
            : null,
      };
    });

    return res.json({
      success: true,
      data: {
        academicYears: years,
        categories: categoriesWithPrimary,
        faculty,
      },
    });
  } catch (error) {
    console.error('Failed to load metadata:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'META_ERROR', message: 'Failed to load institutional reference data.' },
    });
  }
});

// ---------- PORTFOLIO SHOWCASE & PDF EXPORT ----------

async function resolveTargetStudentId(
  req: AuthRequest,
  rawStudentId: string
): Promise<{ studentId?: string; status?: number; code?: string; message?: string }> {
  const actor = req.authUser!;
  const targetId = rawStudentId === 'me' ? actor.id : rawStudentId;

  if (!z.string().uuid().safeParse(targetId).success) {
    return { status: 400, code: 'INVALID_STUDENT_ID', message: 'Invalid student identifier.' };
  }

  if (actor.role === 'STUDENT' && targetId !== actor.id) {
    return {
      status: 403,
      code: 'PORTFOLIO_FORBIDDEN',
      message: 'Students may only access their own verified portfolio.',
    };
  }

  return { studentId: targetId };
}

async function fetchStudentPortfolioHeader(
  studentId: string,
  includePending: boolean
): Promise<StudentPortfolioHeader | null> {
  const rows = await db
    .select({
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      institutionalId: users.institutionalId,
      rollNumber: studentProfiles.rollNumber,
      grade: studentProfiles.grade,
      section: studentProfiles.section,
      house: studentProfiles.house,
      academicFocus: studentProfiles.academicFocus,
      portraitUrl: studentProfiles.portraitUrl,
      portfolioBio: studentProfiles.portfolioBio,
      portfolioTheme: users.portfolioTheme,
      enrollmentYear: studentProfiles.enrollmentYear,
      shareToken: studentProfiles.shareToken,
      shareEnabled: studentProfiles.shareEnabled,
    })
    .from(users)
    .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .where(eq(users.id, studentId))
    .limit(1);

  const student = rows[0];
  if (!student) return null;

  const entries = await db
    .select({ sourceType: portfolioEntries.sourceType })
    .from(portfolioEntries)
    .where(
      and(eq(portfolioEntries.studentId, studentId), eq(portfolioEntries.isRevoked, false))
    );

  let pendingCount: number | undefined;
  if (includePending) {
    const pendingRows = await db
      .select({ id: externalAchievements.id })
      .from(externalAchievements)
      .where(
        and(
          eq(externalAchievements.studentId, studentId),
          inArray(externalAchievements.status, ['PENDING_VERIFICATION', 'CLARIFICATION_REQUESTED'])
        )
      );
    pendingCount = pendingRows.length;
  }

  return {
    userId: student.userId,
    fullName: student.fullName,
    email: student.email,
    institutionalId: student.institutionalId,
    rollNumber: student.rollNumber,
    grade: student.grade,
    section: student.section,
    house: student.house,
    academicFocus: student.academicFocus,
    portraitUrl: student.portraitUrl,
    portfolioBio: student.portfolioBio,
    portfolioTheme: student.portfolioTheme,
    enrollmentYear: student.enrollmentYear,
    verifiedCount: entries.length,
    schoolOdCount: entries.filter((e) => e.sourceType === 'SCHOOL_OD').length,
    externalVerifiedCount: entries.filter((e) => e.sourceType === 'EXTERNAL_VERIFIED').length,
    pendingCount,
    ...(includePending
      ? {
          shareToken: student.shareToken,
          shareEnabled: Boolean(student.shareEnabled),
        }
      : {}),
  };
}

async function fetchVerifiedPortfolioEntries(
  studentId: string,
  filters: {
    year?: string;
    categoryId?: string;
    sourceType?: string;
    level?: string;
    sort?: string;
  }
): Promise<PortfolioEntryItem[]> {
  const conditions = [
    eq(portfolioEntries.studentId, studentId),
    eq(portfolioEntries.isRevoked, false),
  ];

  if (filters.year && z.string().uuid().safeParse(filters.year).success) {
    conditions.push(eq(portfolioEntries.academicYearId, filters.year));
  }
  if (filters.categoryId && z.string().uuid().safeParse(filters.categoryId).success) {
    conditions.push(eq(portfolioEntries.categoryId, filters.categoryId));
  }
  if (filters.sourceType === 'SCHOOL_OD' || filters.sourceType === 'EXTERNAL_VERIFIED') {
    conditions.push(eq(portfolioEntries.sourceType, filters.sourceType));
  }
  const validLevels: AchievementLevel[] = [
    'INTERNATIONAL',
    'NATIONAL',
    'STATE',
    'REGIONAL',
    'DISTRICT',
    'INTER_SCHOOL',
  ];
  if (filters.level && validLevels.includes(filters.level as AchievementLevel)) {
    conditions.push(eq(portfolioEntries.achievementLevel, filters.level as AchievementLevel));
  }

  const orderClause =
    filters.sort === 'oldest'
      ? asc(portfolioEntries.eventDate)
      : desc(portfolioEntries.eventDate);

  const rows = await db
    .select({
      id: portfolioEntries.id,
      studentId: portfolioEntries.studentId,
      academicYearId: portfolioEntries.academicYearId,
      academicYearLabel: academicYears.label,
      categoryId: portfolioEntries.categoryId,
      categoryName: achievementCategories.name,
      categorySlug: achievementCategories.slug,
      categoryAccent: achievementCategories.accentColor,
      sourceType: portfolioEntries.sourceType,
      odRequestId: portfolioEntries.odRequestId,
      externalAchievementId: portfolioEntries.externalAchievementId,
      title: portfolioEntries.title,
      achievementLevel: portfolioEntries.achievementLevel,
      outcomeSummary: portfolioEntries.outcomeSummary,
      eventDate: portfolioEntries.eventDate,
      verifierId: portfolioEntries.verifierId,
      verifierName: users.fullName,
      provenanceLabel: portfolioEntries.provenanceLabel,
      galleryUrls: portfolioEntries.galleryUrls,
      verificationTimestamp: portfolioEntries.verificationTimestamp,
      isRevoked: portfolioEntries.isRevoked,
      revokedReason: portfolioEntries.revokedReason,
    })
    .from(portfolioEntries)
    .innerJoin(academicYears, eq(academicYears.id, portfolioEntries.academicYearId))
    .innerJoin(achievementCategories, eq(achievementCategories.id, portfolioEntries.categoryId))
    .innerJoin(users, eq(users.id, portfolioEntries.verifierId))
    .where(and(...conditions))
    .orderBy(orderClause, desc(portfolioEntries.verificationTimestamp));

  return rows.map((r) => ({
    ...r,
    galleryUrls: Array.isArray(r.galleryUrls) ? r.galleryUrls.filter((u): u is string => typeof u === 'string') : [],
    verificationTimestamp: r.verificationTimestamp.toISOString(),
  }));
}

router.get('/portfolios/:studentId', requireAuth, async (req: AuthRequest, res) => {
  const resolved = await resolveTargetStudentId(req, req.params.studentId);
  if (!resolved.studentId) {
    return res.status(resolved.status!).json({
      success: false,
      error: { code: resolved.code, message: resolved.message },
    });
  }

  try {
    const isOwner = req.authUser!.id === resolved.studentId;
    const header = await fetchStudentPortfolioHeader(resolved.studentId, isOwner);
    if (!header) {
      return res.status(404).json({
        success: false,
        error: { code: 'STUDENT_NOT_FOUND', message: 'Student portfolio profile not found.' },
      });
    }
    return res.json({ success: true, data: header });
  } catch (error) {
    console.error('Portfolio header fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PORTFOLIO_ERROR', message: 'Unable to load student portfolio.' },
    });
  }
});

router.get('/portfolios/:studentId/achievements', requireAuth, async (req: AuthRequest, res) => {
  const resolved = await resolveTargetStudentId(req, req.params.studentId);
  if (!resolved.studentId) {
    return res.status(resolved.status!).json({
      success: false,
      error: { code: resolved.code, message: resolved.message },
    });
  }

  try {
    const items = await fetchVerifiedPortfolioEntries(resolved.studentId, {
      year: typeof req.query.year === 'string' ? req.query.year : undefined,
      categoryId: typeof req.query.category_id === 'string' ? req.query.category_id : undefined,
      sourceType: typeof req.query.source_type === 'string' ? req.query.source_type : undefined,
      level: typeof req.query.level === 'string' ? req.query.level : undefined,
      sort: typeof req.query.sort === 'string' ? req.query.sort : undefined,
    });
    return res.json({
      success: true,
      data: { items },
      meta: { page: 1, limit: items.length || 20, total: items.length },
    });
  } catch (error) {
    console.error('Portfolio achievements fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PORTFOLIO_ERROR', message: 'Unable to load verified achievements.' },
    });
  }
});

router.get('/portfolios/:studentId/export-pdf', requireAuth, async (req: AuthRequest, res) => {
  const resolved = await resolveTargetStudentId(req, req.params.studentId);
  if (!resolved.studentId) {
    return res.status(resolved.status!).json({
      success: false,
      error: { code: resolved.code, message: resolved.message },
    });
  }

  try {
    const yearId = typeof req.query.year === 'string' ? req.query.year : undefined;
    const header = await fetchStudentPortfolioHeader(resolved.studentId, false);
    if (!header) {
      return res.status(404).json({
        success: false,
        error: { code: 'STUDENT_NOT_FOUND', message: 'Student profile not found.' },
      });
    }

    const entries = await fetchVerifiedPortfolioEntries(resolved.studentId, { year: yearId });
    let yearLabel: string | undefined;
    if (yearId && z.string().uuid().safeParse(yearId).success) {
      const yRows = await db
        .select({ label: academicYears.label })
        .from(academicYears)
        .where(eq(academicYears.id, yearId))
        .limit(1);
      yearLabel = yRows[0]?.label;
    }

    const pdfBuffer = await buildPortfolioTranscriptPdf(header, entries, yearLabel);
    const safeFilename = `CS-Crest-Transcript-${header.rollNumber.replace(/[^a-zA-Z0-9-_]/g, '')}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(pdfBuffer);
  } catch (error) {
    console.error('PDF export failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PDF_EXPORT_ERROR', message: 'Failed to generate institutional transcript PDF.' },
    });
  }
});

// ---------- PORTFOLIO SHARING (READ-ONLY LINK + QR) & MULTI-PHOTO GALLERY ----------

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_GALLERY_PHOTOS = 6;
const MAX_SINGLE_PHOTO_CHARS = 1_500_000;

function isSafeGalleryUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_SINGLE_PHOTO_CHARS) return false;
  if (trimmed.startsWith('/src/assets/images/')) return true;
  if (SAFE_IMAGE_DATA_URL_RE.test(trimmed)) return true;
  if (trimmed.startsWith('https://')) {
    try {
      const u = new URL(trimmed);
      return u.protocol === 'https:';
    } catch {
      return false;
    }
  }
  return false;
}

router.post(
  '/portfolios/me/share',
  requireAuth,
  requireRole('STUDENT'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      action: z.enum(['enable', 'disable', 'regenerate']),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid share action is required.' },
      });
    }

    try {
      const studentId = req.authUser!.id;
      const existing = await db
        .select({
          shareToken: studentProfiles.shareToken,
          shareEnabled: studentProfiles.shareEnabled,
        })
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, studentId))
        .limit(1);

      if (!existing[0]) {
        return res.status(404).json({
          success: false,
          error: { code: 'STUDENT_NOT_FOUND', message: 'Student profile not found.' },
        });
      }

      let nextToken = existing[0].shareToken;
      let nextEnabled = Boolean(existing[0].shareEnabled);

      if (parsed.data.action === 'disable') {
        nextEnabled = false;
      } else if (parsed.data.action === 'regenerate') {
        nextToken = crypto.randomBytes(18).toString('base64url');
        nextEnabled = true;
      } else {
        nextToken = nextToken || crypto.randomBytes(18).toString('base64url');
        nextEnabled = true;
      }

      await db
        .update(studentProfiles)
        .set({ shareToken: nextToken, shareEnabled: nextEnabled })
        .where(eq(studentProfiles.userId, studentId));

      return res.json({
        success: true,
        data: { shareToken: nextToken, shareEnabled: nextEnabled },
      });
    } catch (error) {
      console.error('Failed to update portfolio share settings:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'SHARE_ERROR', message: 'Unable to update portfolio sharing.' },
      });
    }
  }
);

router.patch(
  '/portfolios/me/achievements/:entryId/gallery',
  requireAuth,
  requireRole('STUDENT'),
  async (req: AuthRequest, res) => {
    const entryId = req.params.entryId;
    if (!z.string().uuid().safeParse(entryId).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ENTRY_ID', message: 'Invalid achievement entry identifier.' },
      });
    }

    const schema = z.object({
      galleryUrls: z.array(z.string()).max(MAX_GALLERY_PHOTOS),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Gallery may contain up to ${MAX_GALLERY_PHOTOS} photos.`,
        },
      });
    }

    const cleaned = parsed.data.galleryUrls.map((u) => u.trim()).filter(Boolean);
    if (cleaned.some((u) => !isSafeGalleryUrl(u))) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_GALLERY_IMAGE',
          message: 'Each photo must be a valid PNG, JPEG, WEBP image or HTTPS URL under 1MB.',
        },
      });
    }

    try {
      const studentId = req.authUser!.id;
      const found = await db
        .select({ id: portfolioEntries.id, studentId: portfolioEntries.studentId })
        .from(portfolioEntries)
        .where(eq(portfolioEntries.id, entryId))
        .limit(1);

      if (!found[0]) {
        return res.status(404).json({
          success: false,
          error: { code: 'ENTRY_NOT_FOUND', message: 'Achievement entry not found.' },
        });
      }
      if (found[0].studentId !== studentId) {
        return res.status(403).json({
          success: false,
          error: { code: 'FORBIDDEN', message: 'You can only edit photos on your own achievements.' },
        });
      }

      await db
        .update(portfolioEntries)
        .set({ galleryUrls: cleaned })
        .where(and(eq(portfolioEntries.id, entryId), eq(portfolioEntries.studentId, studentId)));

      return res.json({
        success: true,
        data: { id: entryId, galleryUrls: cleaned },
      });
    } catch (error) {
      console.error('Failed to update achievement gallery:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'GALLERY_ERROR', message: 'Unable to save achievement photos.' },
      });
    }
  }
);

// Public read-only showcase (no auth required, strictly sanitized output)
router.get('/public/portfolios/:token', async (req, res) => {
  const token = (req.params.token || '').trim();
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(token)) {
    return res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'This shared portfolio link is invalid or disabled.' },
    });
  }

  try {
    const profileRows = await db
      .select({
        userId: users.id,
        fullName: users.fullName,
        rollNumber: studentProfiles.rollNumber,
        grade: studentProfiles.grade,
        section: studentProfiles.section,
        house: studentProfiles.house,
        academicFocus: studentProfiles.academicFocus,
        portraitUrl: studentProfiles.portraitUrl,
        portfolioBio: studentProfiles.portfolioBio,
        portfolioTheme: users.portfolioTheme,
        enrollmentYear: studentProfiles.enrollmentYear,
      })
      .from(studentProfiles)
      .innerJoin(users, eq(users.id, studentProfiles.userId))
      .where(
        and(
          eq(studentProfiles.shareToken, token),
          eq(studentProfiles.shareEnabled, true),
          eq(users.isActive, true)
        )
      )
      .limit(1);

    const profile = profileRows[0];
    if (!profile) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'This shared portfolio link is invalid or disabled.' },
      });
    }

    const entries = await fetchVerifiedPortfolioEntries(profile.userId, { sort: 'newest' });

    return res.json({
      success: true,
      data: {
        header: {
          fullName: profile.fullName,
          rollNumber: profile.rollNumber,
          grade: profile.grade,
          section: profile.section,
          house: profile.house,
          academicFocus: profile.academicFocus,
          portraitUrl: profile.portraitUrl,
          portfolioBio: profile.portfolioBio,
          portfolioTheme: profile.portfolioTheme,
          enrollmentYear: profile.enrollmentYear,
          verifiedCount: entries.length,
          schoolOdCount: entries.filter((e) => e.sourceType === 'SCHOOL_OD').length,
          externalVerifiedCount: entries.filter((e) => e.sourceType === 'EXTERNAL_VERIFIED').length,
        },
        entries: entries.map((e) => ({
          id: e.id,
          academicYearLabel: e.academicYearLabel,
          categoryId: e.categoryId,
          categoryName: e.categoryName,
          categorySlug: e.categorySlug,
          categoryAccent: e.categoryAccent,
          sourceType: e.sourceType,
          title: e.title,
          achievementLevel: e.achievementLevel,
          outcomeSummary: e.outcomeSummary,
          eventDate: e.eventDate,
          verifierName: e.verifierName,
          provenanceLabel: e.provenanceLabel,
          verificationTimestamp: e.verificationTimestamp,
          galleryUrls: e.galleryUrls,
        })),
      },
    });
  } catch (error) {
    console.error('Public portfolio lookup failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PUBLIC_PORTFOLIO_ERROR', message: 'Unable to load shared portfolio.' },
    });
  }
});

// ---------- EXTERNAL ACHIEVEMENT SUBMISSION (PIPELINE 2) ----------

router.get(
  '/achievements/my-submissions',
  requireAuth,
  requireRole('STUDENT', 'ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select({
          id: externalAchievements.id,
          studentId: externalAchievements.studentId,
          academicYearId: externalAchievements.academicYearId,
          academicYearLabel: academicYears.label,
          categoryId: externalAchievements.categoryId,
          categoryName: achievementCategories.name,
          assignedVerifierId: externalAchievements.assignedVerifierId,
          assignedVerifierName: users.fullName,
          title: externalAchievements.title,
          organizingBody: externalAchievements.organizingBody,
          achievementDate: externalAchievements.achievementDate,
          achievementLevel: externalAchievements.achievementLevel,
          awardPosition: externalAchievements.awardPosition,
          description: externalAchievements.description,
          evidenceFileKey: externalAchievements.evidenceFileKey,
          evidenceMimeType: externalAchievements.evidenceMimeType,
          evidenceExternalUrl: externalAchievements.evidenceExternalUrl,
          status: externalAchievements.status,
          verifierRemarks: externalAchievements.verifierRemarks,
          submittedAt: externalAchievements.submittedAt,
          reviewedAt: externalAchievements.reviewedAt,
        })
        .from(externalAchievements)
        .innerJoin(academicYears, eq(academicYears.id, externalAchievements.academicYearId))
        .innerJoin(
          achievementCategories,
          eq(achievementCategories.id, externalAchievements.categoryId)
        )
        .innerJoin(users, eq(users.id, externalAchievements.assignedVerifierId))
        .where(eq(externalAchievements.studentId, req.authUser!.id))
        .orderBy(desc(externalAchievements.submittedAt));

      const items: ExternalSubmissionItem[] = rows.map((r) => ({
        ...r,
        submittedAt: r.submittedAt.toISOString(),
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      }));

      return res.json({ success: true, data: { items } });
    } catch (error) {
      console.error('Failed to fetch student submissions:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'SUBMISSIONS_ERROR', message: 'Unable to load your submissions.' },
      });
    }
  }
);

router.post(
  '/achievements/external',
  requireAuth,
  requireRole('STUDENT'),
  upload.single('evidence_file'),
  async (req: AuthRequest, res) => {
    const actor = req.authUser!;
    const body = req.body as Record<string, string | undefined>;
    const file = req.file;

    const validation = validateExternalSubmission({
      title: body.title ?? '',
      organizingBody: body.organizing_body ?? '',
      achievementDate: body.achievement_date ?? '',
      achievementLevel: body.achievement_level ?? '',
      awardPosition: body.award_position ?? '',
      categoryId: body.category_id ?? '',
      hasEvidenceFile: Boolean(file),
      evidenceExternalUrl: body.evidence_external_url ?? null,
    });

    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: validation.errors[0],
          details: validation.errors,
        },
      });
    }

    const urlCheck = sanitizeExternalUrl(body.evidence_external_url);
    let storedFile: { fileKey: string; mimeType: string } | null = null;
    if (file) {
      try {
        storedFile = saveEvidenceFile(file.buffer, file.mimetype);
      } catch (err) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_EVIDENCE_FILE',
            message: err instanceof Error ? err.message : 'Invalid documentary file.',
          },
        });
      }
    }

    try {
      const [currentYearRows, routingRows] = await Promise.all([
        db
          .select()
          .from(academicYears)
          .where(eq(academicYears.isCurrent, true))
          .limit(1),
        db
          .select({
            categoryId: categoryRoutingMatrix.categoryId,
            verifierId: categoryRoutingMatrix.verifierId,
            isPrimary: categoryRoutingMatrix.isPrimary,
            departmentLabel: categoryRoutingMatrix.departmentLabel,
            verifierActive: users.isActive,
          })
          .from(categoryRoutingMatrix)
          .innerJoin(users, eq(users.id, categoryRoutingMatrix.verifierId))
          .where(eq(categoryRoutingMatrix.categoryId, body.category_id!)),
      ]);

      const currentYear = currentYearRows[0];
      if (!currentYear) {
        return res.status(400).json({
          success: false,
          error: { code: 'NO_ACTIVE_YEAR', message: 'No active academic year configured.' },
        });
      }

      const route = resolveVerifierForCategory(routingRows, body.category_id!, actor.id);
      if (!route) {
        return res.status(422).json({
          success: false,
          error: {
            code: 'NO_CATEGORY_VERIFIER',
            message: 'No active faculty verifier is configured for the selected category.',
          },
        });
      }

      const created = await db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(externalAchievements)
          .values({
            studentId: actor.id,
            academicYearId: currentYear.id,
            categoryId: body.category_id!,
            assignedVerifierId: route.verifierId,
            title: body.title!.trim(),
            organizingBody: body.organizing_body!.trim(),
            achievementDate: body.achievement_date!,
            achievementLevel: body.achievement_level as AchievementLevel,
            awardPosition: body.award_position!.trim(),
            description: body.description?.trim() || null,
            evidenceFileKey: storedFile?.fileKey ?? null,
            evidenceMimeType: storedFile?.mimeType ?? null,
            evidenceExternalUrl: urlCheck.normalized,
            status: 'PENDING_VERIFICATION',
          })
          .returning();

        await tx.insert(notifications).values({
          recipientId: route.verifierId,
          type: 'VERIFICATION_ASSIGNED',
          title: 'New External Achievement Assigned',
          message: `${actor.fullName} submitted "${inserted.title}" for verification (${route.departmentLabel}).`,
          referenceType: 'EXTERNAL_ACHIEVEMENT',
          referenceId: inserted.id,
        });

        await tx.insert(auditLogs).values({
          actorId: actor.id,
          action: 'EXT_SUBMITTED',
          entityType: 'EXTERNAL_ACHIEVEMENT',
          entityId: inserted.id,
          previousState: null,
          newState: {
            status: inserted.status,
            categoryId: inserted.categoryId,
            assignedVerifierId: inserted.assignedVerifierId,
            title: inserted.title,
          },
          ipAddress: getClientIp(req),
        });

        return inserted;
      });

      const verifierRows = await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, route.verifierId))
        .limit(1);

      return res.status(201).json({
        success: true,
        data: {
          id: created.id,
          status: created.status,
          assignedVerifier: verifierRows[0]?.fullName ?? 'Assigned Verifier',
          departmentLabel: route.departmentLabel,
        },
      });
    } catch (error) {
      console.error('External achievement submission failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'SUBMISSION_ERROR', message: 'Unable to submit external achievement.' },
      });
    }
  }
);

router.put(
  '/achievements/external/:id',
  requireAuth,
  requireRole('STUDENT'),
  upload.single('evidence_file'),
  async (req: AuthRequest, res) => {
    const actor = req.authUser!;
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid achievement ID.' },
      });
    }

    try {
      const existingRows = await db
        .select()
        .from(externalAchievements)
        .where(eq(externalAchievements.id, id))
        .limit(1);
      const existing = existingRows[0];
      if (!existing || existing.studentId !== actor.id) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Submission not found.' },
        });
      }
      if (existing.status !== 'CLARIFICATION_REQUESTED') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'EDIT_NOT_PERMITTED',
            message: 'Only submissions marked Clarification Requested can be edited and resubmitted.',
          },
        });
      }

      const body = req.body as Record<string, string | undefined>;
      const file = req.file;

      let fileKey = existing.evidenceFileKey;
      let mimeType = existing.evidenceMimeType;
      if (file) {
        try {
          const saved = saveEvidenceFile(file.buffer, file.mimetype);
          fileKey = saved.fileKey;
          mimeType = saved.mimeType;
        } catch (err) {
          return res.status(400).json({
            success: false,
            error: {
              code: 'INVALID_EVIDENCE_FILE',
              message: err instanceof Error ? err.message : 'Invalid documentary file.',
            },
          });
        }
      }

      const nextUrl =
        body.evidence_external_url !== undefined
          ? body.evidence_external_url
          : existing.evidenceExternalUrl;
      const urlCheck = sanitizeExternalUrl(nextUrl);
      if (!urlCheck.valid) {
        return res.status(400).json({
          success: false,
          error: { code: 'INVALID_URL', message: urlCheck.error ?? 'Invalid URL.' },
        });
      }

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(externalAchievements)
          .set({
            title: body.title?.trim() || existing.title,
            organizingBody: body.organizing_body?.trim() || existing.organizingBody,
            achievementDate: body.achievement_date || existing.achievementDate,
            achievementLevel: (body.achievement_level as AchievementLevel) || existing.achievementLevel,
            awardPosition: body.award_position?.trim() || existing.awardPosition,
            description:
              body.description !== undefined ? body.description.trim() : existing.description,
            evidenceFileKey: fileKey,
            evidenceMimeType: mimeType,
            evidenceExternalUrl: urlCheck.normalized,
            status: 'PENDING_VERIFICATION',
            submittedAt: new Date(),
          })
          .where(eq(externalAchievements.id, id))
          .returning();

        await tx.insert(notifications).values({
          recipientId: existing.assignedVerifierId,
          type: 'VERIFICATION_ASSIGNED',
          title: 'Clarification Resubmitted for Review',
          message: `${actor.fullName} updated and resubmitted "${row.title}" for your review.`,
          referenceType: 'EXTERNAL_ACHIEVEMENT',
          referenceId: row.id,
        });

        await tx.insert(auditLogs).values({
          actorId: actor.id,
          action: 'EXT_RESUBMITTED',
          entityType: 'EXTERNAL_ACHIEVEMENT',
          entityId: row.id,
          previousState: { status: existing.status, title: existing.title },
          newState: { status: row.status, title: row.title },
          ipAddress: getClientIp(req),
        });

        return row;
      });

      return res.json({
        success: true,
        data: { id: updated.id, status: updated.status },
      });
    } catch (error) {
      console.error('Resubmission failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'RESUBMIT_ERROR', message: 'Failed to resubmit achievement.' },
      });
    }
  }
);

// ---------- ON-DUTY (OD) LIFECYCLE PIPELINE (PIPELINE 1) ----------

router.get(
  '/od-requests',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    try {
      // Idempotent serverless-safe scheduler pass
      await syncOdLifecycleTransitions();

      const tab = typeof req.query.tab === 'string' ? req.query.tab : 'all';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

      const odRows = await db
        .select({
          id: odRequests.id,
          odCode: odRequests.odCode,
          coordinatorId: odRequests.coordinatorId,
          coordinatorName: users.fullName,
          academicYearId: odRequests.academicYearId,
          academicYearLabel: academicYears.label,
          categoryId: odRequests.categoryId,
          categoryName: achievementCategories.name,
          eventTitle: odRequests.eventTitle,
          eventType: odRequests.eventType,
          startDate: odRequests.startDate,
          endDate: odRequests.endDate,
          venue: odRequests.venue,
          organizingBody: odRequests.organizingBody,
          escortingTeachers: odRequests.escortingTeachers,
          status: odRequests.status,
          principalApprovalStatus: odRequests.principalApprovalStatus,
          principalDecisionNote: odRequests.principalDecisionNote,
          principalDecidedByEmail: odRequests.principalDecidedByEmail,
          principalDecidedAt: odRequests.principalDecidedAt,
          principalExpiresAt: odRequests.principalExpiresAt,
          postEventOutcome: odRequests.postEventOutcome,
          promptSentAt: odRequests.promptSentAt,
          confirmedAt: odRequests.confirmedAt,
          slaEscalated: odRequests.slaEscalated,
          createdAt: odRequests.createdAt,
        })
        .from(odRequests)
        .innerJoin(users, eq(users.id, odRequests.coordinatorId))
        .innerJoin(academicYears, eq(academicYears.id, odRequests.academicYearId))
        .innerJoin(achievementCategories, eq(achievementCategories.id, odRequests.categoryId))
        .orderBy(desc(odRequests.createdAt));

      const priorityOf = (od: (typeof odRows)[number]): number => {
        if (od.status === 'AWAITING_CONFIRMATION' && od.principalApprovalStatus !== 'REJECTED') {
          return 0;
        }
        if (od.principalApprovalStatus === 'PENDING' && od.status !== 'CANCELLED') {
          return 1;
        }
        if (od.principalApprovalStatus === 'CHANGES_REQUESTED') {
          return 2;
        }
        if (od.status === 'PENDING_EVENT') {
          return 3;
        }
        if (od.status === 'CONFIRMED') {
          return 4;
        }
        return 5;
      };

      const filteredOds = odRows
        .filter((od) => {
          if (tab === 'post_event' && od.status !== 'AWAITING_CONFIRMATION') return false;
          if (tab === 'active' && od.status !== 'PENDING_EVENT') return false;
          if (
            tab === 'rejected' &&
            od.principalApprovalStatus !== 'REJECTED' &&
            od.principalApprovalStatus !== 'CHANGES_REQUESTED' &&
            od.status !== 'CANCELLED'
          ) {
            return false;
          }
          if (tab === 'my_submissions' && od.coordinatorId !== req.authUser!.id) return false;
          if (
            search &&
            !od.eventTitle.toLowerCase().includes(search) &&
            !od.odCode.toLowerCase().includes(search) &&
            !od.organizingBody.toLowerCase().includes(search) &&
            !od.venue.toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          const pa = priorityOf(a);
          const pb = priorityOf(b);
          if (pa !== pb) return pa - pb;
          return b.createdAt.getTime() - a.createdAt.getTime();
        });

      const odIds = filteredOds.map((o) => o.id);
      const rosterRows =
        odIds.length > 0
          ? await db
              .select({
                id: odRosterStudents.id,
                odRequestId: odRosterStudents.odRequestId,
                studentId: odRosterStudents.studentId,
                fullName: users.fullName,
                rollNumber: studentProfiles.rollNumber,
                grade: studentProfiles.grade,
                section: studentProfiles.section,
                attendanceStatus: odRosterStudents.attendanceStatus,
                individualOutcome: odRosterStudents.individualOutcome,
              })
              .from(odRosterStudents)
              .innerJoin(users, eq(users.id, odRosterStudents.studentId))
              .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
              .where(inArray(odRosterStudents.odRequestId, odIds))
              .orderBy(asc(studentProfiles.rollNumber))
          : [];

      const rosterByOd = new Map<string, OdRequestItem['roster']>();
      for (const r of rosterRows) {
        const list = rosterByOd.get(r.odRequestId) ?? [];
        list.push({
          id: r.id,
          studentId: r.studentId,
          fullName: r.fullName,
          rollNumber: r.rollNumber,
          grade: r.grade,
          section: r.section,
          attendanceStatus: r.attendanceStatus,
          individualOutcome: r.individualOutcome,
        });
        rosterByOd.set(r.odRequestId, list);
      }

      const items: OdRequestItem[] = filteredOds.map((od) => ({
        ...od,
        principalApprovalStatus: od.principalApprovalStatus || 'PENDING',
        principalDecisionNote: od.principalDecisionNote ?? null,
        principalDecidedByEmail: od.principalDecidedByEmail ?? null,
        principalDecidedAt: od.principalDecidedAt ? od.principalDecidedAt.toISOString() : null,
        principalExpiresAt: od.principalExpiresAt ? od.principalExpiresAt.toISOString() : null,
        promptSentAt: od.promptSentAt ? od.promptSentAt.toISOString() : null,
        confirmedAt: od.confirmedAt ? od.confirmedAt.toISOString() : null,
        createdAt: od.createdAt.toISOString(),
        roster: rosterByOd.get(od.id) ?? [],
      }));

      return res.json({ success: true, data: { items } });
    } catch (error) {
      console.error('Failed to fetch OD requests:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'OD_FETCH_ERROR', message: 'Unable to load On-Duty requests.' },
      });
    }
  }
);

const createOdSchema = z.object({
  event_title: z.string().trim().min(3, 'Event title is required.'),
  event_type: z.enum(['EXTERNAL_EXAM', 'MUN', 'OLYMPIAD', 'COMPETITION', 'SPORTS', 'OTHER']),
  category_id: z.string().uuid('Category is required.'),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD.'),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD.'),
  venue: z.string().trim().min(2, 'Venue is required.'),
  organizing_body: z.string().trim().min(2, 'Organizing body is required.'),
  escorting_teachers: z.string().trim().optional(),
  student_ids: z.array(z.string().uuid()).min(1, 'Select at least one student for the OD roster.'),
});

router.post(
  '/od-requests',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    const parsed = createOdSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid OD request data.',
        },
      });
    }

    const input = parsed.data;
    if (input.start_date > input.end_date) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATE_RANGE', message: 'End date cannot precede start date.' },
      });
    }

    try {
      // RULE-OD-03: Check overlapping OD assignments
      const existingAssignments = await db
        .select({
          odCode: odRequests.odCode,
          eventTitle: odRequests.eventTitle,
          status: odRequests.status,
          studentId: odRosterStudents.studentId,
          studentName: users.fullName,
          startDate: odRequests.startDate,
          endDate: odRequests.endDate,
        })
        .from(odRosterStudents)
        .innerJoin(odRequests, eq(odRequests.id, odRosterStudents.odRequestId))
        .innerJoin(users, eq(users.id, odRosterStudents.studentId))
        .where(inArray(odRosterStudents.studentId, input.student_ids));

      const conflicts = detectOdOverlaps(
        existingAssignments,
        input.student_ids,
        input.start_date,
        input.end_date
      );

      if (conflicts.length > 0) {
        const first = conflicts[0];
        return res.status(409).json({
          success: false,
          error: {
            code: 'OD_ROSTER_OVERLAP',
            message: `Schedule conflict: ${first.studentName ?? 'Student'} is already assigned to ${first.conflictingOdCode} (${first.conflictingEventTitle}, ${first.conflictingStartDate} to ${first.conflictingEndDate}).`,
            details: conflicts,
          },
        });
      }

      const [yearRow] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isCurrent, true))
        .limit(1);
      if (!yearRow) {
        return res.status(400).json({
          success: false,
          error: { code: 'NO_ACTIVE_YEAR', message: 'No active academic year found.' },
        });
      }

      // Generate sequential human-readable OD code (safe after deletions)
      const existingCodes = await db.select({ odCode: odRequests.odCode }).from(odRequests);
      let maxNum = 1051;
      for (const row of existingCodes) {
        const match = row.odCode.match(/(\d+)/);
        if (match) {
          const parsed = Number(match[1]);
          if (Number.isFinite(parsed) && parsed > maxNum) maxNum = parsed;
        }
      }
      const odCode = `OD #${maxNum + 1}`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const initialStatus =
        input.end_date <= todayIso ? 'AWAITING_CONFIRMATION' : 'PENDING_EVENT';

      const created = await db.transaction(async (tx) => {
        const [od] = await tx
          .insert(odRequests)
          .values({
            odCode,
            coordinatorId: req.authUser!.id,
            academicYearId: yearRow.id,
            categoryId: input.category_id,
            eventTitle: input.event_title,
            eventType: input.event_type,
            startDate: input.start_date,
            endDate: input.end_date,
            venue: input.venue,
            organizingBody: input.organizing_body,
            escortingTeachers: input.escorting_teachers || req.authUser!.fullName,
            status: initialStatus,
            promptSentAt: initialStatus === 'AWAITING_CONFIRMATION' ? new Date() : null,
          })
          .returning();

        await tx.insert(odRosterStudents).values(
          input.student_ids.map((sid) => ({
            odRequestId: od.id,
            studentId: sid,
            attendanceStatus: 'STAGED' as const,
          }))
        );

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'OD_CREATED',
          entityType: 'OD_REQUEST',
          entityId: od.id,
          previousState: null,
          newState: {
            odCode: od.odCode,
            eventTitle: od.eventTitle,
            status: od.status,
            stagedCount: input.student_ids.length,
          },
          ipAddress: getClientIp(req),
        });

        return od;
      });

      const rosterStudents = await db
        .select({
          fullName: users.fullName,
          institutionalId: users.institutionalId,
        })
        .from(users)
        .where(inArray(users.id, input.student_ids));

      let emailNotification: { sent: boolean; recipient: string; reason?: string } = {
        sent: false,
        recipient: process.env.OD_APPROVAL_EMAIL || 'ineedgeminipro1001@gmail.com',
      };
      try {
        const result = await sendOdApprovalEmail({
          odId: created.id,
          odCode: created.odCode,
          eventTitle: created.eventTitle,
          eventType: created.eventType,
          startDate: created.startDate,
          endDate: created.endDate,
          venue: created.venue,
          organizingBody: created.organizingBody,
          escortingTeachers: created.escortingTeachers || req.authUser!.fullName,
          coordinatorName: req.authUser!.fullName,
          coordinatorEmail: req.authUser!.email,
          students: rosterStudents,
        });
        emailNotification = {
          sent: result.sent,
          recipient: result.recipient,
          reason: result.reason,
        };
      } catch (emailErr) {
        console.error('Failed to send OD approval email:', emailErr);
        emailNotification = {
          sent: false,
          recipient: process.env.OD_APPROVAL_EMAIL || 'ineedgeminipro1001@gmail.com',
          reason: 'SMTP_SEND_FAILED',
        };
      }

      return res.status(201).json({
        success: true,
        data: {
          id: created.id,
          odCode: created.odCode,
          status: created.status,
          stagedCount: input.student_ids.length,
          emailNotification,
        },
      });
    } catch (error) {
      console.error('OD creation failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'OD_CREATE_ERROR', message: 'Failed to create On-Duty request.' },
      });
    }
  }
);

function renderEmailDecisionPage(params: {
  title: string;
  heading: string;
  message: string;
  accentColor: string;
  odCode?: string;
  eventTitle?: string;
}): string {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${esc(params.title)} · CS Crest</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;color:#0f172a;">
    <main style="max-width:460px;width:100%;background:#ffffff;border:1px solid #d6deef;border-radius:16px;overflow:hidden;box-shadow:0 16px 36px -18px rgba(15,23,42,0.2);">
      <div style="height:6px;background:${params.accentColor};"></div>
      <div style="padding:28px 28px 26px;">
        <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
          CS Crest · OD Email Review
        </div>
        <h1 style="margin:0 0 10px;font-size:22px;font-weight:600;color:#0f172a;">${esc(
          params.heading
        )}</h1>
        ${
          params.odCode
            ? `<div style="margin:0 0 14px;font-size:13px;font-family:monospace;color:#334155;background:#f1f5f9;padding:8px 12px;border-radius:8px;">${esc(
                params.odCode
              )}${params.eventTitle ? ` — ${esc(params.eventTitle)}` : ''}</div>`
            : ''
        }
        <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#475569;">${esc(
          params.message
        )}</p>
        <p style="margin:0;font-size:12px;color:#94a3b8;">You can safely close this tab and return to your email.</p>
      </div>
    </main>
  </body>
</html>`;
}

function renderEmailNoteFormPage(params: {
  mode: 'suggest' | 'reject';
  odId: string;
  token: string;
  odCode: string;
  eventTitle: string;
  startDate: string;
  endDate: string;
  venue: string;
  recipient: string;
}): string {
  const esc = (s: string) =>
    s
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const isSuggest = params.mode === 'suggest';
  const accent = isSuggest ? '#d97706' : '#dc2626';
  const heading = isSuggest ? 'Suggest changes for OD request' : 'Reject OD request';
  const label = isSuggest ? "Principal's suggestions for changes" : "Principal's rejection note";
  const placeholder = isSuggest
    ? 'Describe what should be updated before re-applying (e.g., change dates, adjust roster, update venue)...'
    : 'Explain why this On-Duty request is being rejected (visible to the faculty coordinator)...';
  const buttonText = isSuggest ? 'Send Suggestions' : 'Confirm Rejection';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>${esc(isSuggest ? `Suggest Changes ${params.odCode}` : `Reject ${params.odCode}`)} · CS Crest</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:24px;color:#0f172a;">
    <main style="max-width:500px;width:100%;background:#ffffff;border:1px solid #d6deef;border-radius:16px;overflow:hidden;box-shadow:0 16px 36px -18px rgba(15,23,42,0.2);">
      <div style="height:6px;background:${accent};"></div>
      <div style="padding:28px;">
        <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#64748b;margin-bottom:8px;">
          CS Crest · Principal OD Review
        </div>
        <h1 style="margin:0 0 10px;font-size:22px;font-weight:600;color:#0f172a;">${esc(heading)}</h1>
        <div style="margin:0 0 16px;font-size:13px;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;padding:10px 12px;border-radius:10px;">
          <div style="font-family:monospace;font-weight:600;color:${accent};">${esc(params.odCode)} — ${esc(params.eventTitle)}</div>
          <div style="margin-top:4px;font-size:12px;color:#64748b;">${esc(params.startDate)} to ${esc(params.endDate)} · ${esc(params.venue)}</div>
        </div>
        <form method="POST" action="/api/v1/od-requests/${encodeURIComponent(params.odId)}/email-decision">
          <input type="hidden" name="token" value="${esc(params.token)}" />
          <label for="principal-note" style="display:block;font-size:13px;font-weight:600;color:#0f172a;margin-bottom:6px;">
            ${esc(label)} <span style="color:${accent};">*</span>
          </label>
          <textarea
            id="principal-note"
            name="note"
            rows="4"
            required
            maxlength="500"
            placeholder="${esc(placeholder)}"
            style="width:100%;box-sizing:border-box;padding:10px 12px;font-family:inherit;font-size:14px;border:1px solid #cbd5e1;border-radius:10px;resize:vertical;color:#0f172a;margin-bottom:12px;"
          ></textarea>
          <p style="margin:0 0 16px;font-size:12px;color:#64748b;">
            The teacher can edit and re-apply within 30 days. After 30 days without re-applying, the request is automatically removed.
          </p>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <span style="font-size:12px;color:#64748b;">Reviewer: ${esc(params.recipient)}</span>
            <button
              type="submit"
              style="padding:10px 20px;background:${accent};color:#ffffff;border:none;border-radius:9px;font-size:14px;font-weight:600;cursor:pointer;"
            >
              ${esc(buttonText)}
            </button>
          </div>
        </form>
      </div>
    </main>
  </body>
</html>`;
}

async function applyOdEmailDecision(
  req: express.Request,
  res: express.Response,
  params: { odId: string; token: string; note?: string }
) {
  const { odId, token } = params;
  const trimmedNote = (params.note || '').trim().slice(0, 500);

  if (!z.string().uuid().safeParse(odId).success || !token) {
    return res
      .status(400)
      .send(
        renderEmailDecisionPage({
          title: 'Invalid Link',
          heading: 'Invalid approval link',
          message: 'This OD approval link is missing required parameters or malformed.',
          accentColor: '#dc2626',
        })
      );
  }

  const payload = verifyOdDecisionToken(token);
  if (!payload || payload.odId !== odId) {
    return res
      .status(401)
      .send(
        renderEmailDecisionPage({
          title: 'Expired or Invalid Link',
          heading: 'Link expired or invalid',
          message: 'This approval link is no longer valid. Please review the request inside CS Crest.',
          accentColor: '#dc2626',
        })
      );
  }

  try {
    const [od] = await db.select().from(odRequests).where(eq(odRequests.id, odId)).limit(1);
    if (!od) {
      return res
        .status(404)
        .send(
          renderEmailDecisionPage({
            title: 'Not Found',
            heading: 'OD request not found',
            message: 'This On-Duty request no longer exists in the system.',
            accentColor: '#64748b',
          })
        );
    }

    if (
      od.principalApprovalStatus !== 'PENDING' ||
      od.status === 'CONFIRMED' ||
      od.status === 'CANCELLED'
    ) {
      const label =
        od.principalApprovalStatus === 'REJECTED' || od.status === 'CANCELLED'
          ? 'rejected'
          : od.principalApprovalStatus === 'CHANGES_REQUESTED'
            ? 'returned with suggestions'
            : 'approved';
      return res.status(200).send(
        renderEmailDecisionPage({
          title: 'Already Decided',
          heading: `Already ${label}`,
          message: od.principalDecisionNote
            ? `No further action was taken. Recorded note: "${od.principalDecisionNote}"`
            : `No further action was taken because this OD request is already ${label}.`,
          accentColor: '#64748b',
          odCode: od.odCode,
          eventTitle: od.eventTitle,
        })
      );
    }

    const isApprove = payload.action === 'approve';
    const isSuggest = payload.action === 'suggest';
    const nextStatus = isApprove
      ? 'CONFIRMED'
      : isSuggest
        ? od.status
        : 'CANCELLED';
    const principalStatus = isApprove
      ? 'APPROVED'
      : isSuggest
        ? 'CHANGES_REQUESTED'
        : 'REJECTED';
    const now = new Date();
    const expiresAt = isApprove ? null : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const finalNote = isApprove
      ? trimmedNote || null
      : isSuggest
        ? trimmedNote || 'Please review and update details before re-applying.'
        : trimmedNote || 'Rejected by Principal without additional note.';
    const outcomeText = isApprove
      ? `Approved by Principal (${payload.recipient})`
      : isSuggest
        ? `Changes suggested by Principal (${payload.recipient}): ${finalNote}`
        : `Rejected by Principal (${payload.recipient}): ${finalNote}`;
    const level: AchievementLevel =
      od.eventType === 'MUN' || od.eventType === 'OLYMPIAD' ? 'NATIONAL' : 'INTER_SCHOOL';

    const publishedCount = await db.transaction(async (tx) => {
      await tx
        .update(odRequests)
        .set({
          status: nextStatus,
          principalApprovalStatus: principalStatus,
          principalDecisionNote: finalNote,
          principalDecidedByEmail: payload.recipient,
          principalDecidedAt: now,
          principalExpiresAt: expiresAt,
          postEventOutcome: outcomeText,
          confirmedAt: isApprove ? now : null,
          slaEscalated: false,
        })
        .where(eq(odRequests.id, od.id));

      let published = 0;
      if (isApprove) {
        const roster = await tx
          .select()
          .from(odRosterStudents)
          .where(eq(odRosterStudents.odRequestId, od.id));

        for (const member of roster) {
          await tx
            .update(odRosterStudents)
            .set({ attendanceStatus: 'CONFIRMED' })
            .where(eq(odRosterStudents.id, member.id));

          const [entry] = await tx
            .insert(portfolioEntries)
            .values({
              studentId: member.studentId,
              academicYearId: od.academicYearId,
              categoryId: od.categoryId,
              sourceType: 'SCHOOL_OD',
              odRequestId: od.id,
              title: od.eventTitle,
              achievementLevel: level,
              outcomeSummary: member.individualOutcome
                ? `${member.individualOutcome}. ${outcomeText}`
                : outcomeText,
              eventDate: od.endDate,
              verifierId: od.coordinatorId,
              provenanceLabel: formatProvenanceLabel('SCHOOL_OD', od.odCode),
              verificationTimestamp: now,
              isRevoked: false,
            })
            .returning();

          await tx.insert(notifications).values({
            recipientId: member.studentId,
            type: 'PORTFOLIO_UPDATED',
            title: 'Official Participation Published',
            message: `${od.eventTitle} (${od.odCode}) was approved by the Principal (${payload.recipient}) and added to your verified portfolio.`,
            referenceType: 'PORTFOLIO_ENTRY',
            referenceId: entry.id,
          });
          published += 1;
        }
      } else if (!isSuggest) {
        await tx
          .update(odRosterStudents)
          .set({ attendanceStatus: 'ABSENT' })
          .where(eq(odRosterStudents.odRequestId, od.id));
      }

      const auditAction = isApprove
        ? 'OD_EMAIL_APPROVED'
        : isSuggest
          ? 'OD_EMAIL_CHANGES_REQUESTED'
          : 'OD_EMAIL_REJECTED';

      await tx.insert(auditLogs).values({
        actorId: od.coordinatorId,
        action: auditAction,
        entityType: 'OD_REQUEST',
        entityId: od.id,
        previousState: { status: od.status, principalApprovalStatus: od.principalApprovalStatus },
        newState: {
          status: nextStatus,
          principalApprovalStatus: principalStatus,
          principalDecisionNote: finalNote,
          principalExpiresAt: expiresAt ? expiresAt.toISOString() : null,
          publishedCount: published,
          decidedByEmail: payload.recipient,
          via: 'EMAIL_LINK',
        },
        reason: finalNote || `Approved via email link by ${payload.recipient}`,
        ipAddress: getClientIp(req),
      });

      await tx.insert(notifications).values({
        recipientId: od.coordinatorId,
        type: 'OD_CONFIRMATION_PROMPT',
        title: isApprove
          ? `${od.odCode} Approved by Principal`
          : isSuggest
            ? `${od.odCode} — Changes Suggested by Principal`
            : `${od.odCode} Rejected by Principal`,
        message: isApprove
          ? `${od.eventTitle} was approved by Principal (${payload.recipient}) and added as verified to ${published} student portfolio(s).`
          : isSuggest
            ? `${od.eventTitle} needs updates before re-applying (auto-removes in 30 days). Suggestions: ${finalNote}`
            : `${od.eventTitle} was rejected by Principal (${payload.recipient}) and will auto-remove in 30 days unless re-applied. Note: ${finalNote}`,
        referenceType: 'OD_REQUEST',
        referenceId: od.id,
      });

      return published;
    });

    return res.status(200).send(
      renderEmailDecisionPage({
        title: isApprove ? 'OD Approved' : isSuggest ? 'Suggestions Sent' : 'OD Rejected',
        heading: isApprove
          ? 'OD request approved'
          : isSuggest
            ? 'Suggestions sent to coordinator'
            : 'OD request rejected',
        message: isApprove
          ? `The request is now Principal Approved, verified, and automatically published to ${publishedCount} student portfolio(s).`
          : isSuggest
            ? `Your suggestions were saved ("${finalNote}"). The teacher can edit and re-apply within 30 days.`
            : `The request has been marked Rejected with your note ("${finalNote}"). It will auto-remove in 30 days unless edited and re-applied.`,
        accentColor: isApprove ? '#059669' : isSuggest ? '#d97706' : '#dc2626',
        odCode: od.odCode,
        eventTitle: od.eventTitle,
      })
    );
  } catch (error) {
    console.error('OD email decision failed:', error);
    return res
      .status(500)
      .send(
        renderEmailDecisionPage({
          title: 'Error',
          heading: 'Unable to record decision',
          message: 'Something went wrong while updating the OD request. Please try again shortly.',
          accentColor: '#dc2626',
        })
      );
  }
}

router.get('/od-requests/:id/email-decision', async (req, res) => {
  const odId = req.params.id;
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';

  if (!z.string().uuid().safeParse(odId).success || !token) {
    return res
      .status(400)
      .send(
        renderEmailDecisionPage({
          title: 'Invalid Link',
          heading: 'Invalid approval link',
          message: 'This OD approval link is missing required parameters or malformed.',
          accentColor: '#dc2626',
        })
      );
  }

  const payload = verifyOdDecisionToken(token);
  if (!payload || payload.odId !== odId) {
    return res
      .status(401)
      .send(
        renderEmailDecisionPage({
          title: 'Expired or Invalid Link',
          heading: 'Link expired or invalid',
          message: 'This approval link is no longer valid. Please review the request inside CS Crest.',
          accentColor: '#dc2626',
        })
      );
  }

  if (payload.action === 'reject' || payload.action === 'suggest') {
    try {
      const [od] = await db.select().from(odRequests).where(eq(odRequests.id, odId)).limit(1);
      if (!od) {
        return res.status(404).send(
          renderEmailDecisionPage({
            title: 'Not Found',
            heading: 'OD request not found',
            message: 'This On-Duty request no longer exists in the system.',
            accentColor: '#64748b',
          })
        );
      }
      if (
        od.principalApprovalStatus !== 'PENDING' ||
        od.status === 'CONFIRMED' ||
        od.status === 'CANCELLED'
      ) {
        const label =
          od.principalApprovalStatus === 'REJECTED' || od.status === 'CANCELLED'
            ? 'rejected'
            : od.principalApprovalStatus === 'CHANGES_REQUESTED'
              ? 'returned with suggestions'
              : 'approved';
        return res.status(200).send(
          renderEmailDecisionPage({
            title: 'Already Decided',
            heading: `Already ${label}`,
            message: od.principalDecisionNote
              ? `No further action was taken. Recorded note: "${od.principalDecisionNote}"`
              : `No further action was taken because this OD request is already ${label}.`,
            accentColor: '#64748b',
            odCode: od.odCode,
            eventTitle: od.eventTitle,
          })
        );
      }

      return res.status(200).send(
        renderEmailNoteFormPage({
          mode: payload.action,
          odId: od.id,
          token,
          odCode: od.odCode,
          eventTitle: od.eventTitle,
          startDate: od.startDate,
          endDate: od.endDate,
          venue: od.venue,
          recipient: payload.recipient,
        })
      );
    } catch (error) {
      console.error('OD note form render failed:', error);
      return res.status(500).send(
        renderEmailDecisionPage({
          title: 'Error',
          heading: 'Unable to load review form',
          message: 'Please try again shortly.',
          accentColor: '#dc2626',
        })
      );
    }
  }

  return applyOdEmailDecision(req, res, { odId, token });
});

router.post('/od-requests/:id/email-decision', async (req, res) => {
  const odId = req.params.id;
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  const note = typeof req.body?.note === 'string' ? req.body.note : '';
  return applyOdEmailDecision(req, res, { odId, token, note });
});

router.patch(
  '/od-requests/:id/reapply',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    const odId = req.params.id;
    if (!z.string().uuid().safeParse(odId).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid OD request ID.' },
      });
    }

    const parsed = createOdSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid OD request data.',
        },
      });
    }

    const input = parsed.data;
    if (input.start_date > input.end_date) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_DATE_RANGE', message: 'End date cannot precede start date.' },
      });
    }

    try {
      const [od] = await db.select().from(odRequests).where(eq(odRequests.id, odId)).limit(1);
      if (!od) {
        return res.status(404).json({
          success: false,
          error: { code: 'OD_NOT_FOUND', message: 'On-Duty request not found.' },
        });
      }

      if (
        od.principalApprovalStatus !== 'REJECTED' &&
        od.principalApprovalStatus !== 'CHANGES_REQUESTED'
      ) {
        return res.status(409).json({
          success: false,
          error: {
            code: 'REAPPLY_NOT_ALLOWED',
            message: 'Only rejected or returned OD requests can be edited and re-applied.',
          },
        });
      }

      // Check schedule overlaps excluding this OD itself
      const existingAssignments = await db
        .select({
          odRequestId: odRosterStudents.odRequestId,
          odCode: odRequests.odCode,
          eventTitle: odRequests.eventTitle,
          status: odRequests.status,
          studentId: odRosterStudents.studentId,
          studentName: users.fullName,
          startDate: odRequests.startDate,
          endDate: odRequests.endDate,
        })
        .from(odRosterStudents)
        .innerJoin(odRequests, eq(odRequests.id, odRosterStudents.odRequestId))
        .innerJoin(users, eq(users.id, odRosterStudents.studentId))
        .where(inArray(odRosterStudents.studentId, input.student_ids));

      const conflicts = detectOdOverlaps(
        existingAssignments.filter((a) => a.odRequestId !== od.id),
        input.student_ids,
        input.start_date,
        input.end_date
      );
      if (conflicts.length > 0) {
        const first = conflicts[0];
        return res.status(409).json({
          success: false,
          error: {
            code: 'OD_ROSTER_OVERLAP',
            message: `Schedule conflict: ${first.studentName ?? 'Student'} is already assigned to ${first.conflictingOdCode} (${first.conflictingEventTitle}, ${first.conflictingStartDate} to ${first.conflictingEndDate}).`,
            details: conflicts,
          },
        });
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const nextStatus =
        input.end_date <= todayIso ? 'AWAITING_CONFIRMATION' : 'PENDING_EVENT';

      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(odRequests)
          .set({
            categoryId: input.category_id,
            eventTitle: input.event_title,
            eventType: input.event_type,
            startDate: input.start_date,
            endDate: input.end_date,
            venue: input.venue,
            organizingBody: input.organizing_body,
            escortingTeachers: input.escorting_teachers || req.authUser!.fullName,
            status: nextStatus,
            principalApprovalStatus: 'PENDING',
            principalDecisionNote: null,
            principalDecidedByEmail: null,
            principalDecidedAt: null,
            principalExpiresAt: null,
            postEventOutcome: null,
            confirmedAt: null,
            slaEscalated: false,
            promptSentAt: nextStatus === 'AWAITING_CONFIRMATION' ? new Date() : null,
          })
          .where(eq(odRequests.id, od.id))
          .returning();

        await tx.delete(odRosterStudents).where(eq(odRosterStudents.odRequestId, od.id));
        await tx.insert(odRosterStudents).values(
          input.student_ids.map((sid) => ({
            odRequestId: od.id,
            studentId: sid,
            attendanceStatus: 'STAGED' as const,
          }))
        );

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'OD_REAPPLIED',
          entityType: 'OD_REQUEST',
          entityId: od.id,
          previousState: {
            status: od.status,
            principalApprovalStatus: od.principalApprovalStatus,
            principalDecisionNote: od.principalDecisionNote,
          },
          newState: {
            status: nextStatus,
            principalApprovalStatus: 'PENDING',
            eventTitle: input.event_title,
            stagedCount: input.student_ids.length,
          },
          ipAddress: getClientIp(req),
        });

        return row;
      });

      const rosterStudents = await db
        .select({
          fullName: users.fullName,
          institutionalId: users.institutionalId,
        })
        .from(users)
        .where(inArray(users.id, input.student_ids));

      let emailNotification: { sent: boolean; recipient: string; reason?: string } = {
        sent: false,
        recipient: process.env.OD_APPROVAL_EMAIL || 'ineedgeminipro1001@gmail.com',
      };
      try {
        const result = await sendOdApprovalEmail({
          odId: updated.id,
          odCode: updated.odCode,
          eventTitle: updated.eventTitle,
          eventType: updated.eventType,
          startDate: updated.startDate,
          endDate: updated.endDate,
          venue: updated.venue,
          organizingBody: updated.organizingBody,
          escortingTeachers: updated.escortingTeachers || req.authUser!.fullName,
          coordinatorName: req.authUser!.fullName,
          coordinatorEmail: req.authUser!.email,
          students: rosterStudents,
          isReapplication: true,
        });
        emailNotification = {
          sent: result.sent,
          recipient: result.recipient,
          reason: result.reason,
        };
      } catch (emailErr) {
        console.error('Failed to re-send OD approval email:', emailErr);
        emailNotification = {
          sent: false,
          recipient: process.env.OD_APPROVAL_EMAIL || 'ineedgeminipro1001@gmail.com',
          reason: 'SMTP_SEND_FAILED',
        };
      }

      return res.status(200).json({
        success: true,
        data: {
          id: updated.id,
          odCode: updated.odCode,
          status: updated.status,
          stagedCount: input.student_ids.length,
          emailNotification,
        },
      });
    } catch (error) {
      console.error('OD re-apply failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'OD_REAPPLY_ERROR', message: 'Failed to update and re-apply OD request.' },
      });
    }
  }
);

router.delete(
  '/od-requests/:id',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    const odId = req.params.id;
    if (!z.string().uuid().safeParse(odId).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid OD request ID.' },
      });
    }

    const actor = req.authUser!;
    const includeEntries = req.query.include_entries === 'true';

    try {
      const [od] = await db.select().from(odRequests).where(eq(odRequests.id, odId)).limit(1);
      if (!od) {
        return res.status(404).json({
          success: false,
          error: { code: 'OD_NOT_FOUND', message: 'On-Duty request not found.' },
        });
      }

      if (actor.role !== 'ADMIN' && od.coordinatorId !== actor.id) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'DELETE_FORBIDDEN',
            message: 'Only the submitting coordinator or an Admin can delete this OD request.',
          },
        });
      }

      const linkedEntries = await db
        .select({ id: portfolioEntries.id })
        .from(portfolioEntries)
        .where(eq(portfolioEntries.odRequestId, od.id));

      if (linkedEntries.length > 0 && !includeEntries) {
        return res.status(409).json({
          success: false,
          error: {
            code: 'OD_HAS_PUBLISHED_RECORDS',
            message: `This OD has ${linkedEntries.length} published portfolio entry(ies). Confirm deletion with include_entries=true to remove them as well.`,
          },
        });
      }

      await db.transaction(async (tx) => {
        if (linkedEntries.length > 0) {
          await tx.delete(portfolioEntries).where(eq(portfolioEntries.odRequestId, od.id));
        }

        await tx.insert(auditLogs).values({
          actorId: actor.id,
          action: 'OD_DELETED',
          entityType: 'OD_REQUEST',
          entityId: od.id,
          previousState: {
            odCode: od.odCode,
            eventTitle: od.eventTitle,
            status: od.status,
            principalApprovalStatus: od.principalApprovalStatus,
            removedPortfolioEntries: linkedEntries.length,
          },
          newState: { deleted: true },
          reason: 'Manually deleted by user',
          ipAddress: getClientIp(req),
        });

        await tx.delete(odRequests).where(eq(odRequests.id, od.id));
      });

      return res.json({
        success: true,
        data: {
          id: od.id,
          odCode: od.odCode,
          removedPortfolioEntries: linkedEntries.length,
        },
      });
    } catch (error) {
      console.error('OD delete failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'OD_DELETE_ERROR', message: 'Failed to delete On-Duty request.' },
      });
    }
  }
);

const confirmOdSchema = z.object({
  confirmed_student_ids: z.array(z.string().uuid()),
  post_event_outcome: z.string().trim().min(3, 'Please record a post-competition outcome summary.'),
  achievement_level: z
    .enum(['INTERNATIONAL', 'NATIONAL', 'STATE', 'REGIONAL', 'DISTRICT', 'INTER_SCHOOL'])
    .optional(),
  individual_outcomes: z.record(z.string(), z.string()).optional(),
});

router.post(
  '/od-requests/:id/confirm',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req: AuthRequest, res) => {
    const odId = req.params.id;
    if (!z.string().uuid().safeParse(odId).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid OD request ID.' },
      });
    }

    const parsed = confirmOdSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid confirmation payload.',
        },
      });
    }

    const input = parsed.data;
    const actor = req.authUser!;

    try {
      const [od] = await db.select().from(odRequests).where(eq(odRequests.id, odId)).limit(1);
      if (!od) {
        return res.status(404).json({
          success: false,
          error: { code: 'OD_NOT_FOUND', message: 'On-Duty request not found.' },
        });
      }
      if (od.status === 'CONFIRMED' || od.status === 'CANCELLED') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'OD_ALREADY_FINALIZED',
            message: `This OD request is already ${od.status.toLowerCase()}.`,
          },
        });
      }
      if (od.principalApprovalStatus !== 'APPROVED') {
        return res.status(403).json({
          success: false,
          error: {
            code: 'PRINCIPAL_APPROVAL_REQUIRED',
            message: 'Principal approval is required before participation can be confirmed.',
          },
        });
      }

      const roster = await db
        .select()
        .from(odRosterStudents)
        .where(eq(odRosterStudents.odRequestId, odId));

      const confirmedSet = new Set(input.confirmed_student_ids);
      const level: AchievementLevel =
        input.achievement_level ??
        (od.eventType === 'MUN' || od.eventType === 'OLYMPIAD' ? 'NATIONAL' : 'INTER_SCHOOL');

      // RULE-ACC-03 guard
      if (confirmedSet.has(actor.id)) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'SELF_VERIFICATION_FORBIDDEN',
            message: 'A coordinator cannot confirm their own student portfolio entry.',
          },
        });
      }

      const publishedCount = await db.transaction(async (tx) => {
        const now = new Date();
        await tx
          .update(odRequests)
          .set({
            status: 'CONFIRMED',
            postEventOutcome: input.post_event_outcome,
            confirmedAt: now,
            slaEscalated: false,
          })
          .where(eq(odRequests.id, odId));

        let published = 0;
        for (const member of roster) {
          const isConfirmed = confirmedSet.has(member.studentId);
          const indiv = input.individual_outcomes?.[member.studentId]?.trim() || null;

          await tx
            .update(odRosterStudents)
            .set({
              attendanceStatus: isConfirmed ? 'CONFIRMED' : 'ABSENT',
              individualOutcome: isConfirmed ? indiv : null,
            })
            .where(eq(odRosterStudents.id, member.id));

          if (isConfirmed) {
            const summaryText = indiv
              ? `${indiv}. ${input.post_event_outcome}`
              : input.post_event_outcome;

            const [entry] = await tx
              .insert(portfolioEntries)
              .values({
                studentId: member.studentId,
                academicYearId: od.academicYearId,
                categoryId: od.categoryId,
                sourceType: 'SCHOOL_OD',
                odRequestId: od.id,
                title: od.eventTitle,
                achievementLevel: level,
                outcomeSummary: summaryText,
                eventDate: od.endDate,
                verifierId: actor.id,
                provenanceLabel: formatProvenanceLabel('SCHOOL_OD', od.odCode),
                verificationTimestamp: now,
                isRevoked: false,
              })
              .returning();

            await tx.insert(notifications).values({
              recipientId: member.studentId,
              type: 'PORTFOLIO_UPDATED',
              title: 'Official Participation Published',
              message: `${od.eventTitle} (${od.odCode}) has been confirmed by ${actor.fullName} and added to your verified portfolio.`,
              referenceType: 'PORTFOLIO_ENTRY',
              referenceId: entry.id,
            });
            published += 1;
          }
        }

        await tx.insert(auditLogs).values({
          actorId: actor.id,
          action: 'OD_CONFIRMED',
          entityType: 'OD_REQUEST',
          entityId: od.id,
          previousState: { status: od.status },
          newState: {
            status: 'CONFIRMED',
            publishedCount: published,
            absentCount: roster.length - published,
            outcome: input.post_event_outcome,
          },
          reason: input.post_event_outcome,
          ipAddress: getClientIp(req),
        });

        return published;
      });

      return res.json({
        success: true,
        data: { id: odId, status: 'CONFIRMED', publishedCount },
      });
    } catch (error) {
      console.error('OD confirmation failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'OD_CONFIRM_ERROR', message: 'Failed to confirm and publish OD participation.' },
      });
    }
  }
);

// ---------- VERIFICATION QUEUE & EVIDENCE VIEWER ----------

router.get(
  '/verifications/queue',
  requireAuth,
  requireReviewQueue,
  async (req: AuthRequest, res) => {
    const actor = req.authUser!;
    const categoryId = typeof req.query.category_id === 'string' ? req.query.category_id : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'oldest_first';
    const scope = typeof req.query.scope === 'string' ? req.query.scope : 'assigned';

    try {
      const conditions = [eq(externalAchievements.status, 'PENDING_VERIFICATION')];
      if (actor.role === 'TEACHER' && scope !== 'all') {
        conditions.push(eq(externalAchievements.assignedVerifierId, actor.id));
      }
      if (categoryId && z.string().uuid().safeParse(categoryId).success) {
        conditions.push(eq(externalAchievements.categoryId, categoryId));
      }

      const orderBy =
        sort === 'newest_first'
          ? desc(externalAchievements.submittedAt)
          : asc(externalAchievements.submittedAt);

      const rows = await db
        .select({
          id: externalAchievements.id,
          studentId: externalAchievements.studentId,
          studentName: users.fullName,
          studentRollNumber: studentProfiles.rollNumber,
          studentGrade: studentProfiles.grade,
          studentSection: studentProfiles.section,
          academicYearId: externalAchievements.academicYearId,
          academicYearLabel: academicYears.label,
          categoryId: externalAchievements.categoryId,
          categoryName: achievementCategories.name,
          assignedVerifierId: externalAchievements.assignedVerifierId,
          title: externalAchievements.title,
          organizingBody: externalAchievements.organizingBody,
          achievementDate: externalAchievements.achievementDate,
          achievementLevel: externalAchievements.achievementLevel,
          awardPosition: externalAchievements.awardPosition,
          description: externalAchievements.description,
          evidenceFileKey: externalAchievements.evidenceFileKey,
          evidenceMimeType: externalAchievements.evidenceMimeType,
          evidenceExternalUrl: externalAchievements.evidenceExternalUrl,
          status: externalAchievements.status,
          verifierRemarks: externalAchievements.verifierRemarks,
          submittedAt: externalAchievements.submittedAt,
          reviewedAt: externalAchievements.reviewedAt,
        })
        .from(externalAchievements)
        .innerJoin(users, eq(users.id, externalAchievements.studentId))
        .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
        .innerJoin(academicYears, eq(academicYears.id, externalAchievements.academicYearId))
        .innerJoin(
          achievementCategories,
          eq(achievementCategories.id, externalAchievements.categoryId)
        )
        .where(and(...conditions))
        .orderBy(orderBy);

      const verifierIds = Array.from(new Set(rows.map((r) => r.assignedVerifierId)));
      const verifierMap = new Map<string, string>();
      if (verifierIds.length > 0) {
        const verifiers = await db
          .select({ id: users.id, fullName: users.fullName })
          .from(users)
          .where(inArray(users.id, verifierIds));
        for (const v of verifiers) verifierMap.set(v.id, v.fullName);
      }

      const items: ExternalSubmissionItem[] = rows.map((r) => ({
        ...r,
        assignedVerifierName: verifierMap.get(r.assignedVerifierId) ?? 'Assigned Faculty',
        submittedAt: r.submittedAt.toISOString(),
        reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
      }));

      return res.json({
        success: true,
        data: { totalPending: items.length, items },
      });
    } catch (error) {
      console.error('Verification queue fetch failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'QUEUE_ERROR', message: 'Failed to load verification queue.' },
      });
    }
  }
);

router.get('/verifications/:id/evidence-url', requireAuth, async (req: AuthRequest, res) => {
  const id = req.params.id;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_ID', message: 'Invalid verification record ID.' },
    });
  }

  try {
    const [item] = await db
      .select()
      .from(externalAchievements)
      .where(eq(externalAchievements.id, id))
      .limit(1);

    if (!item) {
      return res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Submission not found.' },
      });
    }

    const actor = req.authUser!;
    if (actor.role === 'STUDENT' && item.studentId !== actor.id) {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Cannot inspect evidence for another student.' },
      });
    }

    let signedUrl: string | null = null;
    let expiresInSec = 300;
    if (item.evidenceFileKey && item.evidenceMimeType) {
      const signed = createSignedEvidenceToken(item.evidenceFileKey, item.evidenceMimeType, 300);
      signedUrl = `/api/v1/evidence/file/${signed.token}`;
      expiresInSec = signed.expiresInSec;
    }

    return res.json({
      success: true,
      data: {
        signedUrl,
        mimeType: item.evidenceMimeType,
        externalUrl: item.evidenceExternalUrl,
        expiresInSec,
      },
    });
  } catch (error) {
    console.error('Evidence URL issuance failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'EVIDENCE_ERROR', message: 'Unable to issue signed evidence link.' },
    });
  }
});

router.get('/evidence/file/:token', (req, res) => {
  const resolved = resolveSignedEvidenceFile(req.params.token);
  if (!resolved) {
    return res.status(403).json({
      success: false,
      error: { code: 'EVIDENCE_LINK_EXPIRED', message: 'Signed evidence URL is invalid or expired.' },
    });
  }
  res.setHeader('Content-Type', resolved.mimeType);
  res.setHeader('Content-Disposition', 'inline');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=300');
  return res.sendFile(resolved.filePath);
});

const decisionSchema = z.object({
  action: z.enum(['APPROVE', 'CLARIFY', 'REJECT']),
  remarks: z.string().trim().optional(),
});

router.post(
  '/verifications/:id/decision',
  requireAuth,
  requireReviewQueue,
  async (req: AuthRequest, res) => {
    const id = req.params.id;
    if (!z.string().uuid().safeParse(id).success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_ID', message: 'Invalid verification ID.' },
      });
    }

    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid verification action is required.' },
      });
    }

    const decisionCheck = validateVerificationDecision(parsed.data);
    if (!decisionCheck.valid) {
      return res.status(400).json({
        success: false,
        error: { code: 'REMARKS_REQUIRED', message: decisionCheck.error! },
      });
    }

    const actor = req.authUser!;
    try {
      const [item] = await db
        .select()
        .from(externalAchievements)
        .where(eq(externalAchievements.id, id))
        .limit(1);

      if (!item) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'External achievement not found.' },
        });
      }

      if (item.status !== 'PENDING_VERIFICATION') {
        return res.status(409).json({
          success: false,
          error: {
            code: 'ALREADY_REVIEWED',
            message: `This submission is currently ${item.status} and cannot be decided again.`,
          },
        });
      }

      const permCheck = canVerifySubmission(actor.id, item.studentId, actor.role);
      if (!permCheck.allowed) {
        return res.status(403).json({
          success: false,
          error: { code: permCheck.code!, message: permCheck.reason! },
        });
      }

      const [routingInfo] = await db
        .select({ departmentLabel: categoryRoutingMatrix.departmentLabel })
        .from(categoryRoutingMatrix)
        .where(
          and(
            eq(categoryRoutingMatrix.categoryId, item.categoryId),
            eq(categoryRoutingMatrix.verifierId, actor.id)
          )
        )
        .limit(1);

      const departmentLabel = routingInfo?.departmentLabel ?? actor.fullName;

      const result = await db.transaction(async (tx) => {
        const now = new Date();
        if (parsed.data.action === 'APPROVE') {
          await tx
            .update(externalAchievements)
            .set({
              status: 'VERIFIED',
              verifierRemarks: parsed.data.remarks || 'Verified by faculty.',
              reviewedAt: now,
            })
            .where(eq(externalAchievements.id, id));

          const outcomeSummary = item.description
            ? `${item.awardPosition}. ${item.description}`
            : `${item.awardPosition} — ${item.organizingBody}`;

          const [entry] = await tx
            .insert(portfolioEntries)
            .values({
              studentId: item.studentId,
              academicYearId: item.academicYearId,
              categoryId: item.categoryId,
              sourceType: 'EXTERNAL_VERIFIED',
              externalAchievementId: item.id,
              title: item.title,
              achievementLevel: item.achievementLevel,
              outcomeSummary,
              eventDate: item.achievementDate,
              verifierId: actor.id,
              provenanceLabel: formatProvenanceLabel('EXTERNAL_VERIFIED', departmentLabel),
              verificationTimestamp: now,
              isRevoked: false,
            })
            .returning();

          await tx.insert(notifications).values({
            recipientId: item.studentId,
            type: 'PORTFOLIO_UPDATED',
            title: 'External Achievement Verified & Published',
            message: `"${item.title}" has been verified by ${actor.fullName} and published to your official portfolio.`,
            referenceType: 'PORTFOLIO_ENTRY',
            referenceId: entry.id,
          });

          await tx.insert(auditLogs).values({
            actorId: actor.id,
            action: 'EXT_APPROVED',
            entityType: 'EXTERNAL_ACHIEVEMENT',
            entityId: item.id,
            previousState: { status: item.status },
            newState: { status: 'VERIFIED', portfolioEntryId: entry.id },
            reason: parsed.data.remarks || 'Approved and published to student portfolio.',
            ipAddress: getClientIp(req),
          });

          return { id: item.id, status: 'VERIFIED', portfolioEntryId: entry.id };
        }

        if (parsed.data.action === 'CLARIFY') {
          await tx
            .update(externalAchievements)
            .set({
              status: 'CLARIFICATION_REQUESTED',
              verifierRemarks: parsed.data.remarks!,
              reviewedAt: now,
            })
            .where(eq(externalAchievements.id, id));

          await tx.insert(notifications).values({
            recipientId: item.studentId,
            type: 'CLARIFICATION_REQUESTED',
            title: 'Clarification Requested on Achievement',
            message: `${actor.fullName} requested clarification on "${item.title}": ${parsed.data.remarks!}`,
            referenceType: 'EXTERNAL_ACHIEVEMENT',
            referenceId: item.id,
          });

          await tx.insert(auditLogs).values({
            actorId: actor.id,
            action: 'EXT_CLARIFICATION_REQUESTED',
            entityType: 'EXTERNAL_ACHIEVEMENT',
            entityId: item.id,
            previousState: { status: item.status },
            newState: { status: 'CLARIFICATION_REQUESTED' },
            reason: parsed.data.remarks!,
            ipAddress: getClientIp(req),
          });

          return { id: item.id, status: 'CLARIFICATION_REQUESTED' };
        }

        // REJECT
        await tx
          .update(externalAchievements)
          .set({
            status: 'REJECTED',
            verifierRemarks: parsed.data.remarks!,
            reviewedAt: now,
          })
          .where(eq(externalAchievements.id, id));

        await tx.insert(notifications).values({
          recipientId: item.studentId,
          type: 'ACHIEVEMENT_REJECTED',
          title: 'External Achievement Submission Declined',
          message: `"${item.title}" was not approved by ${actor.fullName}. Reason: ${parsed.data.remarks!}`,
          referenceType: 'EXTERNAL_ACHIEVEMENT',
          referenceId: item.id,
        });

        await tx.insert(auditLogs).values({
          actorId: actor.id,
          action: 'EXT_REJECTED',
          entityType: 'EXTERNAL_ACHIEVEMENT',
          entityId: item.id,
          previousState: { status: item.status },
          newState: { status: 'REJECTED' },
          reason: parsed.data.remarks!,
          ipAddress: getClientIp(req),
        });

        return { id: item.id, status: 'REJECTED' };
      });

      return res.json({ success: true, data: result });
    } catch (error) {
      console.error('Verification decision failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'DECISION_ERROR', message: 'Unable to record verification decision.' },
      });
    }
  }
);

router.patch(
  '/verifications/:id/reassign',
  requireAuth,
  requireReviewQueue,
  async (req: AuthRequest, res) => {
    const id = req.params.id;
    const parsed = z.object({ new_category_id: z.string().uuid() }).safeParse(req.body);
    if (!z.string().uuid().safeParse(id).success || !parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid submission ID and new category are required.' },
      });
    }

    try {
      const [item] = await db
        .select()
        .from(externalAchievements)
        .where(eq(externalAchievements.id, id))
        .limit(1);

      if (!item || item.status !== 'PENDING_VERIFICATION') {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Pending submission not found.' },
        });
      }

      const routingRows = await db
        .select({
          categoryId: categoryRoutingMatrix.categoryId,
          verifierId: categoryRoutingMatrix.verifierId,
          isPrimary: categoryRoutingMatrix.isPrimary,
          departmentLabel: categoryRoutingMatrix.departmentLabel,
          verifierActive: users.isActive,
        })
        .from(categoryRoutingMatrix)
        .innerJoin(users, eq(users.id, categoryRoutingMatrix.verifierId))
        .where(eq(categoryRoutingMatrix.categoryId, parsed.data.new_category_id));

      const route = resolveVerifierForCategory(
        routingRows,
        parsed.data.new_category_id,
        item.studentId
      );
      if (!route) {
        return res.status(422).json({
          success: false,
          error: { code: 'NO_VERIFIER', message: 'No active verifier mapped to target category.' },
        });
      }

      await db.transaction(async (tx) => {
        await tx
          .update(externalAchievements)
          .set({
            categoryId: parsed.data.new_category_id,
            assignedVerifierId: route.verifierId,
          })
          .where(eq(externalAchievements.id, id));

        await tx.insert(notifications).values({
          recipientId: route.verifierId,
          type: 'VERIFICATION_ASSIGNED',
          title: 'Reassigned Submission in Queue',
          message: `"${item.title}" was reassigned to ${route.departmentLabel} by ${req.authUser!.fullName}.`,
          referenceType: 'EXTERNAL_ACHIEVEMENT',
          referenceId: item.id,
        });

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'EXT_REASSIGNED',
          entityType: 'EXTERNAL_ACHIEVEMENT',
          entityId: item.id,
          previousState: {
            categoryId: item.categoryId,
            assignedVerifierId: item.assignedVerifierId,
          },
          newState: {
            categoryId: parsed.data.new_category_id,
            assignedVerifierId: route.verifierId,
          },
          reason: `Reassigned category to ${route.departmentLabel}`,
          ipAddress: getClientIp(req),
        });
      });

      return res.json({
        success: true,
        data: {
          id: item.id,
          newCategoryId: parsed.data.new_category_id,
          assignedVerifierId: route.verifierId,
        },
      });
    } catch (error) {
      console.error('Reassignment failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'REASSIGN_ERROR', message: 'Unable to reassign category.' },
      });
    }
  }
);

// ---------- STUDENT DIRECTORY ----------

router.get(
  '/directory/students',
  requireAuth,
  requireRole('TEACHER', 'ADMIN'),
  async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const grade = typeof req.query.grade === 'string' ? req.query.grade : '';
    const section = typeof req.query.section === 'string' ? req.query.section : '';
    const house = typeof req.query.house === 'string' ? req.query.house : '';
    const yearId = typeof req.query.academic_year_id === 'string' ? req.query.academic_year_id : '';

    try {
      const students = await db
        .select({
          userId: users.id,
          fullName: users.fullName,
          email: users.email,
          rollNumber: studentProfiles.rollNumber,
          grade: studentProfiles.grade,
          section: studentProfiles.section,
          house: studentProfiles.house,
          academicFocus: studentProfiles.academicFocus,
          enrollmentYear: studentProfiles.enrollmentYear,
        })
        .from(users)
        .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
        .where(eq(users.isActive, true))
        .orderBy(asc(studentProfiles.grade), asc(studentProfiles.section), asc(users.fullName));

      const entryConditions = [eq(portfolioEntries.isRevoked, false)];
      if (yearId && z.string().uuid().safeParse(yearId).success) {
        entryConditions.push(eq(portfolioEntries.academicYearId, yearId));
      }

      const counts = await db
        .select({
          studentId: portfolioEntries.studentId,
          count: sql<number>`CAST(count(*) AS INTEGER)`,
        })
        .from(portfolioEntries)
        .where(and(...entryConditions))
        .groupBy(portfolioEntries.studentId);

      const countMap = new Map(counts.map((c) => [c.studentId, c.count]));

      const items: DirectoryStudentItem[] = students
        .filter((s) => {
          if (grade && s.grade !== grade) return false;
          if (section && s.section !== section) return false;
          if (house && s.house !== house) return false;
          if (
            search &&
            !s.fullName.toLowerCase().includes(search) &&
            !s.rollNumber.toLowerCase().includes(search) &&
            !s.email.toLowerCase().includes(search) &&
            !(s.academicFocus ?? '').toLowerCase().includes(search)
          ) {
            return false;
          }
          return true;
        })
        .map((s) => ({
          ...s,
          verifiedCount: countMap.get(s.userId) ?? 0,
        }));

      return res.json({
        success: true,
        data: { items },
        meta: { page: 1, limit: items.length || 50, total: items.length },
      });
    } catch (error) {
      console.error('Directory fetch failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'DIRECTORY_ERROR', message: 'Failed to load student directory.' },
      });
    }
  }
);

// ---------- NOTIFICATIONS ----------

router.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    // Non-blocking throttled check for new Principal email replies
    void syncPrincipalEmailReplies().catch(() => {});

    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    const items = rows.map((n) => ({
      ...n,
      createdAt: n.createdAt.toISOString(),
    }));
    const unreadCount = items.filter((n) => !n.isRead).length;

    return res.json({ success: true, data: { unreadCount, items } });
  } catch (error) {
    console.error('Notifications fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'NOTIF_ERROR', message: 'Failed to load notifications.' },
    });
  }
});

router.post('/notifications/sync-replies', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const result = await syncPrincipalEmailReplies({ force: true });
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error('Manual email reply sync failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'IMAP_SYNC_ERROR', message: 'Failed to check Principal email replies.' },
    });
  }
});

router.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const id = req.params.id;
  if (!z.string().uuid().safeParse(id).success) {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_ID', message: 'Invalid notification ID.' },
    });
  }
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.recipientId, req.authUser!.id)));
    return res.json({ success: true, data: { id, isRead: true } });
  } catch (error) {
    console.error('Mark notification read failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'NOTIF_ERROR', message: 'Unable to update notification.' },
    });
  }
});

router.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.recipientId, req.authUser!.id));
    return res.json({ success: true, data: { updated: true } });
  } catch (error) {
    console.error('Mark all notifications read failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'NOTIF_ERROR', message: 'Unable to mark notifications as read.' },
    });
  }
});

// ---------- ADMIN GOVERNANCE CONSOLE (PIPELINE 4) ----------

router.get(
  '/admin/analytics',
  requireAuth,
  requireRole('ADMIN'),
  async (_req, res) => {
    try {
      await syncOdLifecycleTransitions();

      const [
        allStudents,
        allEntries,
        allExternal,
        allOds,
        allCategories,
        allRoster,
        allUsers,
      ] = await Promise.all([
        db.select().from(studentProfiles),
        db.select().from(portfolioEntries),
        db.select().from(externalAchievements),
        db.select().from(odRequests),
        db.select().from(achievementCategories).orderBy(asc(achievementCategories.name)),
        db.select().from(odRosterStudents),
        db.select({ id: users.id, fullName: users.fullName }).from(users),
      ]);

      const userMap = new Map(allUsers.map((u) => [u.id, u.fullName]));
      const activeEntries = allEntries.filter((e) => !e.isRevoked);
      const revokedEntries = allEntries.filter((e) => e.isRevoked);
      const pendingExternal = allExternal.filter((e) => e.status === 'PENDING_VERIFICATION');
      const awaitingOds = allOds.filter((o) => o.status === 'AWAITING_CONFIRMATION');
      const nowMs = Date.now();

      const overdueOds = awaitingOds
        .filter((o) => {
          if (o.slaEscalated) return true;
          const ref = o.promptSentAt
            ? o.promptSentAt.getTime()
            : new Date(`${o.endDate}T23:59:59.000Z`).getTime();
          return nowMs - ref >= 48 * 60 * 60 * 1000;
        })
        .map((o) => {
          const ref = o.promptSentAt
            ? o.promptSentAt.getTime()
            : new Date(`${o.endDate}T23:59:59.000Z`).getTime();
          const hoursOverdue = Math.max(0, Math.round((nowMs - ref) / (60 * 60 * 1000)));
          const studentCount = allRoster.filter((r) => r.odRequestId === o.id).length;
          return {
            id: o.id,
            odCode: o.odCode,
            eventTitle: o.eventTitle,
            coordinatorName: userMap.get(o.coordinatorId) ?? 'Coordinator',
            endDate: o.endDate,
            promptSentAt: o.promptSentAt ? o.promptSentAt.toISOString() : null,
            hoursOverdue,
            studentCount,
          };
        });

      const categoryBreakdown = allCategories.map((cat) => ({
        categoryId: cat.id,
        categoryName: cat.name,
        verifiedCount: activeEntries.filter((e) => e.categoryId === cat.id).length,
        pendingCount: pendingExternal.filter((e) => e.categoryId === cat.id).length,
      }));

      const grades = Array.from(new Set(allStudents.map((s) => s.grade))).sort();
      const studentGradeMap = new Map(allStudents.map((s) => [s.userId, s.grade]));
      const gradeBreakdown = grades.map((grade) => ({
        grade,
        studentCount: allStudents.filter((s) => s.grade === grade).length,
        verifiedCount: activeEntries.filter((e) => studentGradeMap.get(e.studentId) === grade)
          .length,
      }));

      const payload: AdminAnalyticsPayload = {
        summary: {
          totalStudents: allStudents.length,
          totalVerifiedEntries: activeEntries.length,
          pendingVerifications: pendingExternal.length,
          awaitingOdConfirmations: awaitingOds.length,
          overdueOdSlaCount: overdueOds.length,
          revokedEntriesCount: revokedEntries.length,
        },
        overdueOds,
        categoryBreakdown,
        gradeBreakdown,
      };

      return res.json({ success: true, data: payload });
    } catch (error) {
      console.error('Admin analytics failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'ANALYTICS_ERROR', message: 'Unable to load admin analytics.' },
      });
    }
  }
);

router.get('/admin/routing', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  try {
    const [cats, routes, faculty] = await Promise.all([
      db.select().from(achievementCategories).orderBy(asc(achievementCategories.name)),
      db.select().from(categoryRoutingMatrix),
      db
        .select({ id: users.id, fullName: users.fullName })
        .from(users)
        .where(inArray(users.role, ['TEACHER', 'ADMIN'])),
    ]);

    const facultyMap = new Map(faculty.map((f) => [f.id, f.fullName]));
    const rows: RoutingMatrixRow[] = cats.map((cat) => {
      const catRoutes = routes.filter((r) => r.categoryId === cat.id);
      const primary = catRoutes.find((r) => r.isPrimary);
      const backups = catRoutes.filter((r) => !r.isPrimary);
      return {
        categoryId: cat.id,
        categoryName: cat.name,
        categorySlug: cat.slug,
        primaryVerifierId: primary?.verifierId ?? null,
        primaryVerifierName: primary ? (facultyMap.get(primary.verifierId) ?? null) : null,
        departmentLabel: primary?.departmentLabel ?? `Dept. of ${cat.name}`,
        backupVerifierIds: backups.map((b) => b.verifierId),
        backupVerifiers: backups.map((b) => ({
          id: b.verifierId,
          fullName: facultyMap.get(b.verifierId) ?? 'Faculty',
        })),
      };
    });

    return res.json({ success: true, data: { items: rows } });
  } catch (error) {
    console.error('Routing matrix fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'ROUTING_ERROR', message: 'Failed to load category routing matrix.' },
    });
  }
});

const updateRoutingSchema = z.object({
  primary_verifier_id: z.string().uuid(),
  backup_verifier_ids: z.array(z.string().uuid()).default([]),
  department_label: z.string().trim().min(2),
});

router.put(
  '/admin/categories/:id/routing',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    const categoryId = req.params.id;
    const parsed = updateRoutingSchema.safeParse(req.body);
    if (!z.string().uuid().safeParse(categoryId).success || !parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid category and verifier IDs are required.' },
      });
    }

    const input = parsed.data;
    const uniqueBackups = Array.from(
      new Set(input.backup_verifier_ids.filter((id) => id !== input.primary_verifier_id))
    );

    try {
      await db.transaction(async (tx) => {
        const previous = await tx
          .select()
          .from(categoryRoutingMatrix)
          .where(eq(categoryRoutingMatrix.categoryId, categoryId));

        await tx
          .delete(categoryRoutingMatrix)
          .where(eq(categoryRoutingMatrix.categoryId, categoryId));

        await tx.insert(categoryRoutingMatrix).values([
          {
            categoryId,
            verifierId: input.primary_verifier_id,
            isPrimary: true,
            departmentLabel: input.department_label,
          },
          ...uniqueBackups.map((backupId) => ({
            categoryId,
            verifierId: backupId,
            isPrimary: false,
            departmentLabel: input.department_label,
          })),
        ]);

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'ROUTING_UPDATED',
          entityType: 'CATEGORY_ROUTING',
          entityId: categoryId,
          previousState: { routes: previous },
          newState: {
            primaryVerifierId: input.primary_verifier_id,
            backupVerifierIds: uniqueBackups,
            departmentLabel: input.department_label,
          },
          ipAddress: getClientIp(req),
        });
      });

      return res.json({
        success: true,
        data: { categoryId, routingUpdated: true },
      });
    } catch (error) {
      console.error('Routing matrix update failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'ROUTING_UPDATE_ERROR', message: 'Failed to update routing matrix.' },
      });
    }
  }
);

router.get('/admin/users', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        institutionalId: users.institutionalId,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        canReviewQueue: users.canReviewQueue,
        isActive: users.isActive,
        mfaEnabled: users.mfaEnabled,
        createdAt: users.createdAt,
        rollNumber: studentProfiles.rollNumber,
        grade: studentProfiles.grade,
        section: studentProfiles.section,
        house: studentProfiles.house,
      })
      .from(users)
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .orderBy(asc(users.role), asc(users.fullName));

    return res.json({
      success: true,
      data: {
        items: allUsers.map((u) => ({
          ...u,
          canReviewQueue: u.role === 'ADMIN' || Boolean(u.canReviewQueue),
          createdAt: u.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error('Admin users list failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'USERS_ERROR', message: 'Unable to load institutional users.' },
    });
  }
});

router.patch(
  '/admin/users/:id/review-access',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    const targetId = req.params.id;
    const parsed = z.object({ canReviewQueue: z.boolean() }).safeParse(req.body);
    if (!z.string().uuid().safeParse(targetId).success || !parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Valid user ID and access flag are required.' },
      });
    }

    try {
      const [existing] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
      if (!existing) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'User record not found.' },
        });
      }
      if (existing.role !== 'TEACHER') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'INVALID_ROLE',
            message: 'Review queue access can only be toggled for faculty accounts.',
          },
        });
      }

      const [updated] = await db.transaction(async (tx) => {
        const rows = await tx
          .update(users)
          .set({ canReviewQueue: parsed.data.canReviewQueue })
          .where(eq(users.id, targetId))
          .returning();

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: parsed.data.canReviewQueue ? 'REVIEW_QUEUE_GRANTED' : 'REVIEW_QUEUE_REVOKED',
          entityType: 'USER',
          entityId: targetId,
          previousState: { canReviewQueue: existing.canReviewQueue },
          newState: { canReviewQueue: parsed.data.canReviewQueue },
          reason: `Admin ${parsed.data.canReviewQueue ? 'granted' : 'revoked'} verification queue access for ${existing.fullName}.`,
          ipAddress: getClientIp(req),
        });
        return rows;
      });

      return res.json({
        success: true,
        data: { id: updated.id, canReviewQueue: updated.canReviewQueue },
      });
    } catch (error) {
      console.error('Review access toggle failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'UPDATE_ERROR', message: 'Unable to update review queue access.' },
      });
    }
  }
);

const bulkUserSchema = z.object({
  records: z
    .array(
      z.object({
        institutional_id: z.string().trim().min(2),
        email: z.string().trim().email(),
        full_name: z.string().trim().min(2),
        role: z.enum(['STUDENT', 'TEACHER', 'ADMIN']),
        can_review_queue: z.boolean().optional(),
        grade: z.string().trim().optional(),
        section: z.string().trim().optional(),
        house: z.string().trim().optional(),
        academic_focus: z.string().trim().optional(),
      })
    )
    .min(1, 'At least one user record is required.'),
});

router.post(
  '/admin/users/bulk-import',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    const parsed = bulkUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Invalid bulk import payload.',
        },
      });
    }

    try {
      let importedCount = 0;
      await db.transaction(async (tx) => {
        for (const rec of parsed.data.records) {
          const email = rec.email.toLowerCase();
          const canReview =
            rec.role === 'ADMIN'
              ? true
              : rec.role === 'TEACHER'
                ? Boolean(rec.can_review_queue)
                : false;
          const [upserted] = await tx
            .insert(users)
            .values({
              institutionalId: rec.institutional_id,
              email,
              fullName: rec.full_name,
              role: rec.role,
              canReviewQueue: canReview,
              isActive: true,
            })
            .onConflictDoUpdate({
              target: users.email,
              set: {
                fullName: rec.full_name,
                role: rec.role,
                ...(rec.can_review_queue !== undefined ? { canReviewQueue: canReview } : {}),
                isActive: true,
              },
            })
            .returning();

          if (rec.role === 'STUDENT') {
            await tx
              .insert(studentProfiles)
              .values({
                userId: upserted.id,
                rollNumber: rec.institutional_id,
                grade: rec.grade || 'Grade 11',
                section: rec.section || 'A',
                house: rec.house ?? null,
                academicFocus: rec.academic_focus || 'General Studies',
                enrollmentYear: 2026,
              })
              .onConflictDoUpdate({
                target: studentProfiles.userId,
                set: {
                  rollNumber: rec.institutional_id,
                  grade: rec.grade || 'Grade 11',
                  section: rec.section || 'A',
                  house: rec.house ?? null,
                  academicFocus: rec.academic_focus || 'General Studies',
                },
              });
          }
          importedCount += 1;
        }

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'USERS_BULK_IMPORTED',
          entityType: 'USER_DIRECTORY',
          entityId: req.authUser!.id,
          previousState: null,
          newState: { importedCount },
          ipAddress: getClientIp(req),
        });
      });

      return res.status(201).json({
        success: true,
        data: { importedCount },
      });
    } catch (error) {
      console.error('Bulk import failed:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'IMPORT_ERROR',
          message: 'Bulk import failed. Verify institutional IDs and emails are unique.',
        },
      });
    }
  }
);

router.get('/admin/audit-logs', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));
  try {
    const rows = await db
      .select({
        id: auditLogs.id,
        actorId: auditLogs.actorId,
        actorName: users.fullName,
        actorRole: users.role,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        entityId: auditLogs.entityId,
        previousState: auditLogs.previousState,
        newState: auditLogs.newState,
        reason: auditLogs.reason,
        ipAddress: auditLogs.ipAddress,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .innerJoin(users, eq(users.id, auditLogs.actorId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);

    return res.json({
      success: true,
      data: {
        items: rows.map((r) => ({
          ...r,
          previousState: r.previousState as Record<string, unknown> | null,
          newState: r.newState as Record<string, unknown>,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error('Audit logs fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'AUDIT_ERROR', message: 'Unable to load immutable audit logs.' },
    });
  }
});

router.get('/admin/portfolio-entries', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: portfolioEntries.id,
        title: portfolioEntries.title,
        studentId: portfolioEntries.studentId,
        studentName: users.fullName,
        studentRollNumber: studentProfiles.rollNumber,
        categoryName: achievementCategories.name,
        sourceType: portfolioEntries.sourceType,
        provenanceLabel: portfolioEntries.provenanceLabel,
        eventDate: portfolioEntries.eventDate,
        isRevoked: portfolioEntries.isRevoked,
        revokedReason: portfolioEntries.revokedReason,
        verificationTimestamp: portfolioEntries.verificationTimestamp,
      })
      .from(portfolioEntries)
      .innerJoin(users, eq(users.id, portfolioEntries.studentId))
      .innerJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .innerJoin(achievementCategories, eq(achievementCategories.id, portfolioEntries.categoryId))
      .orderBy(desc(portfolioEntries.verificationTimestamp))
      .limit(100);

    return res.json({
      success: true,
      data: {
        items: rows.map((r) => ({
          ...r,
          verificationTimestamp: r.verificationTimestamp.toISOString(),
        })),
      },
    });
  } catch (error) {
    console.error('Admin portfolio entries fetch failed:', error);
    return res.status(500).json({
      success: false,
      error: { code: 'PORTFOLIO_ADMIN_ERROR', message: 'Unable to load published entries.' },
    });
  }
});

router.post(
  '/admin/portfolios/:entryId/revoke',
  requireAuth,
  requireRole('ADMIN'),
  async (req: AuthRequest, res) => {
    const entryId = req.params.entryId;
    const parsed = z
      .object({
        reason: z
          .string()
          .trim()
          .min(10, 'A formal revocation reason (minimum 10 characters) is required.'),
      })
      .safeParse(req.body);

    if (!z.string().uuid().safeParse(entryId).success || !parsed.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.success ? 'Invalid entry ID.' : parsed.error.issues[0]!.message,
        },
      });
    }

    try {
      const [entry] = await db
        .select()
        .from(portfolioEntries)
        .where(eq(portfolioEntries.id, entryId))
        .limit(1);

      if (!entry) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Published portfolio entry not found.' },
        });
      }
      if (entry.isRevoked) {
        return res.status(409).json({
          success: false,
          error: { code: 'ALREADY_REVOKED', message: 'This portfolio entry is already revoked.' },
        });
      }

      await db.transaction(async (tx) => {
        await tx
          .update(portfolioEntries)
          .set({
            isRevoked: true,
            revokedReason: parsed.data.reason,
            revokedBy: req.authUser!.id,
          })
          .where(eq(portfolioEntries.id, entryId));

        await tx.insert(notifications).values({
          recipientId: entry.studentId,
          type: 'PORTFOLIO_UPDATED',
          title: 'Portfolio Record Revoked by Administration',
          message: `"${entry.title}" was removed from your published transcript. Reason: ${parsed.data.reason}`,
          referenceType: 'PORTFOLIO_ENTRY',
          referenceId: entry.id,
        });

        await tx.insert(auditLogs).values({
          actorId: req.authUser!.id,
          action: 'PORTFOLIO_REVOKED',
          entityType: 'PORTFOLIO_ENTRY',
          entityId: entry.id,
          previousState: { isRevoked: false, title: entry.title },
          newState: { isRevoked: true, revokedReason: parsed.data.reason },
          reason: parsed.data.reason,
          ipAddress: getClientIp(req),
        });
      });

      return res.json({
        success: true,
        data: { entryId, isRevoked: true },
      });
    } catch (error) {
      console.error('Portfolio entry revocation failed:', error);
      return res.status(500).json({
        success: false,
        error: { code: 'REVOKE_ERROR', message: 'Failed to revoke portfolio entry.' },
      });
    }
  }
);

export default router;
