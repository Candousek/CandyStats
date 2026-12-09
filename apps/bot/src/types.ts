import type { CandyClient } from '@candousek/candyhandler';
import type { SqliteDatabaseClient, StatsRepository } from '@candystats/db';
import type { Logger } from '@candystats/shared';
import type { ActivityTracker } from './services/activity-tracker.js';
import type { InviteTracker } from './services/invite-tracker.js';

export interface BotServices {
  dbClient: SqliteDatabaseClient;
  stats: StatsRepository;
  tracker: ActivityTracker;
  inviteTracker: InviteTracker;
  appLogger: Logger;
}

declare module '@candousek/candyhandler' {
  interface CandyServiceRegistry {
    dbClient: SqliteDatabaseClient;
    stats: StatsRepository;
    tracker: ActivityTracker;
    inviteTracker: InviteTracker;
    appLogger: Logger;
  }
}

export function getBotServices(client: CandyClient): BotServices {
  return client.services as BotServices;
}
