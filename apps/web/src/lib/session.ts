import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { StatsRepository } from '@candystats/db';
import { cookies } from 'next/headers';
import { getStatsRepository } from './db.js';

export const SESSION_COOKIE_NAME = 'candystats_session';
export const OAUTH_STATE_COOKIE_NAME = 'candystats_oauth_state';
export const LOCALE_COOKIE_NAME = 'candystats_locale';

export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const SESSION_ID_PATTERN = /^[a-f0-9_-]{16,128}$/i;

export interface SessionUser {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
}

export interface SessionGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
  isAdmin: boolean;
}

export interface UserSession {
  user: SessionUser;
  guilds: SessionGuild[];
  isDemo: boolean;
  exp: number;
}

const ADMIN_BIT = 0x8n;
const MANAGE_GUILD_BIT = 0x20n;

export function hasAdminPermission(
  permissions: string | bigint | number,
  isOwner = false,
): boolean {
  if (isOwner) return true;
  try {
    const bits = typeof permissions === 'bigint' ? permissions : BigInt(permissions);
    return (bits & ADMIN_BIT) !== 0n || (bits & MANAGE_GUILD_BIT) !== 0n;
  } catch {
    return false;
  }
}

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;
  return 'candystats-local-dev-secret-change-me';
}

function encodeBase64Url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function decodeBase64Url(input: string): Buffer {
  return Buffer.from(input, 'base64url');
}

export function signSession(
  payload: Omit<UserSession, 'exp'> & { exp?: number },
  secret: string = getSessionSecret(),
  nowSeconds: number = Math.floor(Date.now() / 1000),
): string {
  const full: UserSession = {
    user: payload.user,
    guilds: payload.guilds,
    isDemo: payload.isDemo,
    exp: payload.exp ?? nowSeconds + SESSION_TTL_SECONDS,
  };
  const encodedPayload = encodeBase64Url(JSON.stringify(full));
  const sig = createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${encodedPayload}.${sig}`;
}

export function verifySession(
  token: string | undefined | null,
  secret: string = getSessionSecret(),
  nowSeconds: number = Math.floor(Date.now() / 1000),
): UserSession | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = createHmac('sha256', secret).update(encodedPayload).digest();
  let actualSig: Buffer;
  try {
    actualSig = decodeBase64Url(providedSig);
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length) return null;
  if (!timingSafeEqual(actualSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(decodeBase64Url(encodedPayload).toString('utf8')) as UserSession;
    if (!parsed || !parsed.user?.id || !Array.isArray(parsed.guilds)) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowSeconds) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function signSessionId(
  sessionId: string,
  secret: string = getSessionSecret(),
): string {
  const sig = createHmac('sha256', secret)
    .update(`sid:${sessionId}`)
    .digest('base64url');
  return `sid.${sessionId}.${sig}`;
}

export function verifySessionId(
  token: string | undefined | null,
  secret: string = getSessionSecret(),
): string | null {
  if (!token || !token.startsWith('sid.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [, sessionId, providedSig] = parts;
  if (!sessionId || !providedSig || !SESSION_ID_PATTERN.test(sessionId)) {
    return null;
  }

  const expectedSig = createHmac('sha256', secret)
    .update(`sid:${sessionId}`)
    .digest();
  let actualSig: Buffer;
  try {
    actualSig = decodeBase64Url(providedSig);
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length) return null;
  if (!timingSafeEqual(actualSig, expectedSig)) return null;
  return sessionId;
}

export async function createServerSessionToken(
  payload: Omit<UserSession, 'exp'> & { exp?: number },
  repo?: StatsRepository,
  options?: { secret?: string; nowSeconds?: number },
): Promise<string> {
  const store = repo ?? getStatsRepository();
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const exp = payload.exp ?? nowSeconds + SESSION_TTL_SECONDS;
  const full: UserSession = {
    user: payload.user,
    guilds: payload.guilds,
    isDemo: payload.isDemo,
    exp,
  };

  const sessionId = randomBytes(24).toString('hex');
  await store.createWebSession({
    id: sessionId,
    userId: full.user.id,
    payload: JSON.stringify(full),
    expiresAt: exp * 1000,
    createdAt: nowSeconds * 1000,
  });

  return signSessionId(sessionId, options?.secret);
}

export async function resolveServerSession(
  rawToken: string | undefined | null,
  repo?: StatsRepository,
  options?: { secret?: string; nowSeconds?: number },
): Promise<UserSession | null> {
  if (!rawToken) return null;
  const nowSeconds = options?.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (rawToken.startsWith('sid.')) {
    const sessionId = verifySessionId(rawToken, options?.secret);
    if (!sessionId) return null;

    const store = repo ?? getStatsRepository();
    const row = await store.getWebSession(sessionId, nowSeconds * 1000);
    if (!row) return null;

    try {
      const parsed = JSON.parse(row.payload) as UserSession;
      if (!parsed || !parsed.user?.id || !Array.isArray(parsed.guilds)) return null;
      if (typeof parsed.exp !== 'number' || parsed.exp <= nowSeconds) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  return verifySession(rawToken, options?.secret, nowSeconds);
}

export async function destroyServerSession(
  rawToken: string | undefined | null,
  repo?: StatsRepository,
  secret: string = getSessionSecret(),
): Promise<void> {
  if (!rawToken || !rawToken.startsWith('sid.')) return;
  const sessionId = verifySessionId(rawToken, secret);
  if (!sessionId) return;
  const store = repo ?? getStatsRepository();
  await store.deleteWebSession(sessionId);
}

export async function getServerSession(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return resolveServerSession(raw);
}

export function getConfiguredBotOwnerIds(): string[] {
  const raw = [
    ...(process.env.BOT_OWNER_ID ? [process.env.BOT_OWNER_ID] : []),
    ...(process.env.BOT_OWNER_IDS ? process.env.BOT_OWNER_IDS.split(',') : []),
  ];
  const deduped: string[] = [];
  for (const part of raw) {
    const trimmed = part.trim();
    if (trimmed && !deduped.includes(trimmed)) {
      deduped.push(trimmed);
    }
  }
  return deduped;
}

export function isBotAdmin(session: UserSession | null | undefined): boolean {
  if (!session) return false;
  const ownerIds = getConfiguredBotOwnerIds();
  if (ownerIds.length > 0) {
    return ownerIds.includes(session.user.id);
  }
  return (
    session.isDemo &&
    session.user.id === '200000000000000001' &&
    session.guilds.some((g) => g.isAdmin)
  );
}
