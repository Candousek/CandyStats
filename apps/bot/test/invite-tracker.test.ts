import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import type {
  TrackableChannelInfo,
  TrackableGuildInfo,
  TrackableUserInfo,
} from '../src/services/activity-tracker.js';
import { InviteTracker, type TrackableInvite } from '../src/services/invite-tracker.js';

describe('InviteTracker', () => {
  let client: SqliteDatabaseClient;
  let repo: StatsRepository;
  let inviteTracker: InviteTracker;

  const guild: TrackableGuildInfo = {
    id: 'g1',
    name: 'Invite Guild',
    icon: null,
    memberCount: 15,
    afkChannelId: null,
  };
  const inviter: TrackableUserInfo = {
    id: 'u-inv',
    username: 'vojta',
    globalName: 'Vojta',
    avatar: null,
    bot: false,
  };
  const joiner1: TrackableUserInfo = {
    id: 'u-join1',
    username: 'newbie1',
    globalName: null,
    avatar: null,
    bot: false,
  };
  const joiner2: TrackableUserInfo = {
    id: 'u-join2',
    username: 'newbie2',
    globalName: null,
    avatar: null,
    bot: false,
  };
  const channel: TrackableChannelInfo = {
    id: 'c1',
    guildId: 'g1',
    name: 'welcome',
    type: 0,
    parentId: null,
  };

  beforeEach(() => {
    client = createSqliteClient(':memory:');
    applySqliteMigrations(client);
    repo = new StatsRepository(client);
    inviteTracker = new InviteTracker(repo, new Logger('test-inv', { level: 'silent' }));
  });

  afterEach(() => {
    client.close();
  });

  it('attributes member joins by diffing invite use counts', async () => {
    const t0 = new Date('2026-12-09T10:00:00.000Z').getTime();
    const initial: TrackableInvite[] = [
      {
        code: 'candy',
        guildId: 'g1',
        inviter,
        channel,
        uses: 4,
        maxUses: 0,
        temporary: false,
        createdTimestamp: t0 - 10_000,
        expiresTimestamp: null,
      },
    ];
    await inviteTracker.syncGuildInvites(guild, initial, t0);

    const afterJoin: TrackableInvite[] = [{ ...initial[0]!, uses: 5 }];
    const matched = await inviteTracker.handleMemberJoin(guild, joiner1, afterJoin, t0 + 5_000);
    expect(matched).toBe('candy');

    const summary = await repo.getGuildInviteSummary('g1', '7d', new Date(t0 + 10_000));
    expect(summary.totalJoinsInRange).toBe(1);
    expect(summary.invites[0]?.code).toBe('candy');
    expect(summary.invites[0]?.uses).toBe(5);
    expect(summary.topInviters[0]?.userId).toBe('u-inv');
  });

  it('attributes 1-use invites that Discord deletes right before GuildMemberAdd', async () => {
    const t0 = new Date('2026-12-09T10:00:00.000Z').getTime();
    const oneUseInvite: TrackableInvite = {
      code: 'single1',
      guildId: 'g1',
      inviter,
      channel,
      uses: 0,
      maxUses: 1,
      temporary: false,
      createdTimestamp: t0,
      expiresTimestamp: null,
    };

    await inviteTracker.handleInviteCreate(guild, oneUseInvite, t0);
    await inviteTracker.handleInviteDelete('g1', 'single1', t0 + 1_000);

    const matched = await inviteTracker.handleMemberJoin(guild, joiner2, [], t0 + 2_000);
    expect(matched).toBe('single1');

    const summary = await repo.getGuildInviteSummary('g1', '7d', new Date(t0 + 5_000));
    expect(summary.totalJoinsInRange).toBe(1);
    expect(summary.invites.find((i) => i.code === 'single1')?.uses).toBe(1);
  });

  it('skips invite attribution when trackInvites is disabled in guild settings', async () => {
    const t0 = new Date('2026-12-09T10:00:00.000Z').getTime();
    await repo.upsertGuild({ id: 'g1', name: 'Invite Guild' });
    await repo.updateGuildSettings('g1', { trackInvites: false });

    const initial: TrackableInvite[] = [
      {
        code: 'candy',
        guildId: 'g1',
        inviter,
        channel,
        uses: 4,
        maxUses: 0,
        temporary: false,
        createdTimestamp: t0 - 10_000,
        expiresTimestamp: null,
      },
    ];
    await inviteTracker.syncGuildInvites(guild, initial, t0);

    const matched = await inviteTracker.handleMemberJoin(
      guild,
      joiner1,
      [{ ...initial[0]!, uses: 5 }],
      t0 + 5_000,
    );
    expect(matched).toBeNull();

    const summary = await repo.getGuildInviteSummary('g1', '7d', new Date(t0 + 10_000));
    expect(summary.totalJoinsInRange).toBe(0);
  });
});
