export const SESSION_COOKIE_NAME = 'ghstats_owner_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface RuntimeSecrets {
  GITHUB_TOKEN?: string;
  GHSTATS_ACCESS_TOKEN?: string;
  CF_ACCESS_ALLOWED_EMAIL?: string;
  PUBLIC_SITE_URL?: string;
}

export interface AuthState {
  isOwner: boolean;
  authMode: 'local-dev' | 'cf-access' | 'owner-cookie' | 'public';
  hasAccessTokenConfigured: boolean;
  canPublishReadme: boolean;
  canViewPrivate: boolean;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded =
      input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/**
 * Constant-time string comparison using SHA-256 digests over Web Crypto
 * to avoid leaking token length or prefix timing differences.
 */
export async function timingSafeEqualStrings(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(a)),
    crypto.subtle.digest('SHA-256', encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`ghstats-session-v1:${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export async function createSignedSessionToken(secret: string): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);
  const expiresAt = issuedAt + SESSION_TTL_SECONDS;
  const nonceBytes = new Uint8Array(16);
  crypto.getRandomValues(nonceBytes);
  const payload = `${issuedAt}.${expiresAt}.${toBase64Url(nonceBytes)}`;

  const key = await importHmacKey(secret);
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload)),
  );
  return `${payload}.${toBase64Url(signature)}`;
}

export async function verifySignedSessionToken(
  token: string | null | undefined,
  secret: string,
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 4) return false;

  const [issuedStr, expiresStr, nonce, sigStr] = parts;
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const sigBytes = fromBase64Url(sigStr);
  if (!sigBytes) return false;

  const payload = `${issuedStr}.${expiresStr}.${nonce}`;
  const key = await importHmacKey(secret);
  return crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes.buffer as ArrayBuffer,
    new TextEncoder().encode(payload),
  );
}

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const map: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (key) {
      map[key] = decodeURIComponent(value);
    }
  }
  return map;
}

export function isLocalRequest(request: Request): boolean {
  try {
    const { hostname } = new URL(request.url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

export async function evaluateAuthState(
  request: Request,
  secrets: RuntimeSecrets,
): Promise<AuthState> {
  const accessToken = secrets.GHSTATS_ACCESS_TOKEN?.trim() ?? '';
  const hasAccessTokenConfigured = accessToken.length > 0;

  // 1. Cloudflare Access email check (if explicitly configured)
  const allowedEmail = secrets.CF_ACCESS_ALLOWED_EMAIL?.trim().toLowerCase();
  const cfEmail = request.headers.get('cf-access-authenticated-user-email')?.trim().toLowerCase();
  if (allowedEmail && cfEmail && (await timingSafeEqualStrings(cfEmail, allowedEmail))) {
    return {
      isOwner: true,
      authMode: 'cf-access',
      hasAccessTokenConfigured,
      canPublishReadme: true,
      canViewPrivate: true,
    };
  }

  // 2. Signed owner session cookie
  if (hasAccessTokenConfigured) {
    const cookies = parseCookieHeader(request.headers.get('cookie'));
    const sessionToken = cookies[SESSION_COOKIE_NAME];
    if (await verifySignedSessionToken(sessionToken, accessToken)) {
      return {
        isOwner: true,
        authMode: 'owner-cookie',
        hasAccessTokenConfigured,
        canPublishReadme: true,
        canViewPrivate: true,
      };
    }

    // Also allow Bearer header for automated API calls by owner
    const authHeader = request.headers.get('authorization');
    if (authHeader?.startsWith('Bearer ')) {
      const provided = authHeader.slice(7).trim();
      if (await timingSafeEqualStrings(provided, accessToken)) {
        return {
          isOwner: true,
          authMode: 'owner-cookie',
          hasAccessTokenConfigured,
          canPublishReadme: true,
          canViewPrivate: true,
        };
      }
    }
  }

  // 3. Local development convenience (when no access token lock is configured on localhost)
  if (isLocalRequest(request) && !hasAccessTokenConfigured) {
    return {
      isOwner: true,
      authMode: 'local-dev',
      hasAccessTokenConfigured: false,
      canPublishReadme: true,
      canViewPrivate: true,
    };
  }

  // 4. Default public-safe mode (no private data, no mutating publishes)
  return {
    isOwner: false,
    authMode: 'public',
    hasAccessTokenConfigured,
    canPublishReadme: false,
    canViewPrivate: false,
  };
}

export function buildSessionSetCookieHeader(token: string, request: Request): string {
  const secure = !isLocalRequest(request);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(request: Request): string {
  const secure = !isLocalRequest(request);
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildSecurityHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    ...extra,
  };
}
