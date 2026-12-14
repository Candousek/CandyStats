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
      name: 'ignore-channel',
      description: 'Add or remove a channel (or category) from tracking exclusions',
      type: ArgumentType.Subcommand,
      options: [
        {
          name: 'channel',
          description: 'Target channel or category',
          type: ArgumentType.Channel,
          required: true,
        },
        {
          name: 'action',
          description: 'Whether to ignore or track this channel again',
          type: ArgumentType.String,
          required: true,
          choices: [
            { name: 'Ignore (add)', value: 'add' },
            { name: 'Track again (remove)', value: 'remove' },
          ],
        },
      ],
    },
    {
      name: 'ignore-role',
      description: 'Add or remove a role from tracking exclusions',
      type: ArgumentType.Subcommand,
      options: [
        {
          name: 'role',
          description: 'Target role',
          type: ArgumentType.Role,
          required: true,
        },
        {
          name: 'action',
          description: 'Whether to ignore or track members with this role again',
          type: ArgumentType.String,
          required: true,
          choices: [
            { name: 'Ignore (add)', value: 'add' },
            { name: 'Track again (remove)', value: 'remove' },
          ],
        },
      ],
    },
    {
      name: 'tracking',
      description: 'Enable or disable specific tracking features',
      type: ArgumentType.Subcommand,
      options: [
        {
          name: 'feature',
          description: 'Tracking feature to toggle',
          type: ArgumentType.String,
          required: true,
          choices: [
            { name: 'Messages', value: 'messages' },
            { name: 'Voice', value: 'voice' },
            { name: 'Reactions', value: 'reactions' },
            { name: 'Invites', value: 'invites' },
            { name: 'Ignore AFK voice channel', value: 'afk-voice' },
          ],
        },
        {
          name: 'enabled',
          description: 'True to enable, false to disable',
          type: ArgumentType.Boolean,
          required: true,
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
    const { stats, tracker } = getBotServices(ctx.client);

    const ensureGuildSynced = async () => {
      await stats.upsertGuild({
        id: guild.id,
        name: guild.name,
        icon: guild.icon,
        memberCount: guild.memberCount,
      });
    };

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
      tracker.invalidateGuildSettings(guild.id);
      await ctx.success(ctx.client.i18n.t(locale, 'settings.languageUpdated'), {
        ephemeral: true,
      });
      return;
    }

    if (sub === 'ignore-channel') {
      const channel = ctx.args.getChannel('channel', true);
      const action = ctx.args.getString('action', true);
      await ensureGuildSynced();
      const channelMention = `<#${channel.id}>`;

      if (action === 'add') {
        const added = await stats.addIgnoredChannel(guild.id, channel.id);
        tracker.invalidateGuildSettings(guild.id);
        await ctx.success(
          ctx.t(added ? 'settings.ignoreChannelAdded' : 'settings.ignoreChannelAlready', {
            channel: channelMention,
          }),
          { ephemeral: true },
        );
      } else {
        const removed = await stats.removeIgnoredChannel(guild.id, channel.id);
        tracker.invalidateGuildSettings(guild.id);
        await ctx.success(
          ctx.t(removed ? 'settings.ignoreChannelRemoved' : 'settings.ignoreChannelNotFound', {
            channel: channelMention,
          }),
          { ephemeral: true },
        );
      }
      return;
    }

    if (sub === 'ignore-role') {
      const role = ctx.args.getRole('role', true);
      if (role.id === guild.id) {
        await ctx.error(ctx.t('settings.ignoreRoleEveryone'), { ephemeral: true });
        return;
      }
      const action = ctx.args.getString('action', true);
      await ensureGuildSynced();
      const roleMention = `<@&${role.id}>`;

      if (action === 'add') {
        const added = await stats.addIgnoredRole(guild.id, role.id);
        tracker.invalidateGuildSettings(guild.id);
        await ctx.success(
          ctx.t(added ? 'settings.ignoreRoleAdded' : 'settings.ignoreRoleAlready', {
            role: roleMention,
          }),
          { ephemeral: true },
        );
      } else {
        const removed = await stats.removeIgnoredRole(guild.id, role.id);
        tracker.invalidateGuildSettings(guild.id);
        await ctx.success(
          ctx.t(removed ? 'settings.ignoreRoleRemoved' : 'settings.ignoreRoleNotFound', {
            role: roleMention,
          }),
          { ephemeral: true },
        );
      }
      return;
    }

    if (sub === 'tracking') {
      const feature = ctx.args.getString('feature', true);
      const enabled = ctx.args.getBoolean('enabled', true);
      await ensureGuildSynced();

      const patch =
        feature === 'messages'
          ? { trackMessages: enabled }
          : feature === 'voice'
            ? { trackVoice: enabled }
            : feature === 'reactions'
              ? { trackReactions: enabled }
              : feature === 'invites'
                ? { trackInvites: enabled }
                : { ignoreAfkVoice: enabled };

      await stats.updateGuildSettings(guild.id, patch);
      tracker.invalidateGuildSettings(guild.id);

      const featureKey =
        feature === 'afk-voice' ? 'settings.featureLabels.afkVoice' : `settings.featureLabels.${feature}`;
      await ctx.success(
        ctx.t('settings.trackingUpdated', {
          feature: ctx.t(featureKey),
          state: ctx.t(enabled ? 'settings.enabled' : 'settings.disabled'),
        }),
        { ephemeral: true },
      );
      return;
    }

    const [settings, overview] = await Promise.all([
      stats.getGuildSettings(guild.id),
      stats.getGuildOverview(guild.id, '30d'),
    ]);
    const policy = getCompactionPolicyFromEnv();
    const flag = (val: boolean) => ctx.t(val ? 'settings.enabled' : 'settings.disabled');
    const trackingSummary = [
      `${ctx.t('settings.featureLabels.messages')}: \`${flag(settings.trackMessages)}\``,
      `${ctx.t('settings.featureLabels.voice')}: \`${flag(settings.trackVoice)}\``,
      `${ctx.t('settings.featureLabels.reactions')}: \`${flag(settings.trackReactions)}\``,
      `${ctx.t('settings.featureLabels.invites')}: \`${flag(settings.trackInvites)}\``,
      `${ctx.t('settings.featureLabels.afkVoice')}: \`${flag(settings.ignoreAfkVoice)}\``,
    ].join(' · ');

    const ignoredChText =
      settings.ignoredChannelIds.length > 0
        ? settings.ignoredChannelIds.map((id) => `<#${id}>`).join(', ')
        : ctx.t('common.none');
    const ignoredRoleText =
      settings.ignoredRoleIds.length > 0
        ? settings.ignoredRoleIds.map((id) => `<@&${id}>`).join(', ')
        : ctx.t('common.none');
    const adminRoleText =
      settings.adminRoleIds.length > 0
        ? settings.adminRoleIds.map((id) => `<@&${id}>`).join(', ')
        : ctx.t('common.none');

    const lines = [
      `**${ctx.t('settings.statusLanguage')}:** \`${settings.locale}\``,
      `**${ctx.t('settings.statusTracking')}:** ${trackingSummary}`,
      `**${ctx.t('settings.statusIgnoredChannels')}:** ${ignoredChText}`,
      `**${ctx.t('settings.statusIgnoredRoles')}:** ${ignoredRoleText}`,
      `**${ctx.t('settings.statusAdminRoles')}:** ${adminRoleText}`,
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
