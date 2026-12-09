/** @jsxImportSource @candousek/candyhandler */
import { ArgumentType, Command, CommandType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderChannelsView } from '../ui/renderers.js';

const RANGE_CHOICES = [
  { name: '7 days', value: '7d' },
  { name: '30 days', value: '30d' },
  { name: '90 days', value: '90d' },
  { name: '1 year', value: '1y' },
  { name: 'All time', value: 'all' },
];

export const channelsCommand = new Command({
  name: 'channels',
  description: 'Show per-channel activity breakdown',
  aliases: ['ch'],
  category: 'Statistics',
  type: [CommandType.Slash, CommandType.Message],
  guildOnly: true,
  cooldown: '5s',
  arguments: [
    {
      name: 'type',
      description: 'Channel type filter',
      type: ArgumentType.String,
      required: false,
      choices: [
        { name: 'All channels', value: 'all' },
        { name: 'Text channels', value: 'text' },
        { name: 'Voice channels', value: 'voice' },
      ],
      default: 'all',
    },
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

    const rawType = ctx.args.getString('type');
    const type: 'all' | 'text' | 'voice' =
      rawType === 'text' || rawType === 'voice' ? rawType : 'all';
    const range = parseTimeRange(ctx.args.getString('range'), '30d');
    const { stats } = getBotServices(ctx.client);

    const entries = await stats.getGuildChannelBreakdown(guild.id, {
      range,
      type,
      limit: 15,
    });

    await ctx.reply({
      components: renderChannelsView(guild.name, type, range, entries, (k, p) => ctx.t(k, p)),
    });
  },
});
