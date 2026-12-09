import type { StatsRepository } from '@candystats/db';
import type { AdminGuildEntry, BlockedGuildEntry } from '@candystats/shared';
import { leaveGuildViaDiscordApi } from './discord-oauth.js';
import { AccessError } from './rbac.js';
import {
  type UserSession,
  getConfiguredBotOwnerIds,
  isBotAdmin,
} from './session.js';

const SNOWFLAKE_RE = /^\d{5,32}$/;

export interface BotAdminOverviewPayload {
  guilds: AdminGuildEntry[];
  blocklist: BlockedGuildEntry[];
  ownerIdsConfigured: boolean;
}

export type DisconnectMode = 'discord' | 'demo' | 'queued';

export type LeaveGuildFn = (
  guildId: string,
) => Promise<{ leftViaDiscord: boolean; status?: number }>;

export function requireBotAdmin(session: UserSession | null | undefined): UserSession {
  if (!session) {
    throw new AccessError(401, 'Unauthorized');
  }
  if (!isBotAdmin(session)) {
    throw new AccessError(403, 'Bot administrator access required.');
  }
  return session;
}

export function validateGuildSnowflake(guildId: string): string {
  const trimmed = guildId.trim();
  if (!SNOWFLAKE_RE.test(trimmed)) {
    throw new AccessError(400, `Invalid Discord server ID: "${trimmed}".`);
  }
  return trimmed;
}

export async function loadBotAdminOverview(options: {
  repo: StatsRepository;
  session: UserSession | null | undefined;
  now?: Date;
}): Promise<BotAdminOverviewPayload> {
  requireBotAdmin(options.session);
  const [guilds, blocklist] = await Promise.all([
    options.repo.listAdminGuilds(options.now),
    options.repo.listBlockedGuilds(),
  ]);

  return {
    guilds,
    blocklist,
    ownerIdsConfigured: getConfiguredBotOwnerIds().length > 0,
  };
}

export async function disconnectGuildAsAdmin(options: {
  repo: StatsRepository;
  session: UserSession | null | undefined;
  guildId: string;
  leaveFn?: LeaveGuildFn;
  now?: number;
}): Promise<{ mode: DisconnectMode; overview: BotAdminOverviewPayload }> {
  const session = requireBotAdmin(options.session);
  const guildId = validateGuildSnowflake(options.guildId);
  const guild = await options.repo.getGuildById(guildId);
  if (!guild) {
    throw new AccessError(404, 'Server not found in database.');
  }

  const leaveFn = options.leaveFn ?? leaveGuildViaDiscordApi;
  const leaveRes = await leaveFn(guildId);
  const now = options.now ?? Date.now();

  let mode: DisconnectMode;
  if (leaveRes.leftViaDiscord) {
    await options.repo.setGuildBotPresent(guildId, false, now);
    mode = 'discord';
  } else if (session.isDemo && !process.env.DISCORD_TOKEN?.trim()) {
    await options.repo.setGuildBotPresent(guildId, false, now);
    mode = 'demo';
  } else {
    await options.repo.requestGuildLeave(guildId, now);
    mode = 'queued';
  }

  return {
    mode,
    overview: await loadBotAdminOverview({
      repo: options.repo,
      session,
      now: new Date(now),
    }),
  };
}

export async function blockGuildAsAdmin(options: {
  repo: StatsRepository;
  session: UserSession | null | undefined;
  guildId: string;
  reason?: string | null;
  disconnectNow?: boolean;
  leaveFn?: LeaveGuildFn;
  now?: number;
}): Promise<{
  entry: BlockedGuildEntry;
  disconnectMode: DisconnectMode | null;
  overview: BotAdminOverviewPayload;
}> {
  const session = requireBotAdmin(options.session);
  const guildId = validateGuildSnowflake(options.guildId);
  const reason = options.reason ? options.reason.trim().slice(0, 200) : null;
  const now = options.now ?? Date.now();

  const entry = await options.repo.blockGuild({
    guildId,
    reason: reason || null,
    blockedBy: session.user.id,
    blockedAt: now,
  });

  let disconnectMode: DisconnectMode | null = null;
  if (options.disconnectNow !== false) {
    const existingGuild = await options.repo.getGuildById(guildId);
    const leaveFn = options.leaveFn ?? leaveGuildViaDiscordApi;
    const leaveRes = await leaveFn(guildId);
    if (leaveRes.leftViaDiscord) {
      if (existingGuild) {
        await options.repo.setGuildBotPresent(guildId, false, now);
      }
      disconnectMode = 'discord';
    } else if (existingGuild) {
      if (session.isDemo && !process.env.DISCORD_TOKEN?.trim()) {
        await options.repo.setGuildBotPresent(guildId, false, now);
        disconnectMode = 'demo';
      } else {
        await options.repo.requestGuildLeave(guildId, now);
        disconnectMode = 'queued';
      }
    }
  }

  return {
    entry,
    disconnectMode,
    overview: await loadBotAdminOverview({
      repo: options.repo,
      session,
      now: new Date(now),
    }),
  };
}

export async function unblockGuildAsAdmin(options: {
  repo: StatsRepository;
  session: UserSession | null | undefined;
  guildId: string;
  now?: number;
}): Promise<{ removed: boolean; overview: BotAdminOverviewPayload }> {
  const session = requireBotAdmin(options.session);
  const guildId = validateGuildSnowflake(options.guildId);
  const removed = await options.repo.unblockGuild(guildId);
  const now = options.now ?? Date.now();

  return {
    removed,
    overview: await loadBotAdminOverview({
      repo: options.repo,
      session,
      now: new Date(now),
    }),
  };
}
