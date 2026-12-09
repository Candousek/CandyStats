import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GatewayIntentBits, Partials } from 'discord.js';
import { CandyClient, FileCooldownStore } from '@candousek/candyhandler';
import { StatsRepository, type SqliteDatabaseClient } from '@candystats/db';
import { createLogger, type Logger } from '@candystats/shared';
import { csLocale, enLocale } from './locales/index.js';
import { ActivityTracker } from './services/activity-tracker.js';
import { InviteTracker } from './services/invite-tracker.js';
import { createCandyLogger } from './services/logger-adapter.js';
import type { BotServices } from './types.js';

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(srcDir, '../../..');

export interface CreateBotClientOptions {
  dbClient: SqliteDatabaseClient;
  prefix?: string;
  devGuilds?: string[];
  owners?: string[];
  loadDirs?: boolean;
  devWatch?: boolean;
  logger?: Logger;
}

export function createBotClient(options: CreateBotClientOptions): CandyClient<BotServices> {
  const appLogger = options.logger ?? createLogger('bot');
  const stats = new StatsRepository(options.dbClient);
  const tracker = new ActivityTracker(stats, appLogger.child('tracker'));
  const inviteTracker = new InviteTracker(stats, appLogger.child('invites'));

  const services: BotServices = {
    dbClient: options.dbClient,
    stats,
    tracker,
    inviteTracker,
    appLogger,
  };

  const loadDirs = options.loadDirs ?? true;

  return new CandyClient<BotServices>({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildVoiceStates,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessageReactions,
      GatewayIntentBits.GuildInvites,
    ],
    partials: [Partials.Message, Partials.Reaction, Partials.User],
    prefix: options.prefix ?? process.env.BOT_PREFIX ?? '!',
    mentionPrefix: true,
    devGuilds: options.devGuilds,
    owners: options.owners,
    deployCommands: true,
    deploySkipUnchanged: true,
    devWatch: options.devWatch ?? false,
    cooldownStore: new FileCooldownStore(path.join(repoRoot, 'data', 'cooldowns.json')),
    gracefulShutdown: {
      onShutdown: async () => {
        appLogger.info('Shutting down bot; flushing active voice sessions');
        try {
          await tracker.flushAllActiveVoiceSessions();
        } catch (err) {
          appLogger.error('Failed to flush voice sessions on shutdown', err);
        }
        options.dbClient.close();
      },
    },
    logger: createCandyLogger(appLogger),
    i18n: {
      defaultLocale: 'en',
      fallbackLocale: 'en',
      locales: {
        en: enLocale,
        cs: csLocale,
      },
      resolveLocale: async ({ guildId }) => {
        if (!guildId) return 'en';
        const guild = await stats.getGuildById(guildId);
        return guild?.locale ?? null;
      },
    },
    services,
    dirs: loadDirs
      ? {
          commands: path.join(srcDir, 'commands'),
          components: path.join(srcDir, 'components'),
          listeners: path.join(srcDir, 'listeners'),
          inhibitors: path.join(srcDir, 'inhibitors'),
          tasks: path.join(srcDir, 'tasks'),
        }
      : undefined,
  });
}
