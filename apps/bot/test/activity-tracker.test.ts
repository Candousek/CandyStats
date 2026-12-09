import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import {
  ActivityTracker,
  countWords,
  type TrackableChannelInfo,
  type TrackableGuildInfo,
  type TrackableUserInfo,
} from '../src/services/activity-tracker.js';

describe('ActivityTracker', () => {
  let client: SqliteDatabaseClient;
  let repo: StatsRepository;
  let tracker: ActivityTracker;

  const guild: TrackableGuildInfo = {
    id: 'g1',
    name: 'Test Server',
    icon: null,
    memberCount: 20,
    afkChannelId: 'vc-afk',
  };
  const human: TrackableUserInfo = {
    id: 'u1',
    username: 'vojta',
    globalName: 'Vojta',
    avatar: null,
    bot: false,
  };
  const botUser: TrackableUserInfo = {
    id: 'b1',
    username: 'helper-bot',
    globalName: null,
    avatar: null,
    bot: true,
  };
  const textChannel: TrackableChannelInfo = {
    id: 'c1',
    guildId: 'g1',
    name: 'general',
    type: 0,
    parentId: null,
  };
  const voiceA: TrackableChannelInfo = {
    id: 'vc1',
    guildId: 'g1',
    name: 'Voice A',
    type: 2,
    parentId: null,
  };
  const voiceB: TrackableChannelInfo = {
    id: 'vc2',
    guildId: 'g1',
    name: 'Voice B',
    type: 2,
    parentId: null,
  };
  const voiceAfk: TrackableChannelInfo = {
    id: 'vc-afk',
    guildId: 'g1',
    name: 'AFK',
    type: 2,
    parentId: null,
  };

  beforeEach(() => {
    client = createSqliteClient(':memory:');
    applySqliteMigrations(client);
    repo = new StatsRepository(client);
    tracker = new ActivityTracker(repo, new Logger('test', { level: 'silent' }));
  });

  afterEach(() => {
    client.close();
  });

  it('counts words cleanly and ignores bots and DMs', async () => {
    expect(countWords('  hello   world \n test  ')).toBe(3);
    expect(countWords('   ')).toBe(0);

    const now = new Date('2026-12-09T12:00:00.000Z');
    await tracker.handleMessage({
      guild,
      author: human,
      channel: textChannel,
      content: 'hello candy stats',
      attachmentCount: 2,
      createdTimestamp: now.getTime(),
    });

    // Ignored: bot & DM
    await tracker.handleMessage({
      guild,
      author: botUser,
      channel: textChannel,
      content: 'ignored bot message',
      attachmentCount: 0,
      createdTimestamp: now.getTime(),
    });
    await tracker.handleMessage({
      guild: null,
      author: human,
      channel: textChannel,
      content: 'ignored dm message',
      attachmentCount: 0,
      createdTimestamp: now.getTime(),
    });

    await tracker.handleReactionAdd({ guild, user: human, channel: textChannel }, now.getTime());

    const stats = await repo.getUserGuildStats('g1', 'u1', '7d', now);
    expect(stats?.messageCount).toBe(1);
    expect(stats?.wordCount).toBe(3);
    expect(stats?.attachmentCount).toBe(2);
    expect(stats?.reactionGivenCount).toBe(1);
  });

  it('tracks voice join, channel switch, AFK exclusion, and leave', async () => {
    const t0 = new Date('2026-12-09T10:00:00.000Z').getTime();

    // Join Voice A
    await tracker.handleVoiceStateUpdate(
      { guild, user: human, channel: null, mute: false, deaf: false },
      { guild, user: human, channel: voiceA, mute: false, deaf: false },
      t0,
    );

    // Switch to Voice B after 10 minutes
    await tracker.handleVoiceStateUpdate(
      { guild, user: human, channel: voiceA, mute: false, deaf: false },
      { guild, user: human, channel: voiceB, mute: false, deaf: false },
      t0 + 10 * 60_000,
    );

    // Move to AFK after 5 minutes in Voice B -> ends session, does NOT start AFK session
    await tracker.handleVoiceStateUpdate(
      { guild, user: human, channel: voiceB, mute: false, deaf: false },
      { guild, user: human, channel: voiceAfk, mute: false, deaf: false },
      t0 + 15 * 60_000,
    );

    expect(await repo.getActiveVoiceSession('g1', 'u1')).toBeNull();

    const stats = await repo.getUserGuildStats('g1', 'u1', '7d', new Date(t0 + 20 * 60_000));
    expect(stats?.voiceMinutes).toBe(15);
    expect(stats?.voiceSessionCount).toBe(2);

    const channels = await repo.getGuildChannelBreakdown('g1', {
      range: '7d',
      type: 'voice',
      now: new Date(t0 + 20 * 60_000),
    });
    expect(channels.find((c) => c.channelId === 'vc1')?.voiceMinutes).toBe(10);
    expect(channels.find((c) => c.channelId === 'vc2')?.voiceMinutes).toBe(5);
    expect(channels.find((c) => c.channelId === 'vc-afk')).toBeUndefined();
  });

  it('reconciles stale and active voice sessions on startup without phantom offline time', async () => {
    const t0 = new Date('2026-12-09T09:00:00.000Z').getTime();
    await repo.startVoiceSession({
      guildId: 'g1',
      userId: 'u1',
      channelId: 'vc1',
      joinedAt: t0,
    });
    // Flushed 3 minutes at 09:03, then bot went offline
    await repo.flushVoiceSession('g1', 'u1', t0 + 3 * 60_000);

    // Bot restarts 2 hours later: u1 is no longer in voice, u2 is live in Voice B
    const tRestart = t0 + 120 * 60_000;
    const u2: TrackableUserInfo = {
      id: 'u2',
      username: 'klara',
      globalName: 'Klára',
      avatar: null,
      bot: false,
    };

    const res = await tracker.reconcileGuildVoiceSessions(
      {
        guild,
        activeMembers: [{ user: u2, channel: voiceB, mute: false, deaf: false }],
      },
      tRestart,
    );

    expect(res).toEqual({ closed: 1, started: 1 });

    // u1 kept only the 3 flushed minutes, not 120 offline minutes
    const u1Stats = await repo.getUserGuildStats('g1', 'u1', '7d', new Date(tRestart));
    expect(u1Stats?.voiceMinutes).toBe(3);

    const u2Session = await repo.getActiveVoiceSession('g1', 'u2');
    expect(u2Session?.channelId).toBe('vc2');
    expect(u2Session?.joinedAt).toBe(tRestart);
  });

  it('records member join/leave and marks deleted channels', async () => {
    const now = new Date('2026-12-09T12:00:00.000Z');
    await tracker.handleChannelUpdate(textChannel, now.getTime());
    await tracker.handleMemberJoin(guild, now.getTime());
    await tracker.handleMemberLeave(guild, now.getTime());
    await tracker.handleChannelDelete('c1');

    const channels = await repo.listGuildChannels('g1');
    expect(channels[0]?.deleted).toBe(true);

    const growth = await repo.getMemberGrowthSeries('g1', '7d', now);
    expect(growth[6]).toEqual({ day: '2026-12-09', joins: 1, leaves: 1, net: 0 });
  });
});
