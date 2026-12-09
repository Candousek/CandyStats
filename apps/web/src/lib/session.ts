import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE_NAME = 'candystats_session';
export const OAUTH_STATE_COOKIE_NAME = 'candystats_oauth_state';
export const LOCALE_COOKIE_NAME = 'candystats_locale';

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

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

export async function getServerSession(): Promise<UserSession | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySession(raw);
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
