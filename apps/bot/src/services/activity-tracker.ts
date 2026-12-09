import type { StatsRepository } from '@candystats/db';
import type { EmojiInput, GuildSettings, Logger } from '@candystats/shared';

export interface TrackableGuildInfo {
  id: string;
  name: string;
  icon: string | null;
  memberCount: number;
  afkChannelId: string | null;
}

export interface TrackableUserInfo {
  id: string;
  username: string;
  globalName: string | null;
  avatar: string | null;
  bot: boolean;
}

export interface TrackableChannelInfo {
  id: string;
  guildId: string;
  name: string;
  type: number;
  parentId: string | null;
}

export interface TrackableRoleInfo {
  id: string;
  guildId: string;
  name: string;
  color: number;
  position: number;
  managed: boolean;
}

export interface TrackableMessage {
  guild: TrackableGuildInfo | null;
  author: TrackableUserInfo;
  channel: TrackableChannelInfo;
  roleIds?: string[];
  content: string;
  attachmentCount: number;
  createdTimestamp: number;
}

export interface TrackableReaction {
  guild: TrackableGuildInfo | null;
  user: TrackableUserInfo;
  channel: TrackableChannelInfo;
  roleIds?: string[];
  emoji?: EmojiInput;
}

export interface TrackableVoiceState {
  guild: TrackableGuildInfo;
  user: TrackableUserInfo;
  channel: TrackableChannelInfo | null;
  roleIds?: string[];
  mute: boolean;
  deaf: boolean;
}

export interface TrackableGuildVoiceSnapshot {
  guild: TrackableGuildInfo;
  activeMembers: Array<{
    user: TrackableUserInfo;
    channel: TrackableChannelInfo;
    roleIds?: string[];
    mute: boolean;
    deaf: boolean;
  }>;
}

