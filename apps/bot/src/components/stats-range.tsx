/** @jsxImportSource @candousek/candyhandler */
import { Component, ComponentType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderUserStatsView } from '../ui/renderers.js';

export const statsRangeComponent = new Component({
  name: 'stats_range',
  customId: 'stats:range::userId::range',
  type: ComponentType.Button,
  guildOnly: true,
  run: async (ctx) => {
    const guildId = ctx.guildId;
    if (!guildId) return;

    const userId = ctx.params.userId;
    const range = parseTimeRange(ctx.params.range, '30d');
    if (!userId) return;

    const { stats } = getBotServices(ctx.client);
    const [userStats, topEmojis] = await Promise.all([
      stats.getUserGuildStats(guildId, userId, range),
      stats.getUserTopEmojis(guildId, userId, range, 5),
    ]);
    if (!userStats) {
      await ctx.info(ctx.t('stats.notFound', { user: userId }), { ephemeral: true });
      return;
    }

    await ctx.update({
      components: renderUserStatsView(userStats, (k, p) => ctx.t(k, p), range, topEmojis),
    });
  },
});
