/** @jsxImportSource @candousek/candyhandler */
import { ArgumentType, Command, CommandType, Paginator } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderLeaderboardPage } from '../ui/renderers.js';

const RANGE_CHOICES = [
  { name: '7 days', value: '7d' },
  { name: '30 days', value: '30d' },
  { name: '90 days', value: '90d' },
  { name: '1 year', value: '1y' },
  { name: 'All time', value: 'all' },
];

export const leaderboardCommand = new Command({
  name: 'leaderboard',
  description: 'Show most active users on this server',
  aliases: ['top', 'lb'],
  category: 'Statistics',
  type: [CommandType.Slash, CommandType.Message],
  guildOnly: true,
  cooldown: '5s',
  arguments: [
    {
      name: 'metric',
      description: 'Ranking metric',
      type: ArgumentType.String,
      required: false,
      choices: [
        { name: 'Messages', value: 'messages' },
        { name: 'Voice time', value: 'voice' },
      ],
      default: 'messages',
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

    const rawMetric = ctx.args.getString('metric');
    const metric = rawMetric === 'voice' ? 'voice' : 'messages';
    const range = parseTimeRange(ctx.args.getString('range'), '30d');
    const { stats } = getBotServices(ctx.client);

    const result = await stats.getGuildLeaderboard(guild.id, {
      sortBy: metric,
      range,
      limit: 100,
    });

    if (result.entries.length === 0) {
      await ctx.info(ctx.t('leaderboard.empty'));
      return;
    }

    const pager = Paginator.fromItems({
      items: result.entries,
      pageSize: 10,
      preset: 'simple-indicator',
      renderPage: (slice, state) =>
        renderLeaderboardPage(
          guild.name,
          metric,
          range,
          slice,
          state,
          result.totalCount,
          (k, p) => ctx.t(k, p),
        ),
    });

    await pager.send(ctx);
  },
});
