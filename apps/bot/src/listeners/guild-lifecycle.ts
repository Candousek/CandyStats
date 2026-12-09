import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { toTrackableChannel, toTrackableGuild } from './_adapters.js';

export const guildMemberAddListener = new Listener({
  name: 'stats_guild_member_add',
  event: Events.GuildMemberAdd,
  run: async (member) => {
    if (member.user.bot) return;
    const { tracker } = getBotServices(member.client as unknown as CandyClient);
    await tracker.handleMemberJoin(toTrackableGuild(member.guild));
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
