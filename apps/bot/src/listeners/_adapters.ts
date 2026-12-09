import {
  PermissionFlagsBits,
  type Guild,
  type GuildBasedChannel,
  type GuildMember,
  type Invite,
  type Role,
  type TextBasedChannel,
  type User,
  type VoiceBasedChannel,
} from 'discord.js';
import type { EmojiInput, Logger } from '@candystats/shared';
import type {
  TrackableChannelInfo,
  TrackableGuildInfo,
  TrackableRoleInfo,
  TrackableUserInfo,
} from '../services/activity-tracker.js';
import type { TrackableInvite } from '../services/invite-tracker.js';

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

export function toTrackableRole(guildId: string, role: Role): TrackableRoleInfo {
  return {
    id: role.id,
    guildId,
    name: role.name,
    color: role.color,
    position: role.position,
    managed: role.managed,
  };
}

export function extractMemberRoleIds(member: GuildMember | null | undefined): string[] {
  if (!member) return [];
  const ids: string[] = [];
  for (const role of member.roles.cache.values()) {
    if (role.id !== member.guild.id) {
      ids.push(role.id);
    }
  }
  return ids;
}

export function toTrackableEmoji(emoji: {
  id: string | null;
  name: string | null;
  animated?: boolean | null;
}): EmojiInput | undefined {
  const name = emoji.name?.trim() || (emoji.id ? 'emoji' : '');
  if (!name) return undefined;
  const emojiKey = emoji.id ?? name;
  return {
    emojiKey,
    emojiName: name,
    emojiId: emoji.id ?? null,
    animated: Boolean(emoji.animated),
  };
}

export function toTrackableInvite(guildId: string, invite: Invite): TrackableInvite {
  const channel =
    invite.channel && 'type' in invite.channel
      ? toTrackableChannel(guildId, invite.channel as GuildBasedChannel)
      : null;

  return {
    code: invite.code,
    guildId,
    inviter: invite.inviter ? toTrackableUser(invite.inviter) : null,
    channel,
    uses: invite.uses ?? 0,
    maxUses: invite.maxUses ?? 0,
    temporary: Boolean(invite.temporary),
    createdTimestamp: invite.createdTimestamp,
    expiresTimestamp: invite.expiresTimestamp,
  };
}

export async function fetchGuildInvitesSafely(
  guild: Guild,
  logger: Logger,
): Promise<TrackableInvite[] | null> {
  const me = guild.members.me;
  if (me && !me.permissions.has(PermissionFlagsBits.ManageGuild)) {
    return null;
  }
  try {
    const collection = await guild.invites.fetch();
    return [...collection.values()].map((inv) => toTrackableInvite(guild.id, inv));
  } catch (err) {
    logger.warn('Unable to fetch guild invites (check ManageGuild permission)', {
      guildId: guild.id,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
