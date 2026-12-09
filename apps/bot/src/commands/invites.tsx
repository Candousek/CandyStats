/** @jsxImportSource @candousek/candyhandler */
import { PermissionFlagsBits } from 'discord.js';
import { ArgumentType, Command, CommandType } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { parseTimeRange, renderInvitesView } from '../ui/renderers.js';

const RANGE_CHOICES = [
  { name: '7 days', value: '7d' },
  { name: '30 days', value: '30d' },
  { name: '90 days', value: '90d' },
  { name: '1 year', value: '1y' },
  { name: 'All time', value: 'all' },
];

export const invitesCommand = new Command({
  name: 'invites',
  description: 'Show server invite usage and top inviters',
  aliases: ['inv'],
  category: 'Statistics',
  type: [CommandType.Slash, CommandType.Message],
  guildOnly: true,
  memberPermissions: PermissionFlagsBits.ManageGuild,
  defaultMemberPermissions: PermissionFlagsBits.ManageGuild,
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
    const summary = await stats.getGuildInviteSummary(guild.id, range);

    await ctx.reply({
      components: renderInvitesView(guild.name, summary, (k, p) => ctx.t(k, p)),
    });
  },
});
