import crypto from 'crypto';
import nodemailer from 'nodemailer';

const DEFAULT_APPROVAL_EMAIL = 'ineedgeminipro1001@gmail.com';
const TOKEN_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

export type OdEmailAction = 'approve' | 'suggest' | 'reject';

export interface OdDecisionTokenPayload {
  odId: string;
  action: OdEmailAction;
  recipient: string;
  exp: number;
  kind: 'od_email_decision';
}

export interface OdApprovalEmailInput {
  odId: string;
  odCode: string;
  eventTitle: string;
  eventType: string;
  startDate: string;
  endDate: string;
  venue: string;
  organizingBody: string;
  escortingTeachers: string;
  coordinatorName: string;
  coordinatorEmail: string;
  students: Array<{ fullName: string; institutionalId: string }>;
  isReapplication?: boolean;
}

export interface OdApprovalEmailResult {
  sent: boolean;
  recipient: string;
  reason?: string;
  approveUrl: string;
  suggestUrl: string;
  rejectUrl: string;
  messageId?: string;
}

function getApprovalSecret(): string {
  return process.env.SESSION_SECRET || process.env.OD_EMAIL_SECRET || EPHEMERAL_FALLBACK_SECRET;
}

export function getOdApprovalRecipient(): string {
  return (process.env.OD_APPROVAL_EMAIL || DEFAULT_APPROVAL_EMAIL).trim();
}

export function getAppBaseUrl(): string {
  const configured = (process.env.APP_URL || 'http://localhost:3000').trim();
  return configured.replace(/\/+$/, '');
}

export function signOdDecisionToken(
  odId: string,
  action: OdEmailAction,
  recipient: string
): string {
  const payload: OdDecisionTokenPayload = {
    odId,
    action,
    recipient,
    exp: Date.now() + TOKEN_TTL_MS,
    kind: 'od_email_decision',
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getApprovalSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOdDecisionToken(token: string): OdDecisionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getApprovalSecret())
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
    ) as OdDecisionTokenPayload;
    if (
      parsed.kind !== 'od_email_decision' ||
      !parsed.odId ||
      (parsed.action !== 'approve' &&
        parsed.action !== 'suggest' &&
        parsed.action !== 'reject') ||
      !parsed.recipient ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildTransporter() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  if (!user || !pass) return null;

  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE
    ? process.env.SMTP_SECURE.toLowerCase() === 'true'
    : port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
}

