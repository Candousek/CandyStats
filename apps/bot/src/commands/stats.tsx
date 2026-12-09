/** @jsxImportSource @candousek/candyhandler */
import { ArgumentType, Command, CommandType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderUserStatsView } from '../ui/renderers.js';

const RANGE_CHOICES = [
  { name: '7 days', value: '7d' },
  { name: '30 days', value: '30d' },
  { name: '90 days', value: '90d' },
  { name: '1 year', value: '1y' },
  { name: 'All time', value: 'all' },
];

export const statsCommand = new Command({
  name: 'stats',
  description: 'Show message and voice statistics for a user',
  aliases: ['me', 'profile'],
  category: 'Statistics',
  type: [CommandType.Slash, CommandType.Message],
  guildOnly: true,
  cooldown: '3s',
  arguments: [
    {
      name: 'user',
      description: 'Target user (defaults to yourself)',
      type: ArgumentType.User,
      required: false,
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
    const guildId = ctx.guildId;
    if (!guildId) return;

    const target = ctx.args.getUser('user') ?? ctx.user;
    const range = parseTimeRange(ctx.args.getString('range'), '30d');
    const { stats } = getBotServices(ctx.client);

    await stats.upsertUser({
      id: target.id,
      username: target.username,
      globalName: target.globalName ?? null,
      avatar: target.avatar ?? null,
      isBot: target.bot,
    });

    const [userStats, topEmojis] = await Promise.all([
      stats.getUserGuildStats(guildId, target.id, range),
      stats.getUserTopEmojis(guildId, target.id, range, 5),
    ]);
    if (!userStats) {
      await ctx.info(ctx.t('stats.notFound', { user: target.username }));
      return;
    }

    await ctx.reply({
      components: renderUserStatsView(userStats, (k, p) => ctx.t(k, p), range, topEmojis),
    });
  },
});
