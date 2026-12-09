import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import {
  extractMemberRoleIds,
  fetchGuildInvitesSafely,
  toTrackableChannel,
  toTrackableGuild,
  toTrackableRole,
  toTrackableUser,
} from './_adapters.js';

export const readyListener = new Listener({
  name: 'stats_client_ready',
  event: Events.ClientReady,
  once: true,
  run: async (discordClient) => {
    const client = discordClient as unknown as CandyClient;
    const { stats, tracker, inviteTracker, appLogger } = getBotServices(client);

    appLogger.info('Discord client ready', {
      tag: discordClient.user.tag,
      guilds: discordClient.guilds.cache.size,
    });

    const [blockedIds, pendingLeaveIds] = await Promise.all([
      stats.getBlockedGuildIds(),
      stats.getPendingLeaveGuildIds(),
    ]);
    const shouldLeaveIds = new Set([...blockedIds, ...pendingLeaveIds]);

    for (const guild of discordClient.guilds.cache.values()) {
      if (shouldLeaveIds.has(guild.id)) {
        appLogger.warn('Leaving blocked or disconnect-queued guild on startup', {
          guildId: guild.id,
          guildName: guild.name,
        });
        try {
          await guild.leave();
        } catch (err) {
          appLogger.error('Failed to leave blocked guild on startup', err, { guildId: guild.id });
        }
        await stats.setGuildBotPresent(guild.id, false);
        tracker.invalidateGuildSettings(guild.id);
        continue;
      }

      const trackableGuild = toTrackableGuild(guild);
      await tracker.syncGuildMetadata(trackableGuild, Date.now(), true);
      await stats.setGuildBotPresent(guild.id, true);

      for (const channel of guild.channels.cache.values()) {
        await tracker.handleChannelUpdate(toTrackableChannel(guild.id, channel));
      }
      for (const role of guild.roles.cache.values()) {
        if (role.id === guild.id) continue;
        await tracker.handleRoleUpdate(toTrackableRole(guild.id, role));
      }

      const activeMembers = [];
      for (const vs of guild.voiceStates.cache.values()) {
        if (!vs.channel || !vs.member) continue;
        activeMembers.push({
          user: toTrackableUser(vs.member.user),
          channel: toTrackableChannel(guild.id, vs.channel),
          roleIds: extractMemberRoleIds(vs.member),
          mute: Boolean(vs.mute),
          deaf: Boolean(vs.deaf),
        });
      }

      await tracker.reconcileGuildVoiceSessions({
        guild: trackableGuild,
        activeMembers,
      });

      const invites = await fetchGuildInvitesSafely(guild, appLogger);
      if (invites) {
        await inviteTracker.syncGuildInvites(trackableGuild, invites);
      }
    }

    const dbGuilds = await stats.listAdminGuilds();
    for (const dbGuild of dbGuilds) {
      if (dbGuild.botPresent && !discordClient.guilds.cache.has(dbGuild.id)) {
        await stats.setGuildBotPresent(dbGuild.id, false);
      }
    }
  },
});
