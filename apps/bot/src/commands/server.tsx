/** @jsxImportSource @candousek/candyhandler */
import { ArgumentType, Command, CommandType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderServerOverviewView } from '../ui/renderers.js';

const RANGE_CHOICES = [
  { name: '7 days', value: '7d' },
  { name: '30 days', value: '30d' },
  { name: '90 days', value: '90d' },
  { name: '1 year', value: '1y' },
  { name: 'All time', value: 'all' },
];

export const serverCommand = new Command({
  name: 'server',
  description: 'Show server activity overview',
  aliases: ['guild', 'overview'],
  category: 'Statistics',
  type: [CommandType.Slash, CommandType.Message],
  guildOnly: true,
  cooldown: '5s',
  arguments: [
    {
      name: 'range',
      description: 'Time horizon',
      type: ArgumentType.String,
      required: false,
      choices: RANGE_CHOICES,
      default: '30d',
    },
  ],
  run: async (ctx) => {
    const guild = ctx.guild;
    if (!guild) return;

    const range = parseTimeRange(ctx.args.getString('range'), '30d');
    const { stats } = getBotServices(ctx.client);

    const [overview, topText, topVoice, topEmojis] = await Promise.all([
      stats.getGuildOverview(guild.id, range),
      stats.getGuildChannelBreakdown(guild.id, { range, type: 'text', limit: 3 }),
      stats.getGuildChannelBreakdown(guild.id, { range, type: 'voice', limit: 3 }),
      stats.getGuildTopEmojis(guild.id, range, 5),
    ]);

    await ctx.reply({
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
