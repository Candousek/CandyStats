import type {
  Guild,
  GuildBasedChannel,
  TextBasedChannel,
  User,
  VoiceBasedChannel,
} from 'discord.js';
import type {
  TrackableChannelInfo,
  TrackableGuildInfo,
  TrackableUserInfo,
} from '../services/activity-tracker.js';

export function toTrackableGuild(guild: Guild): TrackableGuildInfo {
  return {
    id: guild.id,
    name: guild.name,
    icon: guild.icon,
    memberCount: guild.memberCount,
    afkChannelId: guild.afkChannelId,
  };
}

export function toTrackableUser(user: User): TrackableUserInfo {
  return {
    id: user.id,
    username: user.username,
    globalName: user.globalName,
    avatar: user.avatar,
    bot: user.bot,
  };
}

export function toTrackableChannel(
  guildId: string,
  channel: GuildBasedChannel | TextBasedChannel | VoiceBasedChannel,
): TrackableChannelInfo {
  const name = 'name' in channel && typeof channel.name === 'string' ? channel.name : 'channel';
  const parentId = 'parentId' in channel ? (channel.parentId ?? null) : null;
  return {
    id: channel.id,
    guildId,
    name,
    type: channel.type,
    parentId,
  };
}