export async function sendOdApprovalEmail(
  input: OdApprovalEmailInput
): Promise<OdApprovalEmailResult> {
  const recipient = getOdApprovalRecipient();
  const baseUrl = getAppBaseUrl();

  const approveToken = signOdDecisionToken(input.odId, 'approve', recipient);
  const suggestToken = signOdDecisionToken(input.odId, 'suggest', recipient);
  const rejectToken = signOdDecisionToken(input.odId, 'reject', recipient);

  const approveUrl = `${baseUrl}/api/v1/od-requests/${encodeURIComponent(
    input.odId
  )}/email-decision?token=${encodeURIComponent(approveToken)}`;
  const suggestUrl = `${baseUrl}/api/v1/od-requests/${encodeURIComponent(
    input.odId
  )}/email-decision?token=${encodeURIComponent(suggestToken)}`;
  const rejectUrl = `${baseUrl}/api/v1/od-requests/${encodeURIComponent(
    input.odId
  )}/email-decision?token=${encodeURIComponent(rejectToken)}`;

  const transporter = buildTransporter();
  if (!transporter) {
    console.warn(
      `[OD Email] SMTP_USER/SMTP_PASS not configured — skipping email to ${recipient} for ${input.odCode}.`
    );
    console.info(`[OD Email Preview] Approve URL: ${approveUrl}`);
    console.info(`[OD Email Preview] Suggest URL: ${suggestUrl}`);
    console.info(`[OD Email Preview] Reject URL:  ${rejectUrl}`);
    return {
      sent: false,
      recipient,
      reason: 'SMTP_NOT_CONFIGURED',
      approveUrl,
      suggestUrl,
      rejectUrl,
    };
  }

  const fromAddress =
    process.env.SMTP_FROM?.trim() ||
    `CS Crest <${process.env.SMTP_USER?.trim()}>`;

  const studentListText = input.students
    .map((s) => `- ${s.fullName} (${s.institutionalId})`)
    .join('\n');

  const studentRowsHtml = input.students
    .map(
      (s) =>
        `<tr>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(
            s.fullName
          )}</td>
          <td style="padding:6px 10px;border-bottom:1px solid #e2e8f0;font-size:12px;color:#475569;font-family:monospace;">${escapeHtml(
            s.institutionalId
          )}</td>
        </tr>`
    )
    .join('');

  const tag = input.isReapplication ? 'OD Re-application' : 'OD Approval Request';
  const subject = `[CS Crest] ${tag}: ${input.odCode} — ${input.eventTitle}`;

  const text = [
    input.isReapplication
      ? `Updated On-Duty (OD) Re-application`
      : `New On-Duty (OD) Approval Request`,
    ``,
    `OD Code: ${input.odCode}`,
    `Event: ${input.eventTitle} (${input.eventType})`,
    `Dates: ${input.startDate} to ${input.endDate}`,
    `Venue: ${input.venue}`,
    `Organizing Body: ${input.organizingBody}`,
    `Coordinator: ${input.coordinatorName} (${input.coordinatorEmail})`,
    `Escorting Teachers: ${input.escortingTeachers}`,
    ``,
    `Students (${input.students.length}):`,
    studentListText,
    ``,
    `Approve:         ${approveUrl}`,
    `Suggest Changes: ${suggestUrl}`,
    `Reject:          ${rejectUrl}`,
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f6fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d6deef;border-radius:14px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#181d38;color:#ffffff;">
          <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#93a3ff;font-weight:600;">CS Crest · ${
            input.isReapplication ? 'Updated Re-application' : 'On-Duty Approval'
          }</div>
          <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">${escapeHtml(
            input.odCode
          )} — ${escapeHtml(input.eventTitle)}</h1>
        </td>
      </tr>
      <tr>
        <td style="padding:22px 24px;">
          <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">
            <strong>${escapeHtml(input.coordinatorName)}</strong> (${escapeHtml(
    input.coordinatorEmail
  )}) ${
    input.isReapplication
      ? 'updated and re-applied for this On-Duty request.'
      : 'submitted a new On-Duty request for your review.'
  }
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:collapse;margin-bottom:18px;">
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#64748b;width:150px;border-bottom:1px solid #e2e8f0;">Event Type</td>
              <td style="padding:8px 12px;font-size:13px;color:#0f172a;font-weight:500;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                input.eventType
              )}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;">Dates</td>
              <td style="padding:8px 12px;font-size:13px;color:#0f172a;font-weight:500;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                input.startDate
              )} to ${escapeHtml(input.endDate)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;">Venue</td>
              <td style="padding:8px 12px;font-size:13px;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                input.venue
              )}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#64748b;border-bottom:1px solid #e2e8f0;">Organizing Body</td>
              <td style="padding:8px 12px;font-size:13px;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(
                input.organizingBody
              )}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;font-size:13px;color:#64748b;">Escorting Teachers</td>
              <td style="padding:8px 12px;font-size:13px;color:#0f172a;">${escapeHtml(
                input.escortingTeachers
              )}</td>
            </tr>
          </table>

          <div style="font-size:13px;font-weight:600;color:#0f172a;margin:0 0 8px;">
            Student Roster (${input.students.length})
          </div>
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="border:1px solid #e2e8f0;border-radius:10px;border-collapse:collapse;margin-bottom:22px;">
            ${studentRowsHtml}
          </table>

          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 14px;">
            <tr>
              <td style="padding-right:8px;">
                <a href="${escapeHtml(
                  approveUrl
                )}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 18px;background:#059669;color:#ffffff;text-decoration:none;border-radius:9px;font-size:13px;font-weight:600;">
                  Approve OD
                </a>
              </td>
              <td style="padding-right:8px;">
                <a href="${escapeHtml(
                  suggestUrl
                )}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 18px;background:#d97706;color:#ffffff;text-decoration:none;border-radius:9px;font-size:13px;font-weight:600;">
                  Suggest Changes
                </a>
              </td>
              <td>
                <a href="${escapeHtml(
                  rejectUrl
                )}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:11px 18px;background:#dc2626;color:#ffffff;text-decoration:none;border-radius:9px;font-size:13px;font-weight:600;">
                  Reject OD
                </a>
              </td>
            </tr>
          </table>
          <p style="margin:0;font-size:12px;color:#64748b;line-height:1.5;">
            Each button opens a lightweight confirmation card in a new tab (your email stays open). Or reply directly to this email and your message will appear as an in-app notification for the faculty coordinator. Returned or rejected requests auto-remove after 30 days unless updated and re-applied. Links expire in 14 days.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const monitorInbox = process.env.SMTP_USER?.trim() || input.coordinatorEmail;
  const info = await transporter.sendMail({
    from: fromAddress,
    to: recipient,
    replyTo: monitorInbox,
    subject,
    text,
    html,
  });

  return {
    sent: true,
    recipient,
    approveUrl,
    suggestUrl,
    rejectUrl,
    messageId: info.messageId,
  };
}
