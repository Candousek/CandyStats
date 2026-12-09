import { Registry } from '@candousek/candyhandler';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applySqliteMigrations,
  createSqliteClient,
  type SqliteDatabaseClient,
} from '@candystats/db';
import { Logger } from '@candystats/shared';
import { createBotClient } from '../src/create-bot.js';
import '../src/commands/channels.js';
import '../src/commands/help.js';
import '../src/commands/invites.js';
import '../src/commands/leaderboard.js';
import '../src/commands/server.js';
import '../src/commands/settings.js';
import '../src/commands/stats.js';
import '../src/components/server-range.js';
import '../src/components/stats-range.js';
import '../src/inhibitors/guild-blocklist.js';
import '../src/listeners/error-logging.js';
import '../src/listeners/guild-lifecycle.js';
import '../src/listeners/message-create.js';
import '../src/listeners/reaction-add.js';
import '../src/listeners/ready.js';
import '../src/listeners/voice-state-update.js';
import '../src/tasks/admin-sync.js';
import '../src/tasks/daily-compaction.js';
import '../src/tasks/voice-flush.js';

describe('Bot Client & Module Registration', () => {
  let dbClient: SqliteDatabaseClient | null = null;

  afterEach(async () => {
    dbClient?.close();
    dbClient = null;
  });

  it('registers all commands, components, listeners, and tasks and resolves guild locales', async () => {
    dbClient = createSqliteClient(':memory:');
    applySqliteMigrations(dbClient);

    const client = createBotClient({
      dbClient,
      loadDirs: false,
      logger: new Logger('test-bot', { level: 'silent' }),
    });

    expect(Registry.getAllCommands().map((c) => c.name).sort()).toEqual([
      'channels',
      'help',
      'invites',
      'leaderboard',
      'server',
      'settings',
      'stats',
    ]);
    expect(Registry.getAllComponents().map((c) => c.name).sort()).toEqual([
      'server_range',
      'stats_range',
    ]);
    expect(Registry.getAllTasks().map((t) => t.name).sort()).toEqual([
      'admin_sync',
      'daily_compaction',
      'voice_flush',
    ]);
    expect(Registry.getAllListeners().length).toBeGreaterThanOrEqual(17);

    await client.services.stats.upsertGuild({
      id: 'g-cs',
      name: 'Czech Guild',
      locale: 'cs',
    });

    expect(
      await client.i18n.resolveLocale({ userId: 'u1', guildId: 'g-cs' }),
    ).toBe('cs');
    expect(
      await client.i18n.resolveLocale({ userId: 'u1', guildId: 'g-unknown' }),
    ).toBe('en');

    await client.destroy();
  });
});
