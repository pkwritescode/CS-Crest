import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const BASE_EVIDENCE_DIR = path.resolve(process.cwd(), 'uploads', 'evidence');
const SIGNED_URL_SECRET =
  process.env.EVIDENCE_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
};

export const MAX_EVIDENCE_BYTES = 10 * 1024 * 1024; // 10 MB per TRD

function verifyMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  return false;
}

export function saveEvidenceFile(
  buffer: Buffer,
  mimeType: string
): { fileKey: string; mimeType: string } {
  const ext = ALLOWED_MIME_TO_EXT[mimeType];
  if (!ext) {
    throw new Error('Unsupported evidence format. Allowed: PDF, JPG, PNG.');
  }
  if (buffer.length > MAX_EVIDENCE_BYTES) {
    throw new Error('Evidence file exceeds maximum size limit of 10 MB.');
  }
  if (!verifyMagicBytes(buffer, mimeType)) {
    throw new Error('File contents do not match the declared PDF/JPG/PNG format.');
  }

  fs.mkdirSync(BASE_EVIDENCE_DIR, { recursive: true });
  const fileKey = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(BASE_EVIDENCE_DIR, fileKey);

  // Strict path traversal confinement check
  if (!targetPath.startsWith(BASE_EVIDENCE_DIR + path.sep)) {
    throw new Error('Invalid storage path.');
  }

  fs.writeFileSync(targetPath, buffer);
  return { fileKey, mimeType };
}

interface SignedEvidencePayload {
  fileKey: string;
  mimeType: string;
  exp: number;
}

export function createSignedEvidenceToken(
  fileKey: string,
  mimeType: string,
  ttlSeconds = 300
): { token: string; expiresInSec: number } {
  const payload: SignedEvidencePayload = {
    fileKey,
    mimeType,
    exp: Date.now() + ttlSeconds * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNED_URL_SECRET)
    .update(encoded)
    .digest('base64url');
  return {
    token: `${encoded}.${sig}`,
    expiresInSec: ttlSeconds,
  };
}

export function resolveSignedEvidenceFile(token: string): {
  filePath: string;
  mimeType: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNED_URL_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedEvidencePayload;
    if (!payload.fileKey || !payload.mimeType || Date.now() > payload.exp) {
      return null;
    }
    // Enforce clean UUID filename without directory traversal characters
    if (!/^[a-f0-9-]+\.(pdf|jpg|png)$/i.test(payload.fileKey)) {
      return null;
    }
    const resolvedPath = path.resolve(BASE_EVIDENCE_DIR, payload.fileKey);
    if (!resolvedPath.startsWith(BASE_EVIDENCE_DIR + path.sep)) {
      return null;
    }
    if (!fs.existsSync(resolvedPath)) {
      return null;
    }
    return { filePath: resolvedPath, mimeType: payload.mimeType };
  } catch {
    return null;
  }
}
