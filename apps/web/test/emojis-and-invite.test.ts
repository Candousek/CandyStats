import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { resolveEmojiUrl } from '@/lib/discord-assets';
import { BOT_INVITE_PERMISSIONS, buildBotInviteUrl } from '@/lib/discord-oauth';
import {
  loadChannelDetailPayload,
  loadDashboardPayload,
  loadUserDetailPayload,
} from '@/lib/rbac';
import type { UserSession } from '@/lib/session';

describe('Top Emojis & Bot Invite URL', () => {
  let dbClient: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');
  const origClientId = process.env.DISCORD_CLIENT_ID;
  const origPubClientId = process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID;

  const session: UserSession = {
    user: { id: 'u1', username: 'vojta', globalName: 'Vojta', avatar: null },
    guilds: [
      { id: 'g1', name: 'Admin Guild', icon: null, owner: true, permissions: '8', isAdmin: true },
    ],
    isDemo: true,
    exp: Date.now() + 60_000,
  };

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    repo = new StatsRepository(dbClient);

    await repo.upsertGuild({ id: 'g1', name: 'Admin Guild', memberCount: 50 });
    await repo.upsertUser({ id: 'u1', username: 'vojta', globalName: 'Vojta' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });

    const ts = now.getTime();
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      emoji: { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false },
      timestamp: ts,
    });
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      emoji: { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false },
      timestamp: ts,
    });
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      emoji: { emojiKey: '777', emojiName: 'candy_spark', emojiId: '777', animated: true },
      timestamp: ts,
    });
  });

  afterEach(() => {
    dbClient.close();
    if (origClientId === undefined) delete process.env.DISCORD_CLIENT_ID;
    else process.env.DISCORD_CLIENT_ID = origClientId;
    if (origPubClientId === undefined) delete process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID;
    else process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID = origPubClientId;
  });

  it('builds Discord bot invite URLs only when DISCORD_CLIENT_ID is configured', () => {
    delete process.env.DISCORD_CLIENT_ID;
    delete process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID;
    expect(buildBotInviteUrl()).toBeNull();

    process.env.DISCORD_CLIENT_ID = '123456789012345678';
    const url = buildBotInviteUrl();
    expect(url).not.toBeNull();
    const parsed = new URL(url!);
    expect(parsed.origin + parsed.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(parsed.searchParams.get('client_id')).toBe('123456789012345678');
    expect(parsed.searchParams.get('permissions')).toBe(BOT_INVITE_PERMISSIONS);
    expect(parsed.searchParams.get('scope')).toBe('bot applications.commands');

    const withGuild = new URL(buildBotInviteUrl('100000000000000001')!);
    expect(withGuild.searchParams.get('guild_id')).toBe('100000000000000001');
  });

  it('resolves Discord custom emoji CDN URLs and skips Unicode emojis', () => {
    expect(resolveEmojiUrl(null, false)).toBeNull();
    expect(resolveEmojiUrl('777', false)).toBe('https://cdn.discordapp.com/emojis/777.webp?size=48');
    expect(resolveEmojiUrl('777', true)).toBe('https://cdn.discordapp.com/emojis/777.gif?size=48');
  });

  it('surfaces topEmojis across guild, personal, user detail, and channel detail payloads', async () => {
    const dash = await loadDashboardPayload({ repo, session, guildId: 'g1', range: '30d', now });
    expect(dash.server?.topEmojis).toHaveLength(2);
    expect(dash.server?.topEmojis[0]).toMatchObject({ emojiKey: '🔥', count: 2 });
    expect(dash.personal.topEmojis).toHaveLength(2);

    const userDetail = await loadUserDetailPayload({
      repo,
      session,
      guildId: 'g1',
      userId: 'u1',
      range: '30d',
      now,
    });
    expect(userDetail.topEmojis[1]).toMatchObject({ emojiId: '777', animated: true, count: 1 });

    const channelDetail = await loadChannelDetailPayload({
      repo,
      session,
      guildId: 'g1',
      channelId: 'c1',
      range: '30d',
      now,
    });
    expect(channelDetail.server?.topEmojis).toHaveLength(2);
  });
});
