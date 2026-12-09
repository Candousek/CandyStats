/** @jsxImportSource @candousek/candyhandler */
import { Component, ComponentType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderServerOverviewView } from '../ui/renderers.js';

export const serverRangeComponent = new Component({
  name: 'server_range',
  customId: 'server:range::range',
  type: ComponentType.Button,
  guildOnly: true,
  run: async (ctx) => {
    const guild = ctx.guild;
    if (!guild) return;

    const range = parseTimeRange(ctx.params.range, '30d');
    const { stats } = getBotServices(ctx.client);

    const [overview, topText, topVoice, topEmojis] = await Promise.all([
      stats.getGuildOverview(guild.id, range),
      stats.getGuildChannelBreakdown(guild.id, { range, type: 'text', limit: 3 }),
      stats.getGuildChannelBreakdown(guild.id, { range, type: 'voice', limit: 3 }),
      stats.getGuildTopEmojis(guild.id, range, 5),
    ]);

    await ctx.update({
      components: renderServerOverviewView(
        guild.name,
        overview,
        topText,
        topVoice,
        (k, p) => ctx.t(k, p),
        range,
        topEmojis,
      ),
    });
  },
});
