import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';

describe('StatsRepository', () => {
  let client: SqliteDatabaseClient;
  let repo: StatsRepository;
  const now = new Date('2026-12-09T12:00:00.000Z');

  beforeEach(() => {
    client = createSqliteClient(':memory:');
    applySqliteMigrations(client);
    repo = new StatsRepository(client);
  });

  afterEach(() => {
    client.close();
  });

  it('records messages, reactions, and updates streaks accurately', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Test Guild', memberCount: 25 });
    await repo.upsertUser({ id: 'u1', username: 'alice', globalName: 'Alice' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertChannel({ id: 'c2', guildId: 'g1', name: 'dev', type: 0 });

    // Day 1 & Day 2 consecutive, then gap, then Day 5 (today)
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 5,
      attachmentCount: 1,
      timestamp: new Date('2026-12-05T10:00:00.000Z').getTime(),
    });
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 3,
      timestamp: new Date('2026-12-06T11:00:00.000Z').getTime(),
    });
    // Gap on Dec 7, then Dec 8 + Dec 9
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c2',
      wordCount: 4,
      timestamp: new Date('2026-12-08T09:00:00.000Z').getTime(),
    });
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 8,
      timestamp: new Date('2026-12-09T09:00:00.000Z').getTime(),
    });
    await repo.recordReaction({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      timestamp: new Date('2026-12-09T09:05:00.000Z').getTime(),
    });

    const userStats = await repo.getUserGuildStats('g1', 'u1', '30d', now);
    expect(userStats).not.toBeNull();
    expect(userStats?.messageCount).toBe(4);
    expect(userStats?.wordCount).toBe(20);
    expect(userStats?.attachmentCount).toBe(1);
    expect(userStats?.reactionGivenCount).toBe(1);
    expect(userStats?.activeDays).toBe(4);
    expect(userStats?.currentStreak).toBe(2);
    expect(userStats?.longestStreak).toBe(2);
    expect(userStats?.favoriteTextChannel?.channelId).toBe('c1');
    expect(userStats?.messageRank).toBe(1);

    const overview = await repo.getGuildOverview('g1', '7d', now);
    expect(overview.totalMessages).toBe(4);
    expect(overview.totalWords).toBe(20);
    expect(overview.totalReactions).toBe(1);
    expect(overview.activeUsers).toBe(1);
    expect(overview.activeChannels).toBe(2);
  });

  it('tracks voice sessions without losing sub-minute remainders on flush', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Voice Guild', memberCount: 10 });
    await repo.upsertUser({ id: 'u1', username: 'bob' });
    await repo.upsertChannel({ id: 'vc1', guildId: 'g1', name: 'Lounge', type: 2 });

    const joinAt = new Date('2026-12-09T10:00:00.000Z').getTime();
    await repo.startVoiceSession({ guildId: 'g1', userId: 'u1', channelId: 'vc1', joinedAt: joinAt });

    // Flush at 2m 45s -> 2 whole minutes flushed, 45s remainder preserved
    const firstFlush = await repo.flushVoiceSession('g1', 'u1', joinAt + 165_000);
    expect(firstFlush).toBe(2);

    // End at 4m 10s total -> 2m 10s since lastFlushedAt -> 2 whole minutes flushed -> total 4m
    const endFlush = await repo.endVoiceSession('g1', 'u1', joinAt + 250_000);
    expect(endFlush).toBe(2);

    const sessionAfter = await repo.getActiveVoiceSession('g1', 'u1');
    expect(sessionAfter).toBeNull();

    const userStats = await repo.getUserGuildStats('g1', 'u1', '7d', now);
    expect(userStats?.voiceMinutes).toBe(4);
    expect(userStats?.voiceSessionCount).toBe(1);
    expect(userStats?.favoriteVoiceChannel?.channelId).toBe('vc1');
  });

  it('builds leaderboards, channel breakdowns, heatmaps, and member growth', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Community', memberCount: 50 });
    await repo.upsertUser({ id: 'u1', username: 'u1' });
    await repo.upsertUser({ id: 'u2', username: 'u2' });
    await repo.upsertChannel({ id: 't1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertChannel({ id: 'v1', guildId: 'g1', name: 'voice-1', type: 2 });

    const ts = new Date('2026-12-09T18:30:00.000Z').getTime();
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 't1', wordCount: 5, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 't1', wordCount: 5, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u2', channelId: 't1', wordCount: 3, timestamp: ts });

    await repo.recordVoiceMinutes({ guildId: 'g1', userId: 'u2', channelId: 'v1', minutes: 45, timestamp: ts });
    await repo.recordVoiceMinutes({ guildId: 'g1', userId: 'u1', channelId: 'v1', minutes: 10, timestamp: ts });

    await repo.recordMemberEvent({ guildId: 'g1', type: 'join', timestamp: ts });
    await repo.recordMemberEvent({ guildId: 'g1', type: 'join', timestamp: ts });
    await repo.recordMemberEvent({ guildId: 'g1', type: 'leave', timestamp: ts });

    const msgBoard = await repo.getGuildLeaderboard('g1', { sortBy: 'messages', range: '7d', now });
    expect(msgBoard.totalCount).toBe(2);
    expect(msgBoard.entries[0]?.userId).toBe('u1');
    expect(msgBoard.entries[1]?.userId).toBe('u2');

    const voiceBoard = await repo.getGuildLeaderboard('g1', { sortBy: 'voice', range: '7d', now });
    expect(voiceBoard.entries[0]?.userId).toBe('u2');
    expect(voiceBoard.entries[0]?.voiceMinutes).toBe(45);

    const channels = await repo.getGuildChannelBreakdown('g1', { range: '7d', type: 'text', now });
    expect(channels).toHaveLength(1);
    expect(channels[0]?.sharePercent).toBe(100);

    const series = await repo.getGuildActivitySeries('g1', '7d', now);
    expect(series).toHaveLength(7);
    expect(series[6]?.messages).toBe(3);
    expect(series[6]?.voiceMinutes).toBe(55);

    const heatmap = await repo.getGuildHourlyHeatmap('g1', 30, now);
    expect(heatmap).toHaveLength(168);
    // 2026-12-09 is Wednesday (UTC day 3), hour 18
    const wed18 = heatmap.find((c) => c.dayOfWeek === 3 && c.hour === 18);
    expect(wed18?.messages).toBe(3);
    expect(wed18?.voiceMinutes).toBe(55);

    const growth = await repo.getMemberGrowthSeries('g1', '7d', now);
    expect(growth).toHaveLength(7);
    expect(growth[6]).toEqual({ day: '2026-12-09', joins: 2, leaves: 1, net: 1 });
  });

  it('returns detailed channel stats, channel heatmap, top contributors, and per-user channel stats', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Detail Guild', memberCount: 30 });
    await repo.upsertUser({ id: 'u1', username: 'alice', globalName: 'Alice' });
    await repo.upsertUser({ id: 'u2', username: 'bob', globalName: 'Bob' });
    await repo.upsertChannel({ id: 't1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertChannel({ id: 't2', guildId: 'g1', name: 'dev', type: 0 });

    const ts = new Date('2026-12-09T14:00:00.000Z').getTime();
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 't1', wordCount: 10, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 't1', wordCount: 6, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u2', channelId: 't1', wordCount: 4, timestamp: ts });
    await repo.recordMessage({ guildId: 'g1', userId: 'u2', channelId: 't2', wordCount: 5, timestamp: ts });
    await repo.recordReaction({ guildId: 'g1', userId: 'u2', channelId: 't1', timestamp: ts });
    await repo.recordReaction({ guildId: 'g1', userId: 'u2', channelId: 't1', timestamp: ts });
    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 't1', timestamp: ts });

    const chDetails = await repo.getChannelDetails('g1', 't1', '7d', now);
    expect(chDetails?.totalMessages).toBe(3);
    expect(chDetails?.totalWords).toBe(20);
    expect(chDetails?.totalReactions).toBe(3);
    expect(chDetails?.activeUsers).toBe(2);
    expect(chDetails?.shareOfGuildMessages).toBe(75);

    const chBreakdown = await repo.getGuildChannelBreakdown('g1', { range: '7d', type: 'text', now });
    expect(chBreakdown.find((c) => c.channelId === 't1')?.reactionCount).toBe(3);

    const reactBoard = await repo.getGuildLeaderboard('g1', { sortBy: 'reactions', range: '7d', now });
    expect(reactBoard.entries[0]?.userId).toBe('u2');
    expect(reactBoard.entries[0]?.reactionCount).toBe(2);

    const chSeries = await repo.getChannelActivitySeries('g1', 't1', '7d', now);
    expect(chSeries).toHaveLength(7);
    expect(chSeries[6]?.messages).toBe(3);
    expect(chSeries[6]?.reactions).toBe(3);

    const chHeatmap = await repo.getChannelHourlyHeatmap('g1', 't1', 30, now);
    expect(chHeatmap).toHaveLength(168);
    expect(chHeatmap.find((c) => c.dayOfWeek === 3 && c.hour === 14)?.messages).toBe(3);

    const contributors = await repo.getChannelTopUsers('g1', 't1', { sortBy: 'reactions', range: '7d', now });
    expect(contributors.totalCount).toBe(2);
    expect(contributors.entries[0]?.userId).toBe('u2');
    expect(contributors.entries[0]?.reactionCount).toBe(2);

    const userCh = await repo.getUserChannelStats('g1', 'u1', 't1', '7d', now);
    expect(userCh?.messageCount).toBe(2);
    expect(userCh?.wordCount).toBe(16);

    const userChSeries = await repo.getUserChannelActivitySeries('g1', 'u1', 't1', '7d', now);
    expect(userChSeries).toHaveLength(7);
    expect(userChSeries[6]?.messages).toBe(2);
  });

  it('computes period-over-period deltas and invite summaries accurately', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Delta & Invite Guild', memberCount: 40 });
    await repo.upsertUser({ id: 'u1', username: 'alice', globalName: 'Alice' });
    await repo.upsertUser({ id: 'u2', username: 'bob', globalName: 'Bob' });
    await repo.upsertUser({ id: 'u3', username: 'charlie' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });

    // Previous 7d window (2026-11-26 .. 2026-12-02): 2 messages
    const prevTs = new Date('2026-11-30T10:00:00.000Z').getTime();
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 4, timestamp: prevTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 4, timestamp: prevTs });

    // Current 7d window (2026-12-03 .. 2026-12-09): 3 messages (+50%)
    const curTs = new Date('2026-12-08T10:00:00.000Z').getTime();
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 4, timestamp: curTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 4, timestamp: curTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u2', channelId: 'c1', wordCount: 4, timestamp: curTs });

    const guildDeltas = await repo.getGuildOverviewDeltas('g1', '7d', now);
    expect(guildDeltas?.messages.percent).toBe(50);
    expect(guildDeltas?.activeUsers.percent).toBe(100);
    expect(await repo.getGuildOverviewDeltas('g1', 'all', now)).toBeNull();

    const userDeltas = await repo.getUserGuildDeltas('g1', 'u1', '7d', now);
    expect(userDeltas?.messages).toEqual({ current: 2, previous: 2, percent: 0 });

    const chDeltas = await repo.getChannelDetailsDeltas('g1', 'c1', '7d', now);
    expect(chDeltas?.messages.percent).toBe(50);

    // Invites
    await repo.upsertInvite({
      guildId: 'g1',
      code: 'welcome',
      inviterId: 'u1',
      channelId: 'c1',
      uses: 5,
      maxUses: 0,
    });
    await repo.upsertInvite({
      guildId: 'g1',
      code: 'old-code',
      inviterId: 'u2',
      channelId: 'c1',
      uses: 3,
      maxUses: 5,
    });
    await repo.markInviteDeleted('g1', 'old-code');

    await repo.recordInviteJoin({
      guildId: 'g1',
      userId: 'u3',
      inviteCode: 'welcome',
      inviterId: 'u1',
      channelId: 'c1',
      uses: 6,
      timestamp: curTs,
    });
    await repo.recordInviteJoin({
      guildId: 'g1',
      userId: 'u2',
      inviteCode: 'old-code',
      inviterId: 'u2',
      channelId: 'c1',
      uses: 4,
      timestamp: prevTs,
    });

    const summary7d = await repo.getGuildInviteSummary('g1', '7d', now);
    expect(summary7d.activeCodes).toBe(1);
    expect(summary7d.totalJoinsInRange).toBe(1);
    expect(summary7d.totalAllTimeUses).toBe(10);
    expect(summary7d.invites[0]?.code).toBe('welcome');
    expect(summary7d.invites[0]?.joinsInRange).toBe(1);
    expect(summary7d.topInviters[0]?.userId).toBe('u1');
    expect(summary7d.topInviters[0]?.joinsInRange).toBe(1);
  });

  it('manages guild roles, channels list, settings, and ignored channels/roles', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Config Guild', locale: 'en' });
    await repo.upsertChannel({ id: 'c2', guildId: 'g1', name: 'voice-lounge', type: 2 });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertRole({ id: 'r1', guildId: 'g1', name: 'Member', position: 1, color: 0x3b82f6 });
    await repo.upsertRole({ id: 'r2', guildId: 'g1', name: 'Admin', position: 5, color: 0xef4444 });
    await repo.upsertRole({ id: 'r3', guildId: 'g1', name: 'Deleted Role', position: 9 });
    await repo.markRoleDeleted('r3');

    const roles = await repo.getGuildRoles('g1');
    expect(roles.map((r) => r.id)).toEqual(['r2', 'r1']);

    const channels = await repo.getGuildChannels('g1');
    expect(channels.map((c) => c.id)).toEqual(['c1', 'c2']);

    const defaults = await repo.getGuildSettings('g1');
    expect(defaults).toMatchObject({
      guildId: 'g1',
      locale: 'en',
      trackMessages: true,
      trackVoice: true,
      trackReactions: true,
      trackInvites: true,
      ignoreAfkVoice: true,
      ignoredChannelIds: [],
      ignoredRoleIds: [],
      adminRoleIds: [],
    });

    const updated = await repo.updateGuildSettings('g1', {
      locale: 'cs',
      trackReactions: false,
      ignoreAfkVoice: false,
      ignoredChannelIds: ['c2', 'c2', ' 999999999999999999 '],
      ignoredRoleIds: ['r1'],
      adminRoleIds: ['r-mod', 'r-mod', ' r-lead '],
    });
    expect(updated.locale).toBe('cs');
    expect(updated.trackReactions).toBe(false);
    expect(updated.trackMessages).toBe(true);
    expect(updated.ignoreAfkVoice).toBe(false);
    expect(updated.ignoredChannelIds).toEqual(['999999999999999999', 'c2']);
    expect(updated.ignoredRoleIds).toEqual(['r1']);
    expect(updated.adminRoleIds).toEqual(['r-lead', 'r-mod']);
    expect(await repo.getGuildAdminRoleIds('g1')).toEqual(['r-lead', 'r-mod']);

    const reloaded = await repo.getGuildSettings('g1');
    expect(reloaded.locale).toBe('cs');
    expect(reloaded.ignoredChannelIds).toEqual(['999999999999999999', 'c2']);
    expect(reloaded.adminRoleIds).toEqual(['r-lead', 'r-mod']);

    const cleared = await repo.updateGuildSettings('g1', { adminRoleIds: [] });
    expect(cleared.adminRoleIds).toEqual([]);
    expect(await repo.getGuildAdminRoleIds('g1')).toEqual([]);

    expect(await repo.addIgnoredChannel('g1', 'c1')).toBe(true);
    expect(await repo.addIgnoredChannel('g1', 'c1')).toBe(false);
    expect(await repo.removeIgnoredChannel('g1', 'c1')).toBe(true);
    expect(await repo.removeIgnoredChannel('g1', 'c1')).toBe(false);

    expect(await repo.addIgnoredRole('g1', 'r2')).toBe(true);
    expect(await repo.addIgnoredRole('g1', 'r2')).toBe(false);
    expect(await repo.removeIgnoredRole('g1', 'r2')).toBe(true);
    expect(await repo.removeIgnoredRole('g1', 'r2')).toBe(false);
  });

  it('tracks and aggregates top Unicode and custom reaction emojis per guild, user, and channel', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Emoji Guild' });
    await repo.upsertUser({ id: 'u1', username: 'vojta' });
    await repo.upsertUser({ id: 'u2', username: 'klara' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.upsertChannel({ id: 'c2', guildId: 'g1', name: 'memes', type: 0 });

    const fire = { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false };
    const candy = { emojiKey: '999', emojiName: 'candy', emojiId: '999', animated: true };
    const oldEmoji = { emojiKey: '👋', emojiName: '👋', emojiId: null, animated: false };

    const recentTs = new Date('2026-12-08T12:00:00.000Z').getTime();
    const oldTs = new Date('2026-10-01T12:00:00.000Z').getTime();

    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 'c1', emoji: fire, timestamp: recentTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u2', channelId: 'c1', emoji: fire, timestamp: recentTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 'c2', emoji: fire, timestamp: recentTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u2', channelId: 'c2', emoji: candy, timestamp: recentTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 'c1', emoji: oldEmoji, timestamp: oldTs });

    const guildTop7d = await repo.getGuildTopEmojis('g1', '7d', 10, now);
    expect(guildTop7d).toHaveLength(2);
    expect(guildTop7d[0]).toMatchObject({
      rank: 1,
      emojiKey: '🔥',
      count: 3,
      uniqueUsers: 2,
      sharePercent: 75,
    });
    expect(guildTop7d[1]).toMatchObject({
      rank: 2,
      emojiKey: '999',
      emojiName: 'candy',
      emojiId: '999',
      animated: true,
      count: 1,
      uniqueUsers: 1,
      sharePercent: 25,
    });

    const userTop = await repo.getUserTopEmojis('g1', 'u1', '7d', 10, now);
    expect(userTop).toHaveLength(1);
    expect(userTop[0]?.count).toBe(2);

    const ch2Top = await repo.getChannelTopEmojis('g1', 'c2', '7d', 10, now);
    expect(ch2Top).toHaveLength(2);

    const guildTopAll = await repo.getGuildTopEmojis('g1', 'all', 10, now);
    expect(guildTopAll).toHaveLength(3);
  });

  it('scopes overview, series, channels, emojis, and deltas strictly to custom date ranges', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Custom Range Guild' });
    await repo.upsertUser({ id: 'u1', username: 'vojta' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });

    const fire = { emojiKey: '🔥', emojiName: '🔥', emojiId: null, animated: false };
    const prevTs = new Date('2026-11-20T12:00:00.000Z').getTime(); // prev window: 2026-11-18..2026-11-24
    const inRangeTs = new Date('2026-11-27T12:00:00.000Z').getTime(); // custom: 2026-11-25..2026-12-01 (7d)
    const afterTs = new Date('2026-12-08T12:00:00.000Z').getTime(); // excluded from custom window

    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 4, timestamp: prevTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: inRangeTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 5, timestamp: inRangeTs });
    await repo.recordMessage({ guildId: 'g1', userId: 'u1', channelId: 'c1', wordCount: 9, timestamp: afterTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 'c1', emoji: fire, timestamp: inRangeTs });
    await repo.recordReaction({ guildId: 'g1', userId: 'u1', channelId: 'c1', emoji: fire, timestamp: afterTs });

    const customRange = 'custom:2026-11-25:2026-12-01' as const;
    const overview = await repo.getGuildOverview('g1', customRange, now);
    expect(overview.totalMessages).toBe(2);
    expect(overview.totalReactions).toBe(1);

    const deltas = await repo.getGuildOverviewDeltas('g1', customRange, now);
    expect(deltas?.messages).toEqual({ current: 2, previous: 1, percent: 100 });

    const series = await repo.getGuildActivitySeries('g1', customRange, now);
    expect(series).toHaveLength(7);
    expect(series[0]?.bucket).toBe('2026-11-25');
    expect(series[6]?.bucket).toBe('2026-12-01');
    expect(series.find((p) => p.bucket === '2026-11-27')?.messages).toBe(2);

    const channels = await repo.getGuildChannelBreakdown('g1', { range: customRange, now });
    expect(channels[0]?.messageCount).toBe(2);

    const emojis = await repo.getGuildTopEmojis('g1', customRange, 10, now);
    expect(emojis[0]?.count).toBe(1);
  });

  it('manages bot presence, pending leave requests, and guild blocklist', async () => {
    await repo.upsertGuild({ id: 'g1', name: 'Active Guild', memberCount: 100 });
    await repo.upsertGuild({ id: 'g2', name: 'Bad Guild', memberCount: 50 });
    await repo.upsertUser({ id: 'u1', username: 'vojta' });
    await repo.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await repo.recordMessage({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'c1',
      wordCount: 3,
      timestamp: now.getTime(),
    });

    await repo.blockGuild({
      guildId: 'g2',
      reason: 'Spam network',
      blockedBy: 'owner1',
      blockedAt: now.getTime(),
    });
    // Proactive block for an unseen guild ID
    await repo.blockGuild({
      guildId: '999999999999999999',
      reason: 'Pre-blocked',
      blockedBy: 'owner1',
      blockedAt: now.getTime() + 1000,
    });

    expect(await repo.isGuildBlocked('g2')).toBe(true);
    expect(await repo.isGuildBlocked('g1')).toBe(false);
    expect(await repo.getBlockedGuildIds()).toHaveLength(2);

    // listGuilds excludes blocked and left guilds, while listAdminGuilds includes all
    expect((await repo.listGuilds()).map((g) => g.id)).toEqual(['g1']);

    await repo.requestGuildLeave('g1', now.getTime());
    expect(await repo.getPendingLeaveGuildIds()).toEqual(['g1']);

    await repo.setGuildBotPresent('g1', false, now.getTime());
    expect(await repo.getPendingLeaveGuildIds()).toEqual([]);
    expect(await repo.listGuilds()).toEqual([]);

    const adminList = await repo.listAdminGuilds(now);
    expect(adminList).toHaveLength(2);
    expect(adminList.find((g) => g.id === 'g1')).toMatchObject({
      botPresent: false,
      blocked: false,
      messages30d: 1,
    });
    expect(adminList.find((g) => g.id === 'g2')).toMatchObject({
      botPresent: true,
      blocked: true,
      blockReason: 'Spam network',
    });

    const blocklist = await repo.listBlockedGuilds();
    expect(blocklist).toHaveLength(2);
    expect(blocklist[0]?.guildId).toBe('999999999999999999');
    expect(blocklist[0]?.guildName).toBeNull();

    expect(await repo.unblockGuild('g2')).toBe(true);
    expect(await repo.unblockGuild('g2')).toBe(false);
    await repo.setGuildBotPresent('g1', true, now.getTime());
    expect((await repo.listGuilds()).map((g) => g.id)).toEqual(['g1', 'g2']);
  });

  it('stores, reads, expires, and prunes web sessions with large payloads without user FK', async () => {
    const baseMs = new Date('2026-12-09T12:00:00.000Z').getTime();
    const guildsPayload = Array.from({ length: 120 }, (_, idx) => ({
      id: `guild-${idx}`,
      name: `Community Server #${idx}`,
      icon: 'abc123iconhash',
      owner: idx % 5 === 0,
      permissions: '2147483647',
      isAdmin: idx % 5 === 0,
    }));
    const largePayload = JSON.stringify({
      user: { id: 'oauth-only-user', username: 'oauthuser', globalName: 'OAuth User', avatar: null },
      guilds: guildsPayload,
      isDemo: false,
      exp: Math.floor((baseMs + 60_000) / 1000),
    });

    await repo.createWebSession({
      id: 'sess-expired',
      userId: 'oauth-only-user',
      payload: '{}',
      expiresAt: baseMs - 1000,
      createdAt: baseMs - 10_000,
    });

    await repo.createWebSession({
      id: 'sess-active',
      userId: 'oauth-only-user',
      payload: largePayload,
      expiresAt: baseMs + 60_000,
      createdAt: baseMs,
    });

    // Opportunistic prune removes already expired rows on create
    expect(await repo.getWebSession('sess-expired', baseMs)).toBeNull();

    const loaded = await repo.getWebSession('sess-active', baseMs + 1000);
    expect(loaded).not.toBeNull();
    expect(loaded?.userId).toBe('oauth-only-user');
    expect(JSON.parse(loaded!.payload).guilds).toHaveLength(120);

    // Reading after expiry returns null and removes the row
    expect(await repo.getWebSession('sess-active', baseMs + 60_000)).toBeNull();

    await repo.createWebSession({
      id: 'sess-prune-1',
      userId: 'u-prune',
      payload: '{}',
      expiresAt: baseMs + 5000,
      createdAt: baseMs,
    });
    await repo.createWebSession({
      id: 'sess-keep-1',
      userId: 'u-keep',
      payload: '{}',
      expiresAt: baseMs + 50_000,
      createdAt: baseMs,
    });

    const pruned = await repo.pruneExpiredWebSessions(baseMs + 5000);
    expect(pruned).toBe(1);
    expect(await repo.getWebSession('sess-keep-1', baseMs + 5000)).not.toBeNull();

    await repo.deleteWebSession('sess-keep-1');
    expect(await repo.getWebSession('sess-keep-1', baseMs + 5000)).toBeNull();
  });
});
