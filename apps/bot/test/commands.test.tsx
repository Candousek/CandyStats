/** @jsxImportSource @candousek/candyhandler */
import { PermissionFlagsBits } from 'discord.js';
import {
  CommandType,
  ComponentType,
  InhibitorRunner,
  InhibitorScope,
} from '@candousek/candyhandler';
import {
  createMockClient,
  createMockCommandContext,
  createMockComponentContext,
} from '@candousek/candyhandler/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  StatsRepository,
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import { channelsCommand } from '../src/commands/channels.js';
import { helpCommand } from '../src/commands/help.js';
import { invitesCommand } from '../src/commands/invites.js';
import { leaderboardCommand } from '../src/commands/leaderboard.js';
import { serverCommand } from '../src/commands/server.js';
import { settingsCommand } from '../src/commands/settings.js';
import { statsCommand } from '../src/commands/stats.js';
import { serverRangeComponent } from '../src/components/server-range.js';
import { statsRangeComponent } from '../src/components/stats-range.js';
import { guildBlocklistInhibitor } from '../src/inhibitors/guild-blocklist.js';
import { csLocale, enLocale } from '../src/locales/index.js';
import { ActivityTracker } from '../src/services/activity-tracker.js';
import { InviteTracker } from '../src/services/invite-tracker.js';

