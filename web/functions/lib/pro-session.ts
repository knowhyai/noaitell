import { createHmac, createSecretKey, hkdfSync, timingSafeEqual } from 'node:crypto';
import { isOrderId, normalizeEmail } from './events';
import { isPlan, normalizePrivateKey, setting, type Plan } from './waffo';
import type { Entitlement } from './entitlements';
import type { Env } from './platform';

const cookie = '__Host-noaitell-pro';
const attributes = 'Path=/; HttpOnly; Secure; SameSite=Lax';
const lifetime = 90 * 24 * 60 * 60;
const domain = 'noaitell-pro-session-v1';

interface Session {
  orderId: string;
  email: string; // Keyed fingerprint. No customer email appears in the cookie.
  plan: Plan;
  exp: number;
}

function sessionKey(env: Env) {
  const secret = setting(env, 'PRO_SESSION_SECRET');
  const privateKey = setting(env, 'WAFFO_PRIVATE_KEY');
  if (!secret && !privateKey) throw new Error('Missing session signing key');
  return createSecretKey(new Uint8Array(hkdfSync('sha256', secret || normalizePrivateKey(privateKey!), domain, 'cookie-hmac', 32)));
}

function mac(key: ReturnType<typeof sessionKey>, purpose: string, value: string) {
  return createHmac('sha256', key).update(purpose).update('\0').update(value).digest();
}

export function emailMatches(env: Env, session: Session, email: string) {
  return timingSafeEqual(new Uint8Array(mac(sessionKey(env), 'email', normalizeEmail(email))), new Uint8Array(Buffer.from(session.email, 'base64url')));
}

export function issueSession(env: Env, entitlement: Entitlement) {
  const key = sessionKey(env);
  const session: Session = {
    orderId: entitlement.orderId, email: mac(key, 'email', normalizeEmail(entitlement.email)).toString('base64url'),
    plan: entitlement.plan, exp: Math.floor(Date.now() / 1000) + lifetime,
  };
  const payload = Buffer.from(JSON.stringify(session)).toString('base64url');
  return `${cookie}=${payload}.${mac(key, 'session', payload).toString('base64url')}; Max-Age=${lifetime}; ${attributes}`;
}

export const clearSession = () => `${cookie}=; Max-Age=0; ${attributes}`;

export function readSession(env: Env, request: Request): Session | null {
  const value = request.headers.get('Cookie')?.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${cookie}=`))?.slice(cookie.length + 1);
  if (!value || !/^[\w-]{1,768}\.[\w-]{43}$/.test(value)) return null;
  try {
    const [payload, signature] = value.split('.') as [string, string];
    const given = Buffer.from(signature, 'base64url');
    if (given.toString('base64url') !== signature || !timingSafeEqual(new Uint8Array(mac(sessionKey(env), 'session', payload)), new Uint8Array(given))) return null;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (isOrderId(claims?.orderId) && isPlan(claims.plan) && typeof claims.email === 'string' &&
        /^[\w-]{43}$/.test(claims.email) && Number.isInteger(claims.exp) && claims.exp > Date.now() / 1000) return claims;
  } catch { /* Invalid or expired session. */ }
  return null;
}
