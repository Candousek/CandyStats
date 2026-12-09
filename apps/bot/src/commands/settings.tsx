/** @jsxImportSource @candousek/candyhandler */
import { PermissionFlagsBits } from 'discord.js';
import { ArgumentType, Command, CommandType } from '@candousek/candyhandler';
import { getCompactionPolicyFromEnv } from '@candystats/db';
import { formatMinutes, type Locale } from '@candystats/shared';
import { getBotServices } from '../types.js';
import { formatNumber } from '../ui/renderers.js';

export const settingsCommand = new Command({
  name: 'settings',
  description: 'Configure CandyStats settings for this server',
  category: 'Administration',
  type: [CommandType.Slash],
  guildOnly: true,
  memberPermissions: PermissionFlagsBits.ManageGuild,
  defaultMemberPermissions: PermissionFlagsBits.ManageGuild,
  arguments: [
    {
      name: 'language',
      description: 'Set bot response language for this server',
      type: ArgumentType.Subcommand,
      options: [
        {
          name: 'locale',
          description: 'Language code',
          type: ArgumentType.String,
          required: true,
          choices: [
            { name: 'English (en)', value: 'en' },
            { name: 'Čeština (cs)', value: 'cs' },
          ],
        },
      ],
    },
    {
      name: 'status',
      description: 'Show current bot configuration and tracking summary',
      type: ArgumentType.Subcommand,
    },
  ],
  run: async (ctx) => {
    const guild = ctx.guild;
    if (!guild) return;

    const sub = ctx.args.getSubcommand(true);
    const { stats } = getBotServices(ctx.client);

    if (sub === 'language') {
      const locale: Locale = ctx.args.getString('locale', true) === 'cs' ? 'cs' : 'en';
      await stats.upsertGuild({
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        memberCount: guild.memberCount,
        locale,
      });
      await stats.updateGuildLocale(guild.id, locale);
      await ctx.success(ctx.client.i18n.t(locale, 'settings.languageUpdated'), {
        ephemeral: true,
      });
      return;
    }

    const [guildRecord, overview] = await Promise.all([
      stats.getGuildById(guild.id),
      stats.getGuildOverview(guild.id, '30d'),
    ]);
    const policy = getCompactionPolicyFromEnv();
    const lines = [
      `**${ctx.t('settings.statusLanguage')}:** \`${guildRecord?.locale ?? 'en'}\``,
      `**${ctx.t('settings.statusMessages')}:** \`${formatNumber(overview.totalMessages)}\``,
      `**${ctx.t('settings.statusVoice')}:** \`${formatMinutes(overview.totalVoiceMinutes)}\``,
      `**${ctx.t('settings.statusRetention')}:** ${ctx.t('settings.statusRetentionValue', {
        hourly: policy.hourlyRetentionDays,
        daily: policy.dailyRetentionDays,
      })}`,
    ];

    await ctx.info(lines.join('\n'), {
      title: ctx.t('settings.statusTitle'),
      ephemeral: true,
    });
  },
});