describe('Bot Commands & Components', () => {
  let dbClient: SqliteDatabaseClient;
  let stats: StatsRepository;
  let tracker: ActivityTracker;

  beforeEach(async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);
    stats = new StatsRepository(dbClient);
    const appLogger = new Logger('test', { level: 'silent' });
    tracker = new ActivityTracker(stats, appLogger);

    await stats.upsertGuild({ id: 'g1', name: 'Candy Guild', memberCount: 40, locale: 'en' });
    await stats.upsertChannel({ id: 'c1', guildId: 'g1', name: 'general', type: 0 });
    await stats.upsertChannel({ id: 'vc1', guildId: 'g1', name: 'Lounge', type: 2 });

    const now = Date.now();
    for (let i = 1; i <= 12; i += 1) {
      const uid = `u${i}`;
      await stats.upsertUser({ id: uid, username: `member${i}`, globalName: `Member ${i}` });
      for (let m = 0; m < 13 - i; m += 1) {
        await stats.recordMessage({
          guildId: 'g1',
          userId: uid,
          channelId: 'c1',
          wordCount: 5,
          timestamp: now,
        });
      }
      await stats.recordVoiceMinutes({
        guildId: 'g1',
        userId: uid,
        channelId: 'vc1',
        minutes: i * 5,
        timestamp: now,
        incrementSessionCount: true,
      });
    }
  });

  afterEach(() => {
    dbClient.close();
  });

  function makeClient() {
    return createMockClient({
      i18n: {
        defaultLocale: 'en',
        fallbackLocale: 'en',
        locales: { en: enLocale, cs: csLocale },
        resolveLocale: async ({ guildId }) => {
          if (!guildId) return 'en';
          const g = await stats.getGuildById(guildId);
          return g?.locale ?? 'en';
        },
      },
      services: {
        dbClient,
        stats,
        tracker,
        inviteTracker: new InviteTracker(stats, new Logger('test', { level: 'silent' })),
        appLogger: new Logger('test', { level: 'silent' }),
      },
    });
  }

  it('renders /stats with Components V2 and supports Czech localization', async () => {
    const client = makeClient();
    const cmdMock = createMockCommandContext({
      client,
      command: statsCommand,
      type: CommandType.Slash,
      guild: { id: 'g1', name: 'Candy Guild' },
      user: { id: 'u1', username: 'member1' },
      args: { range: '30d' },
      locale: 'en',
    });

    await statsCommand.run(cmdMock.ctx);
    const reply = cmdMock.getLastReply() as Record<string, unknown>;
    expect(reply).toBeDefined();
    expect(reply.content).toBeUndefined();
    expect(reply.embeds).toBeUndefined();
    const serialized = JSON.stringify(reply);
    expect(serialized).toContain('User Statistics');
    expect(serialized).toContain('stats:range:u1:7d');

    const csMock = createMockCommandContext({
      client,
      command: statsCommand,
      type: CommandType.Slash,
      guild: { id: 'g1', name: 'Candy Guild' },
      user: { id: 'u1', username: 'member1' },
      args: { range: '30d' },
      locale: 'cs',
    });

    await statsCommand.run(csMock.ctx);
    expect(JSON.stringify(csMock.getLastReply())).toContain('Statistiky uživatele');
  });

  it('handles /server and server:range button updates', async () => {
    const client = makeClient();
    const cmdMock = createMockCommandContext({
      client,
      command: serverCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      args: { range: '30d' },
    });

    await serverCommand.run(cmdMock.ctx);
    const serialized = JSON.stringify(cmdMock.getLastReply());
    expect(serialized).toContain('Server Overview');
    expect(serialized).toContain('#general');
    expect(serialized).toContain('Lounge');
    expect(serialized).toContain('server:range:7d');

    const serverMatch = serverRangeComponent.match('server:range:7d');
    expect(serverMatch.matched).toBe(true);
    expect(serverMatch.params).toEqual({ range: '7d' });

    const btnMock = createMockComponentContext({
      client,
      component: serverRangeComponent,
      type: ComponentType.Button,
      guild: { id: 'g1', name: 'Candy Guild' },
      customId: 'server:range:7d',
      params: serverMatch.params,
    });

    await serverRangeComponent.run(btnMock.ctx);
    expect(btnMock.updates).toHaveLength(1);
    expect(JSON.stringify(btnMock.updates[0])).toContain('7 days');
  });

  it('handles stats:range button updates', async () => {
    const client = makeClient();
    const statsMatch = statsRangeComponent.match('stats:range:u1:all');
    expect(statsMatch.matched).toBe(true);
    expect(statsMatch.params).toEqual({ userId: 'u1', range: 'all' });

    const btnMock = createMockComponentContext({
      client,
      component: statsRangeComponent,
      type: ComponentType.Button,
      guild: { id: 'g1', name: 'Candy Guild' },
      customId: 'stats:range:u1:all',
      params: statsMatch.params,
    });

    await statsRangeComponent.run(btnMock.ctx);
    expect(btnMock.updates).toHaveLength(1);
    expect(JSON.stringify(btnMock.updates[0])).toContain('All time');
  });

  it('paginates /leaderboard and renders /channels', async () => {
    const client = makeClient();
    const lbMock = createMockCommandContext({
      client,
      command: leaderboardCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      args: { metric: 'voice', range: '30d' },
    });

    const lbPromise = leaderboardCommand.run(lbMock.ctx);
    await new Promise((r) => setTimeout(r, 20));
    lbMock.collector.stop('test-done');
    await lbPromise;

    const lbSerialized = JSON.stringify(lbMock.replies[0]);
    expect(lbSerialized).toContain('Leaderboard');
    expect(lbSerialized).toContain('Member 12'); // u12 has highest voice minutes (60m)

    const chMock = createMockCommandContext({
      client,
      command: channelsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      args: { type: 'text', range: '30d' },
    });

    await channelsCommand.run(chMock.ctx);
    const chSerialized = JSON.stringify(chMock.getLastReply());
    expect(chSerialized).toContain('Channel Activity');
    expect(chSerialized).toContain('#general');
  });

  it('enforces ManageGuild permission on /settings and updates guild locale', async () => {
    const client = makeClient();
    const runner = new InhibitorRunner();

    const deniedMock = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [],
      subcommand: 'language',
      args: { locale: 'cs' },
    });
    const deniedGate = await runner.run(deniedMock.ctx, settingsCommand, InhibitorScope.Command);
    expect(deniedGate.allowed).toBe(false);

    const allowedMock = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'language',
      args: { locale: 'cs' },
    });
    const allowedGate = await runner.run(allowedMock.ctx, settingsCommand, InhibitorScope.Command);
    expect(allowedGate.allowed).toBe(true);

    await settingsCommand.run(allowedMock.ctx);
    const updatedGuild = await stats.getGuildById('g1');
    expect(updatedGuild?.locale).toBe('cs');

    const statusMock = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'status',
    });
    await settingsCommand.run(statusMock.ctx);
    expect(JSON.stringify(statusMock.getLastReply())).toContain('Bot Status');

    const ignoreChAdd = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'ignore-channel',
      args: { channel: { id: 'c1', name: 'general', type: 0 }, action: 'add' },
    });
    await settingsCommand.run(ignoreChAdd.ctx);

    const ignoreRoleAdd = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'ignore-role',
      args: { role: { id: 'r-mute', name: 'Muted' }, action: 'add' },
    });
    await settingsCommand.run(ignoreRoleAdd.ctx);

    const toggleTracking = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'tracking',
      args: { feature: 'reactions', enabled: false },
    });
    await settingsCommand.run(toggleTracking.ctx);

    const updatedSettings = await stats.getGuildSettings('g1');
    expect(updatedSettings.ignoredChannelIds).toContain('c1');
    expect(updatedSettings.ignoredRoleIds).toContain('r-mute');
    expect(updatedSettings.trackReactions).toBe(false);

    const statusAfter = createMockCommandContext({
      client,
      command: settingsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      subcommand: 'status',
    });
    await settingsCommand.run(statusAfter.ctx);
    const statusJson = JSON.stringify(statusAfter.getLastReply());
    expect(statusJson).toContain('<#c1>');
    expect(statusJson).toContain('<@&r-mute>');
  });

  it('runs /help cleanly', async () => {
    const client = makeClient();
    const helpMock = createMockCommandContext({
      client,
      command: helpCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      args: {},
    });

    const p = helpCommand.run(helpMock.ctx);
    await new Promise((r) => setTimeout(r, 20));
    helpMock.collector.stop('done');
    await p;

    expect(helpMock.replies.length).toBeGreaterThan(0);
  });

  it('renders /invites summary and enforces ManageGuild permission', async () => {
    const client = makeClient();
    await stats.recordInviteJoin({
      guildId: 'g1',
      userId: 'u2',
      inviteCode: 'candy-inv',
      inviterId: 'u1',
      channelId: 'c1',
      uses: 3,
      timestamp: Date.now(),
    });

    const runner = new InhibitorRunner();
    const denied = createMockCommandContext({
      client,
      command: invitesCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [],
    });
    expect((await runner.run(denied.ctx, invitesCommand, InhibitorScope.Command)).allowed).toBe(
      false,
    );

    const allowed = createMockCommandContext({
      client,
      command: invitesCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
      memberPermissions: [PermissionFlagsBits.ManageGuild],
      args: { range: '30d' },
    });
    await invitesCommand.run(allowed.ctx);
    const serialized = JSON.stringify(allowed.getLastReply());
    expect(serialized).toContain('candy-inv');
    expect(serialized).toContain('Server Invites');
  });

  it('denies commands via guildBlocklistInhibitor when server is blocklisted', async () => {
    void guildBlocklistInhibitor;
    const client = makeClient();
    const runner = new InhibitorRunner();

    const okCtx = createMockCommandContext({
      client,
      command: statsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
    });
    expect((await runner.run(okCtx.ctx, statsCommand, InhibitorScope.Command)).allowed).toBe(true);

    await stats.blockGuild({ guildId: 'g1', reason: 'Disabled', blockedBy: 'owner1' });

    const blockedCtx = createMockCommandContext({
      client,
      command: statsCommand,
      guild: { id: 'g1', name: 'Candy Guild' },
    });
    const res = await runner.run(blockedCtx.ctx, statsCommand, InhibitorScope.Command);
    expect(res.allowed).toBe(false);
    if (!res.allowed) {
      expect(res.reason).toContain('disabled by the bot administrator');
    }
  });
});
