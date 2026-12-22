import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, isNull } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../../database/index.ts';
import { studentProfiles, users } from '../../database/schema.ts';
import type { AuthUser, UserRole } from '../../frontend/src/types/crest.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

const OWNER_ADMIN_EMAILS = new Set<string>([
  'ineedgeminipro1001@gmail.com',
  'stwarkiferner@gmail.com',
]);

const OWNER_TEACHER_EMAILS = new Set<string>([
  'pranavkeertijg@gmail.com',
]);

export interface AuthRequest extends Request {
  authUser?: AuthUser;
}

interface SignedSessionPayload {
  sub: string; // users.id
  exp: number; // unix ms
  kind: 'institutional_session';
}

export function signInstitutionalSessionToken(userId: string): string {
  const payload: SignedSessionPayload = {
    sub: userId,
    exp: Date.now() + 8 * 60 * 60 * 1000, // 8 hours
    kind: 'institutional_session',
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `csc.${encoded}.${sig}`;
}

export function verifyInstitutionalSessionToken(token: string): SignedSessionPayload | null {
  if (!token.startsWith('csc.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedSessionPayload;
    if (parsed.kind !== 'institutional_session' || !parsed.sub || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function hydrateAuthUserById(userId: string): Promise<AuthUser | null> {
  try {
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    const user = rows[0];
    if (!user || !user.isActive) return null;

    let profile: AuthUser['studentProfile'] = null;
    if (user.role === 'STUDENT') {
      const pRows = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, user.id))
        .limit(1);
      if (pRows[0]) {
        profile = {
          rollNumber: pRows[0].rollNumber,
          grade: pRows[0].grade,
          section: pRows[0].section,
          house: pRows[0].house,
          academicFocus: pRows[0].academicFocus,
          portraitUrl: pRows[0].portraitUrl,
          portfolioBio: pRows[0].portfolioBio,
          enrollmentYear: pRows[0].enrollmentYear,
        };
      }
    }

    return {
      id: user.id,
      institutionalId: user.institutionalId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      avatarUrl: user.avatarUrl,
      portfolioTheme: user.portfolioTheme || 'executive-obsidian',
      canReviewQueue: user.role === 'ADMIN' || Boolean(user.canReviewQueue),
      mfaEnabled: user.mfaEnabled,
      studentProfile: profile,
    };
  } catch (error) {
    console.error('Failed to hydrate user record:', error);
    throw new Error('Authentication lookup failed.', { cause: error });
  }
}

function extractSchoolSid(email: string): string | null {
  const match = email.trim().toLowerCase().match(/^erd_(s\d{7})@csacademy\.in$/);
  return match ? match[1].toUpperCase() : null;
}

function normalizePersonName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(csa|cs academy|erd|kovai|tiruppur|trp|cbse)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function resolveForcedRole(email: string): UserRole | null {
  if (OWNER_ADMIN_EMAILS.has(email)) return 'ADMIN';
  if (OWNER_TEACHER_EMAILS.has(email)) return 'TEACHER';
  return null;
}

export async function syncFirebaseUserToDatabase(params: {
  uid: string;
  email: string;
  name?: string;
  picture?: string;
}): Promise<AuthUser> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const schoolSid = extractSchoolSid(normalizedEmail);
  const forcedRole = resolveForcedRole(normalizedEmail);
  try {
    // 1. Check by Firebase UID
    const byUid = await db.select().from(users).where(eq(users.uid, params.uid)).limit(1);
    if (byUid[0]) {
      if (forcedRole && byUid[0].role !== forcedRole) {
        await db
          .update(users)
          .set({
            role: forcedRole,
            canReviewQueue: true,
            avatarUrl: params.picture ?? byUid[0].avatarUrl,
          })
          .where(eq(users.id, byUid[0].id));
      }
      const hydrated = await hydrateAuthUserById(byUid[0].id);
      if (hydrated) return hydrated;
    }

    // 2. Check by institutional email (links existing pre-onboarded account to Firebase UID)
    const byEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (byEmail[0]) {
      await db
        .update(users)
        .set({
          uid: params.uid,
          role: forcedRole ?? byEmail[0].role,
          canReviewQueue: forcedRole ? true : byEmail[0].canReviewQueue,
          avatarUrl: params.picture ?? byEmail[0].avatarUrl,
        })
        .where(eq(users.id, byEmail[0].id));
      const hydrated = await hydrateAuthUserById(byEmail[0].id);
      if (hydrated) return hydrated;
    }

    // 3. Match by S+7-digit school ID if present in erd_s<7digits>@csacademy.in
    if (schoolSid) {
      const bySid = await db
        .select()
        .from(users)
        .where(eq(users.institutionalId, schoolSid))
        .limit(1);
      if (bySid[0]) {
        await db
          .update(users)
          .set({
            uid: params.uid,
            email: normalizedEmail,
            avatarUrl: params.picture ?? bySid[0].avatarUrl,
          })
          .where(eq(users.id, bySid[0].id));
        const hydrated = await hydrateAuthUserById(bySid[0].id);
        if (hydrated) return hydrated;
      }
    }

    // 4. Link an unlinked pre-onboarded student by normalized name (prevents duplicate accounts)
    if (!forcedRole && params.name?.trim()) {
      const targetNorm = normalizePersonName(params.name);
      if (targetNorm.length >= 4) {
        const unlinkedStudents = await db
          .select()
          .from(users)
          .where(and(eq(users.role, 'STUDENT'), isNull(users.uid)));
        const matches = unlinkedStudents.filter(
          (u) => normalizePersonName(u.fullName) === targetNorm
        );
        if (matches.length === 1) {
          const matched = matches[0];
          await db
            .update(users)
            .set({
              uid: params.uid,
              email: normalizedEmail,
              avatarUrl: params.picture ?? matched.avatarUrl,
            })
            .where(eq(users.id, matched.id));
          const hydrated = await hydrateAuthUserById(matched.id);
          if (hydrated) return hydrated;
        }
      }
    }

    // 5. Upsert new user safely under concurrency
    const defaultRole: UserRole = forcedRole ?? 'STUDENT';
    const shortCode = params.uid.slice(0, 6).toUpperCase();
    const institutionalId =
      defaultRole === 'ADMIN'
        ? `ADM-2026-${shortCode}`
        : defaultRole === 'TEACHER'
          ? `FAC-2026-${shortCode}`
          : schoolSid || `S${String(Math.floor(1000000 + Math.random() * 8999999))}`;

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: normalizedEmail,
        institutionalId,
        fullName: params.name?.trim() || normalizedEmail.split('@')[0],
        role: defaultRole,
        canReviewQueue: defaultRole === 'ADMIN' || defaultRole === 'TEACHER',
        avatarUrl: params.picture ?? null,
        isActive: true,
        mfaEnabled: false,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          uid: params.uid,
          avatarUrl: params.picture ?? null,
        },
      })
      .returning();

    const createdUser = inserted[0];
    if (createdUser.role === 'STUDENT') {
      await db
        .insert(studentProfiles)
        .values({
          userId: createdUser.id,
          rollNumber: institutionalId,
          grade: 'Grade 11',
          section: 'A',
          house: null,
          academicFocus: 'General Studies',
          enrollmentYear: 2026,
        })
        .onConflictDoNothing();
    }

    const hydrated = await hydrateAuthUserById(createdUser.id);
    if (!hydrated) {
      throw new Error('Unable to load synchronized user profile.');
    }
    return hydrated;
  } catch (error) {
    console.error('Failed to sync Firebase user:', error);
    throw new Error('User synchronization failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication bearer token is required.' },
    });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Empty authentication token.' },
    });
  }

  // Path 1: Server-signed institutional sandbox/session token
  if (token.startsWith('csc.')) {
    const payload = verifyInstitutionalSessionToken(token);
    if (!payload) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_SESSION', message: 'Session token is invalid or expired.' },
      });
    }
    try {
      const user = await hydrateAuthUserById(payload.sub);
      if (!user) {
        return res.status(401).json({
          success: false,
          error: { code: 'ACCOUNT_INACTIVE', message: 'Account not found or inactive.' },
        });
      }
      req.authUser = user;
      return next();
    } catch {
      return res.status(503).json({
        success: false,
        error: { code: 'AUTH_SERVICE_UNAVAILABLE', message: 'Authentication database error.' },
      });
    }
  }

  // Path 2: Firebase Google Sign-In ID token
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email) {
      return res.status(401).json({
        success: false,
        error: { code: 'EMAIL_REQUIRED', message: 'Verified institutional email is required.' },
      });
    }
    const syncedUser = await syncFirebaseUserToDatabase({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name,
      picture: decoded.picture,
    });
    req.authUser = syncedUser;
    return next();
  } catch (error) {
    console.error('Firebase ID token verification failed:', error);
    return res.status(401).json({
      success: false,
      error: { code: 'INVALID_TOKEN', message: 'Invalid or expired Firebase ID token.' },
    });
  }
};

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
    }
    if (!allowedRoles.includes(req.authUser.role)) {
      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN_ROLE',
          message: `Access restricted to roles: ${allowedRoles.join(', ')}.`,
        },
      });
    }
    return next();
  };
};

export const requireReviewQueue = (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  if (!req.authUser) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
  }
  const allowed =
    req.authUser.role === 'ADMIN' ||
    (req.authUser.role === 'TEACHER' && req.authUser.canReviewQueue);
  if (!allowed) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'QUEUE_ACCESS_DENIED',
        message: 'Verification queue access is restricted to designated faculty verifiers.',
      },
    });
  }
  return next();
};
