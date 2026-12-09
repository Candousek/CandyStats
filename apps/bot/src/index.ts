import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { applySqliteMigrations, createSqliteClient } from '@candystats/db';
import { createLogger } from '@candystats/shared';
import { createBotClient } from './create-bot.js';

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(srcDir, '../../..');
dotenv.config({ path: path.join(repoRoot, '.env') });

const logger = createLogger('bot:main');

async function main() {
  const token = process.env.DISCORD_TOKEN?.trim();
  if (!token) {
    logger.error('DISCORD_TOKEN is not set in environment variables');
    process.exitCode = 1;
    return;
  }

  const dbClient = createSqliteClient();
  applySqliteMigrations(dbClient);

  const devGuildId = process.env.DEV_GUILD_ID?.trim();
  const ownerIds = [
    ...(process.env.BOT_OWNER_ID ? [process.env.BOT_OWNER_ID] : []),
    ...(process.env.BOT_OWNER_IDS ? process.env.BOT_OWNER_IDS.split(',') : []),
  ]
    .map((id) => id.trim())
    .filter(Boolean);

  const client = createBotClient({
    dbClient,
    devGuilds: devGuildId ? [devGuildId] : undefined,
    owners: ownerIds.length > 0 ? ownerIds : undefined,
    devWatch: process.env.NODE_ENV !== 'production',
  });

  await client.login(token);
}

main().catch((err) => {
  logger.error('Fatal error starting CandyStats bot', err);
  process.exitCode = 1;
});