export function countWords(content: string): number {
  const trimmed = content.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

const METADATA_TTL_MS = 10 * 60_000;
const DEFAULT_SETTINGS_TTL_MS = 5_000;

interface CachedGuildSettings {
  settings: GuildSettings;
  blocked: boolean;
  fetchedAt: number;
}

export class ActivityTracker {
  private readonly syncedGuilds = new Map<string, number>();
  private readonly syncedUsers = new Map<string, number>();
  private readonly syncedChannels = new Map<string, number>();
  private readonly settingsCache = new Map<string, CachedGuildSettings>();
  private readonly settingsCacheTtlMs: number;

  constructor(
    private readonly repo: StatsRepository,
    private readonly logger: Logger,
    options?: { settingsCacheTtlMs?: number },
  ) {
    this.settingsCacheTtlMs = options?.settingsCacheTtlMs ?? DEFAULT_SETTINGS_TTL_MS;
  }

  invalidateGuildSettings(guildId?: string): void {
    if (guildId) {
      this.settingsCache.delete(guildId);
    } else {
      this.settingsCache.clear();
    }
  }

  private async getGuildPolicy(
    guildId: string,
    now: number,
  ): Promise<{ settings: GuildSettings; blocked: boolean }> {
    if (this.settingsCacheTtlMs > 0) {
      const cached = this.settingsCache.get(guildId);
      if (cached && now - cached.fetchedAt < this.settingsCacheTtlMs) {
        return { settings: cached.settings, blocked: cached.blocked };
      }
    }
    const [settings, blocked] = await Promise.all([
      this.repo.getGuildSettings(guildId),
      this.repo.isGuildBlocked(guildId),
    ]);
    if (this.settingsCacheTtlMs > 0) {
      this.settingsCache.set(guildId, { settings, blocked, fetchedAt: now });
    }
    return { settings, blocked };
  }

  private async getSettings(guildId: string, now: number): Promise<GuildSettings> {
    return (await this.getGuildPolicy(guildId, now)).settings;
  }

  async isGuildBlocked(guildId: string, now: number = Date.now()): Promise<boolean> {
    return (await this.getGuildPolicy(guildId, now)).blocked;
  }

  private isChannelIgnored(settings: GuildSettings, channel: TrackableChannelInfo): boolean {
    if (settings.ignoredChannelIds.includes(channel.id)) return true;
    if (channel.parentId && settings.ignoredChannelIds.includes(channel.parentId)) return true;
    return false;
  }

  private hasIgnoredRole(settings: GuildSettings, roleIds?: string[]): boolean {
    if (!roleIds || roleIds.length === 0 || settings.ignoredRoleIds.length === 0) return false;
    return roleIds.some((id) => settings.ignoredRoleIds.includes(id));
  }

  async syncGuildMetadata(guild: TrackableGuildInfo, now: number = Date.now(), force = false): Promise<void> {
    const last = this.syncedGuilds.get(guild.id) ?? 0;
    if (!force && now - last < METADATA_TTL_MS) return;

    await this.repo.upsertGuild({
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      memberCount: guild.memberCount,
      updatedAt: now,
    });
    this.syncedGuilds.set(guild.id, now);
  }

  async syncUserMetadata(user: TrackableUserInfo, now: number = Date.now(), force = false): Promise<void> {
    const last = this.syncedUsers.get(user.id) ?? 0;
    if (!force && now - last < METADATA_TTL_MS) return;

    await this.repo.upsertUser({
      id: user.id,
      username: user.username,
      globalName: user.globalName,
      avatar: user.avatar,
      isBot: user.bot,
      updatedAt: now,
    });
    this.syncedUsers.set(user.id, now);
  }

  async syncChannelMetadata(channel: TrackableChannelInfo, now: number = Date.now(), force = false): Promise<void> {
    const last = this.syncedChannels.get(channel.id) ?? 0;
    if (!force && now - last < METADATA_TTL_MS) return;

    await this.repo.upsertChannel({
      id: channel.id,
      guildId: channel.guildId,
      name: channel.name,
      type: channel.type,
      parentId: channel.parentId,
      deleted: false,
      updatedAt: now,
    });
    this.syncedChannels.set(channel.id, now);
  }

  async handleMessage(message: TrackableMessage, now?: number): Promise<void> {
    if (message.author.bot || !message.guild) return;

    const timestamp = now ?? message.createdTimestamp;
    const { settings, blocked } = await this.getGuildPolicy(message.guild.id, timestamp);
    if (blocked) return;

    await this.syncGuildMetadata(message.guild, timestamp);
    await this.syncUserMetadata(message.author, timestamp);
    await this.syncChannelMetadata(message.channel, timestamp);

    if (
      !settings.trackMessages ||
      this.isChannelIgnored(settings, message.channel) ||
      this.hasIgnoredRole(settings, message.roleIds)
    ) {
      return;
    }

    await this.repo.recordMessage({
      guildId: message.guild.id,
      userId: message.author.id,
      channelId: message.channel.id,
      wordCount: countWords(message.content),
      attachmentCount: message.attachmentCount,
      timestamp,
    });
  }

  async handleReactionAdd(reaction: TrackableReaction, now: number = Date.now()): Promise<void> {
    if (reaction.user.bot || !reaction.guild) return;

    const { settings, blocked } = await this.getGuildPolicy(reaction.guild.id, now);
    if (blocked) return;

    await this.syncGuildMetadata(reaction.guild, now);
    await this.syncUserMetadata(reaction.user, now);
    await this.syncChannelMetadata(reaction.channel, now);

    if (
      !settings.trackReactions ||
      this.isChannelIgnored(settings, reaction.channel) ||
      this.hasIgnoredRole(settings, reaction.roleIds)
    ) {
      return;
    }

    await this.repo.recordReaction({
      guildId: reaction.guild.id,
      userId: reaction.user.id,
      channelId: reaction.channel.id,
      emoji: reaction.emoji,
      timestamp: now,
    });
  }

  private resolveTrackedChannel(
    guild: TrackableGuildInfo,
    channel: TrackableChannelInfo | null,
    settings: GuildSettings,
  ): TrackableChannelInfo | null {
    if (!channel) return null;
    if (settings.ignoreAfkVoice && guild.afkChannelId && channel.id === guild.afkChannelId) {
      return null;
    }
    if (this.isChannelIgnored(settings, channel)) {
      return null;
    }
    return channel;
  }

  async handleVoiceStateUpdate(
    oldState: TrackableVoiceState,
    newState: TrackableVoiceState,
    now: number = Date.now(),
  ): Promise<void> {
    if (newState.user.bot) return;

    const guild = newState.guild;
    const { settings, blocked } = await this.getGuildPolicy(guild.id, now);
    if (!blocked) {
      await this.syncGuildMetadata(guild, now);
      await this.syncUserMetadata(newState.user, now);
    }

    const oldChannel = this.resolveTrackedChannel(guild, oldState.channel, settings);
    const roleBlocked = blocked || this.hasIgnoredRole(settings, newState.roleIds);
    const newChannel =
      !settings.trackVoice || roleBlocked
        ? null
        : this.resolveTrackedChannel(guild, newState.channel, settings);

    if (!oldChannel && newChannel) {
      await this.syncChannelMetadata(newChannel, now);
      await this.repo.startVoiceSession({
        guildId: guild.id,
        userId: newState.user.id,
        channelId: newChannel.id,
        joinedAt: now,
        isMuted: newState.mute,
        isDeafened: newState.deaf,
      });
      return;
    }

    if (!newChannel) {
      if (oldState.channel || roleBlocked || !settings.trackVoice) {
        await this.repo.endVoiceSession(guild.id, newState.user.id, now);
      }
      return;
    }

    if (oldChannel && oldChannel.id !== newChannel.id) {
      await this.syncChannelMetadata(newChannel, now);
      await this.repo.endVoiceSession(guild.id, newState.user.id, now);
      await this.repo.startVoiceSession({
        guildId: guild.id,
        userId: newState.user.id,
        channelId: newChannel.id,
        joinedAt: now,
        isMuted: newState.mute,
        isDeafened: newState.deaf,
      });
      return;
    }

    await this.repo.updateVoiceSessionState(guild.id, newState.user.id, {
      isMuted: newState.mute,
      isDeafened: newState.deaf,
    });
  }

  async reconcileGuildVoiceSessions(
    snapshot: TrackableGuildVoiceSnapshot,
    now: number = Date.now(),
  ): Promise<{ closed: number; started: number }> {
    const { settings, blocked } = await this.getGuildPolicy(snapshot.guild.id, now);
    if (!blocked) {
      await this.syncGuildMetadata(snapshot.guild, now, true);
    }

    const existingSessions = (await this.repo.getAllActiveVoiceSessions()).filter(
      (s) => s.guildId === snapshot.guild.id,
    );
    const dbByUser = new Map(existingSessions.map((s) => [s.userId, s]));

    const liveMembers =
      blocked || !settings.trackVoice
        ? []
        : snapshot.activeMembers.filter(
            (m) =>
              !m.user.bot &&
              !this.hasIgnoredRole(settings, m.roleIds) &&
              this.resolveTrackedChannel(snapshot.guild, m.channel, settings) !== null,
          );
    const liveByUser = new Map(liveMembers.map((m) => [m.user.id, m]));

    let closed = 0;
    let started = 0;

    // Close sessions that ended while offline at lastFlushedAt so downtime never adds phantom minutes.
    for (const session of existingSessions) {
      const live = liveByUser.get(session.userId);
      if (!live) {
        await this.repo.endVoiceSession(session.guildId, session.userId, session.lastFlushedAt);
        closed += 1;
      } else if (live.channel.id !== session.channelId) {
        await this.repo.endVoiceSession(session.guildId, session.userId, session.lastFlushedAt);
        closed += 1;
        await this.syncUserMetadata(live.user, now);
        await this.syncChannelMetadata(live.channel, now);
        await this.repo.startVoiceSession({
          guildId: snapshot.guild.id,
          userId: live.user.id,
          channelId: live.channel.id,
          joinedAt: now,
          isMuted: live.mute,
          isDeafened: live.deaf,
        });
        started += 1;
      }
    }

    for (const live of liveMembers) {
      if (!dbByUser.has(live.user.id)) {
        await this.syncUserMetadata(live.user, now);
        await this.syncChannelMetadata(live.channel, now);
        await this.repo.startVoiceSession({
          guildId: snapshot.guild.id,
          userId: live.user.id,
          channelId: live.channel.id,
          joinedAt: now,
          isMuted: live.mute,
          isDeafened: live.deaf,
        });
        started += 1;
      }
    }

    if (closed > 0 || started > 0) {
      this.logger.info('Reconciled voice sessions', {
        guildId: snapshot.guild.id,
        closed,
        started,
      });
    }

    return { closed, started };
  }

  async flushAllActiveVoiceSessions(now: number = Date.now()): Promise<number> {
    const sessions = await this.repo.getAllActiveVoiceSessions();
    let totalMinutes = 0;

    for (const session of sessions) {
      totalMinutes += await this.repo.flushVoiceSession(
        session.guildId,
        session.userId,
        now,
      );
    }

    if (sessions.length > 0 && totalMinutes > 0) {
      this.logger.debug('Flushed active voice sessions', {
        sessions: sessions.length,
        minutesFlushed: totalMinutes,
      });
    }

    return totalMinutes;
  }

  async handleMemberJoin(guild: TrackableGuildInfo, now: number = Date.now()): Promise<void> {
    if (await this.isGuildBlocked(guild.id, now)) return;
    await this.syncGuildMetadata(guild, now, true);
    await this.repo.recordMemberEvent({ guildId: guild.id, type: 'join', timestamp: now });
  }

  async handleMemberLeave(guild: TrackableGuildInfo, now: number = Date.now()): Promise<void> {
    if (await this.isGuildBlocked(guild.id, now)) return;
    await this.syncGuildMetadata(guild, now, true);
    await this.repo.recordMemberEvent({ guildId: guild.id, type: 'leave', timestamp: now });
  }

  async handleChannelUpdate(channel: TrackableChannelInfo, now: number = Date.now()): Promise<void> {
    await this.syncChannelMetadata(channel, now, true);
  }

  async handleChannelDelete(channelId: string): Promise<void> {
    this.syncedChannels.delete(channelId);
    await this.repo.markChannelDeleted(channelId);
  }

  async handleRoleUpdate(role: TrackableRoleInfo, now: number = Date.now()): Promise<void> {
    await this.repo.upsertRole({
      id: role.id,
      guildId: role.guildId,
      name: role.name,
      color: role.color,
      position: role.position,
      managed: role.managed,
      deleted: false,
      updatedAt: now,
    });
  }

  async handleRoleDelete(roleId: string): Promise<void> {
    await this.repo.markRoleDeleted(roleId);
  }
}
