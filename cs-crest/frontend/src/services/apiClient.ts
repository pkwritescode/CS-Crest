import type { ApiEnvelope } from '../types/crest.ts';

let activeBearerToken: string | null = null;

export function setApiToken(token: string | null) {
  activeBearerToken = token;
}

export function getApiToken(): string | null {
  return activeBearerToken;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(message: string, code: string, status: number, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (activeBearerToken) {
    headers.set('Authorization', `Bearer ${activeBearerToken}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api/v1${path}`, {
    ...options,
    headers,
  });

  const payload = (await response.json().catch(() => ({
    success: false,
    error: { code: 'INVALID_RESPONSE', message: 'Unexpected server response.' },
  }))) as ApiEnvelope<T>;

  if (!response.ok || !payload.success) {
    throw new ApiError(
      payload.error?.message || `Request failed (${response.status})`,
      payload.error?.code || 'REQUEST_FAILED',
      response.status,
      payload.error?.details
    );
  }

  return payload.data as T;
}

export async function apiDownloadBlob(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  if (activeBearerToken) {
    headers.set('Authorization', `Bearer ${activeBearerToken}`);
  }
  const response = await fetch(`/api/v1${path}`, { headers });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || 'Failed to download institutional transcript.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
