import type { StatsRepository } from '@candystats/db';
import {
  type SessionGuild,
  type UserSession,
  hasAdminPermission,
} from './session.js';

const DISCORD_API_BASE = 'https://discord.com/api/v10';

export function isDiscordOAuthConfigured(): boolean {
  return Boolean(
    process.env.DISCORD_CLIENT_ID?.trim() &&
      process.env.DISCORD_CLIENT_SECRET?.trim(),
  );
}

export function isDemoModeEnabled(): boolean {
  if (process.env.DEMO_MODE?.trim().toLowerCase() === 'false') {
    return false;
  }
  return process.env.DEMO_MODE?.trim().toLowerCase() === 'true' || !isDiscordOAuthConfigured();
}

export function getDiscordRedirectUri(origin?: string): string {
  const configured = process.env.DISCORD_REDIRECT_URI?.trim();
  if (configured) return configured;
  const base = origin || process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000';
  return `${base.replace(/\/$/, '')}/api/auth/callback`;
}

export const BOT_INVITE_PERMISSIONS = '85024';

export function buildBotInviteUrl(guildId?: string): string | null {
  const clientId =
    process.env.DISCORD_CLIENT_ID?.trim() ||
    process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID?.trim();
  if (!clientId) return null;

  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('permissions', BOT_INVITE_PERMISSIONS);
  url.searchParams.set('scope', 'bot applications.commands');
  if (guildId) {
    url.searchParams.set('guild_id', guildId);
  }
  return url.toString();
}

export function buildDiscordAuthorizeUrl(state: string, origin?: string): string {
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  if (!clientId) {
    throw new Error('DISCORD_CLIENT_ID is not configured');
  }
  const url = new URL('https://discord.com/oauth2/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('redirect_uri', getDiscordRedirectUri(origin));
  url.searchParams.set('scope', 'identify guilds');
  url.searchParams.set('state', state);
  return url.toString();
}

export async function exchangeDiscordCode(
  code: string,
  origin?: string,
): Promise<string> {
  const clientId = process.env.DISCORD_CLIENT_ID?.trim();
  const clientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('Discord OAuth2 credentials are missing');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'authorization_code',
    code,
    redirect_uri: getDiscordRedirectUri(origin),
  });

  const res = await fetch(`${DISCORD_API_BASE}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Discord token exchange failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Discord token response missing access_token');
  }
  return data.access_token;
}

interface DiscordApiUser {
  id: string;
  username: string;
  global_name?: string | null;
  avatar?: string | null;
}

interface DiscordApiGuild {
  id: string;
  name: string;
  icon?: string | null;
  owner?: boolean;
  permissions?: string;
}

export async function fetchDiscordProfileAndGuilds(
  accessToken: string,
): Promise<{ user: UserSession['user']; guilds: SessionGuild[] }> {
  const headers = { Authorization: `Bearer ${accessToken}` };

  const [userRes, guildsRes] = await Promise.all([
    fetch(`${DISCORD_API_BASE}/users/@me`, { headers }),
    fetch(`${DISCORD_API_BASE}/users/@me/guilds`, { headers }),
  ]);

  if (!userRes.ok) {
    throw new Error(`Discord /users/@me failed (${userRes.status})`);
  }
  if (!guildsRes.ok) {
    throw new Error(`Discord /users/@me/guilds failed (${guildsRes.status})`);
  }

  const rawUser = (await userRes.json()) as DiscordApiUser;
  const rawGuilds = (await guildsRes.json()) as DiscordApiGuild[];

  return {
    user: {
      id: rawUser.id,
      username: rawUser.username,
      globalName: rawUser.global_name ?? null,
      avatar: rawUser.avatar ?? null,
    },
    guilds: rawGuilds.map((g) => {
      const permissions = g.permissions ?? '0';
      const owner = Boolean(g.owner);
      return {
        id: g.id,
        name: g.name,
        icon: g.icon ?? null,
        owner,
        permissions,
        isAdmin: hasAdminPermission(permissions, owner),
      };
    }),
  };
}

const MEMBER_ROLE_CACHE_TTL_MS = 60_000;
const globalRoleCache = globalThis as unknown as {
  __candystatsMemberRolesCache?: Map<string, { roleIds: string[]; expiresAt: number }>;
};

function getMemberRolesCache() {
  if (!globalRoleCache.__candystatsMemberRolesCache) {
    globalRoleCache.__candystatsMemberRolesCache = new Map();
  }
  return globalRoleCache.__candystatsMemberRolesCache;
}

export function clearMemberRolesCache(): void {
  globalRoleCache.__candystatsMemberRolesCache?.clear();
}

export async function fetchGuildMemberRoleIds(
  guildId: string,
  userId: string,
): Promise<string[]> {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) return [];

  const cache = getMemberRolesCache();
  const key = `${guildId}:${userId}`;
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.roleIds;
  }

  if (cache.size > 1000) {
    for (const [k, entry] of cache.entries()) {
      if (entry.expiresAt <= now) cache.delete(k);
    }
    if (cache.size > 1000) {
      cache.clear();
    }
  }

  try {
    const res = await fetch(
      `${DISCORD_API_BASE}/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bot ${token}` } },
    );

    if (res.status === 404) {
      cache.set(key, { roleIds: [], expiresAt: now + MEMBER_ROLE_CACHE_TTL_MS });
      return [];
    }

    if (!res.ok) {
      return [];
    }

    const data = (await res.json()) as { roles?: unknown };
    const roleIds = Array.isArray(data.roles)
      ? data.roles.filter((r): r is string => typeof r === 'string')
      : [];
    cache.set(key, { roleIds, expiresAt: now + MEMBER_ROLE_CACHE_TTL_MS });
    return roleIds;
  } catch {
    return [];
  }
}

export async function leaveGuildViaDiscordApi(
  guildId: string,
): Promise<{ leftViaDiscord: boolean; status?: number }> {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) {
    return { leftViaDiscord: false };
  }

  try {
    const res = await fetch(`${DISCORD_API_BASE}/users/@me/guilds/${encodeURIComponent(guildId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bot ${token}` },
    });
    if (res.status === 204 || res.status === 404) {
      return { leftViaDiscord: true, status: res.status };
    }
    return { leftViaDiscord: false, status: res.status };
  } catch {
    return { leftViaDiscord: false };
  }
}

export async function buildDemoSession(
  persona: 'admin' | 'member',
  repo: StatsRepository,
): Promise<Omit<UserSession, 'exp'>> {
  const trackedGuilds = await repo.listGuilds();
  const demoUser = await repo.getUserById('200000000000000001');

  const guilds: SessionGuild[] =
    trackedGuilds.length > 0
      ? trackedGuilds.map((g, index) => {
          const isAdmin = persona === 'admin' ? index === 0 : false;
          return {
            id: g.id,
            name: g.name,
            icon: g.icon,
            owner: isAdmin,
            permissions: isAdmin ? '8' : '0',
            isAdmin,
          };
        })
      : [
          {
            id: '100000000000000001',
            name: 'Candy Dev Community',
            icon: null,
            owner: persona === 'admin',
            permissions: persona === 'admin' ? '8' : '0',
            isAdmin: persona === 'admin',
          },
        ];

  return {
    user: {
      id: demoUser?.id ?? '200000000000000001',
      username: demoUser?.username ?? 'vojta',
      globalName: demoUser?.globalName ?? 'Vojta',
      avatar: demoUser?.avatar ?? null,
    },
    guilds,
    isDemo: true,
  };
}
