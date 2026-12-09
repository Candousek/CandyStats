import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import {
  fetchGuildInvitesSafely,
  toTrackableChannel,
  toTrackableGuild,
  toTrackableInvite,
  toTrackableRole,
  toTrackableUser,
} from './_adapters.js';

export const guildCreateListener = new Listener({
  name: 'stats_guild_create',
  event: Events.GuildCreate,
  run: async (guild) => {
    const { stats, tracker, inviteTracker, appLogger } = getBotServices(
      guild.client as unknown as CandyClient,
    );
    if (await stats.isGuildBlocked(guild.id)) {
      appLogger.warn('Joined blocklisted guild; leaving immediately', {
        guildId: guild.id,
        guildName: guild.name,
      });
      try {
        await guild.leave();
      } catch (err) {
        appLogger.error('Failed to leave blocklisted guild on GuildCreate', err, {
          guildId: guild.id,
        });
      }
      await stats.setGuildBotPresent(guild.id, false);
      tracker.invalidateGuildSettings(guild.id);
      return;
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

    const invites = await fetchGuildInvitesSafely(guild, appLogger);
    if (invites) {
      await inviteTracker.syncGuildInvites(trackableGuild, invites);
    }
  },
});

export const inviteCreateListener = new Listener({
  name: 'stats_invite_create',
  event: Events.InviteCreate,
  run: async (invite) => {
    if (!invite.guild) return;
    const fullGuild =
      'memberCount' in invite.guild
        ? invite.guild
        : invite.client.guilds.cache.get(invite.guild.id);
    const trackableGuild = fullGuild
      ? toTrackableGuild(fullGuild)
      : {
          id: invite.guild.id,
          name: invite.guild.name,
          icon: invite.guild.icon,
          memberCount: 0,
          afkChannelId: null,
        };
    const { inviteTracker } = getBotServices(invite.client as unknown as CandyClient);
    await inviteTracker.handleInviteCreate(
      trackableGuild,
      toTrackableInvite(invite.guild.id, invite),
    );
  },
});

export const inviteDeleteListener = new Listener({
  name: 'stats_invite_delete',
  event: Events.InviteDelete,
  run: async (invite) => {
    if (!invite.guild) return;
    const { inviteTracker } = getBotServices(invite.client as unknown as CandyClient);
    await inviteTracker.handleInviteDelete(invite.guild.id, invite.code);
  },
});

export const guildMemberAddListener = new Listener({
  name: 'stats_guild_member_add',
  event: Events.GuildMemberAdd,
  run: async (member) => {
    if (member.user.bot) return;
    const { tracker, inviteTracker, appLogger } = getBotServices(
      member.client as unknown as CandyClient,
    );
    const trackableGuild = toTrackableGuild(member.guild);
    await tracker.handleMemberJoin(trackableGuild);

    const invites = await fetchGuildInvitesSafely(member.guild, appLogger);
    await inviteTracker.handleMemberJoin(
      trackableGuild,
      toTrackableUser(member.user),
      invites,
    );
  },
});

export const guildMemberRemoveListener = new Listener({
  name: 'stats_guild_member_remove',
  event: Events.GuildMemberRemove,
  run: async (member) => {
    if (member.user?.bot) return;
    const { tracker } = getBotServices(member.client as unknown as CandyClient);
    await tracker.handleMemberLeave(toTrackableGuild(member.guild));
  },
});

export const channelUpdateListener = new Listener({
  name: 'stats_channel_update',
  event: Events.ChannelUpdate,
  run: async (_oldChannel, newChannel) => {
    if (!('guild' in newChannel) || !newChannel.guild) return;
    const { tracker } = getBotServices(newChannel.client as unknown as CandyClient);
    await tracker.handleChannelUpdate(toTrackableChannel(newChannel.guild.id, newChannel));
  },
});

export const channelDeleteListener = new Listener({
  name: 'stats_channel_delete',
  event: Events.ChannelDelete,
  run: async (channel) => {
    if (!('guild' in channel) || !channel.guild) return;
    const { tracker } = getBotServices(channel.client as unknown as CandyClient);
    await tracker.handleChannelDelete(channel.id);
  },
});

export const roleCreateListener = new Listener({
  name: 'stats_role_create',
  event: Events.GuildRoleCreate,
  run: async (role) => {
    if (role.id === role.guild.id) return;
    const { tracker } = getBotServices(role.client as unknown as CandyClient);
    await tracker.handleRoleUpdate(toTrackableRole(role.guild.id, role));
  },
});

export const roleUpdateListener = new Listener({
  name: 'stats_role_update',
  event: Events.GuildRoleUpdate,
  run: async (_oldRole, newRole) => {
    if (newRole.id === newRole.guild.id) return;
    const { tracker } = getBotServices(newRole.client as unknown as CandyClient);
    await tracker.handleRoleUpdate(toTrackableRole(newRole.guild.id, newRole));
  },
});

export const roleDeleteListener = new Listener({
  name: 'stats_role_delete',
  event: Events.GuildRoleDelete,
  run: async (role) => {
    if (role.id === role.guild.id) return;
    const { tracker } = getBotServices(role.client as unknown as CandyClient);
    await tracker.handleRoleDelete(role.id);
  },
});

export const guildDeleteListener = new Listener({
  name: 'stats_guild_delete',
  event: Events.GuildDelete,
  run: async (guild) => {
    const { stats, tracker, appLogger } = getBotServices(guild.client as unknown as CandyClient);
    await stats.setGuildBotPresent(guild.id, false);
    tracker.invalidateGuildSettings(guild.id);
    appLogger.info('Bot removed from guild', { guildId: guild.id, guildName: guild.name });
  },
});
