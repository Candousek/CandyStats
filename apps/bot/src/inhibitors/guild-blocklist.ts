import { Inhibitor, InhibitorScope } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';

export const guildBlocklistInhibitor = new Inhibitor({
  name: 'guild_blocklist',
  priority: 100,
  scope: InhibitorScope.All,
  run: async (ctx) => {
    if (!ctx.guildId) return true;
    const { stats } = getBotServices(ctx.client);
    if (await stats.isGuildBlocked(ctx.guildId)) {
      return Inhibitor.deny('This server is disabled by the bot administrator.');
    }
    return true;
  },
});
