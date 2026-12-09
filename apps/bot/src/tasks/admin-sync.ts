import { Task } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';

export const adminSyncTask = new Task({
  name: 'admin_sync',
  interval: '30s',
  run: async (client) => {
    const { stats, tracker, appLogger } = getBotServices(client);

    const [blockedIds, pendingLeaveIds] = await Promise.all([
      stats.getBlockedGuildIds(),
      stats.getPendingLeaveGuildIds(),
    ]);
    const targetIds = new Set([...blockedIds, ...pendingLeaveIds]);

    for (const guildId of targetIds) {
      const guild = client.guilds.cache.get(guildId);
      if (guild) {
        appLogger.warn('Leaving guild requested by bot administrator', {
          guildId,
          guildName: guild.name,
        });
        try {
          await guild.leave();
        } catch (err) {
          appLogger.error('Failed to leave guild during admin_sync', err, { guildId });
          continue;
        }
        await stats.setGuildBotPresent(guildId, false);
        tracker.invalidateGuildSettings(guildId);
      } else if (pendingLeaveIds.includes(guildId)) {
        await stats.setGuildBotPresent(guildId, false);
      }
    }
  },
});
