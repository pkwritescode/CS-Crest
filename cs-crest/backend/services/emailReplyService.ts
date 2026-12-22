import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { eq } from 'drizzle-orm';
import { db } from '../../database/index.ts';
import { auditLogs, notifications, odRequests } from '../../database/schema.ts';
import { getOdApprovalRecipient } from './emailService.ts';

const MIN_SYNC_INTERVAL_MS = 25_000;
let lastSyncAt = 0;
let syncInFlight: Promise<SyncRepliesResult> | null = null;

export interface SyncRepliesResult {
  checked: number;
  imported: number;
  skipped?: boolean;
  reason?: string;
}

function stripQuotedReply(rawText: string): string {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const cleaned: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^On .+ wrote:\s*$/i.test(trimmed)) break;
    if (/^From:\s+/i.test(trimmed) && cleaned.length > 0) break;
    if (/^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed)) break;
    if (trimmed === '--') break;
    if (trimmed.startsWith('>')) continue;
    cleaned.push(line);
  }
  return cleaned.join('\n').trim().slice(0, 600);
}

function extractOdCode(subject: string): string | null {
  const match = subject.match(/\bOD\s*#\s*(\d+)\b/i);
  return match ? `OD #${match[1]}` : null;
}

async function runImapSync(): Promise<SyncRepliesResult> {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) {
    return { checked: 0, imported: 0, skipped: true, reason: 'IMAP_NOT_CONFIGURED' };
  }

  const principalEmail = getOdApprovalRecipient().toLowerCase();
  const client = new ImapFlow({
    host: (process.env.IMAP_HOST || 'imap.gmail.com').trim(),
    port: Number(process.env.IMAP_PORT || 993),
    secure: true,
    auth: { user, pass },
    logger: false,
  });

  let checked = 0;
  let imported = 0;

  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      const uids = await client.search({ seen: false, from: principalEmail }, { uid: true });
      if (!uids || uids.length === 0) {
        return { checked: 0, imported: 0 };
      }

      checked = uids.length;
      for await (const msg of client.fetch(uids, { source: true, uid: true }, { uid: true })) {
        if (!msg.source) continue;
        const parsed = await simpleParser(msg.source);
        const subject = (parsed.subject || '').trim();
        const odCode = extractOdCode(subject);
        if (!odCode) {
          // Leave non-OD emails unread and untouched
          continue;
        }

        const fromAddress = (parsed.from?.value?.[0]?.address || principalEmail).toLowerCase();
        const replyBody = stripQuotedReply(parsed.text || '');
        if (!replyBody) {
          await client.messageFlagsAdd(msg.uid, ['\\Seen'], { uid: true });
          continue;
        }

        const [od] = await db
          .select()
          .from(odRequests)
          .where(eq(odRequests.odCode, odCode))
          .limit(1);

        if (!od) {
          await client.messageFlagsAdd(msg.uid, ['\\Seen'], { uid: true });
          continue;
        }

        await db.transaction(async (tx) => {
          await tx.insert(notifications).values({
            recipientId: od.coordinatorId,
            type: 'OD_CONFIRMATION_PROMPT',
            title: `Principal Replied (${od.odCode})`,
            message: `${fromAddress}: ${replyBody}`,
            referenceType: 'OD_REQUEST',
            referenceId: od.id,
          });

          await tx.insert(auditLogs).values({
            actorId: od.coordinatorId,
            action: 'OD_PRINCIPAL_EMAIL_REPLY',
            entityType: 'OD_REQUEST',
            entityId: od.id,
            previousState: { status: od.status, principalApprovalStatus: od.principalApprovalStatus },
            newState: {
              fromEmail: fromAddress,
              subject,
              replyPreview: replyBody.slice(0, 200),
              via: 'EMAIL_REPLY',
            },
            reason: replyBody,
          });
        });

        await client.messageFlagsAdd(msg.uid, ['\\Seen'], { uid: true });
        imported += 1;
      }
    } finally {
      lock.release();
    }
    return { checked, imported };
  } catch (error) {
    console.error('[OD Email Replies] IMAP sync failed:', error);
    return { checked, imported, reason: 'IMAP_ERROR' };
  } finally {
    await client.logout().catch(() => {});
  }
}

export async function syncPrincipalEmailReplies(options?: {
  force?: boolean;
}): Promise<SyncRepliesResult> {
  const now = Date.now();
  if (syncInFlight) return syncInFlight;
  if (!options?.force && now - lastSyncAt < MIN_SYNC_INTERVAL_MS) {
    return { checked: 0, imported: 0, skipped: true, reason: 'THROTTLED' };
  }

  lastSyncAt = now;
  syncInFlight = runImapSync().finally(() => {
    syncInFlight = null;
  });
  return syncInFlight;
}
