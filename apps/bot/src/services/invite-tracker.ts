import type { StatsRepository } from '@candystats/db';
import type { Logger } from '@candystats/shared';
import type {
  TrackableChannelInfo,
  TrackableGuildInfo,
  TrackableUserInfo,
} from './activity-tracker.js';

export interface TrackableInvite {
  code: string;
  guildId: string;
  inviter: TrackableUserInfo | null;
  channel: TrackableChannelInfo | null;
  uses: number;
  maxUses: number;
  temporary: boolean;
  createdTimestamp: number | null;
  expiresTimestamp: number | null;
}

interface CachedInvite {
  code: string;
  inviter: TrackableUserInfo | null;
  channel: TrackableChannelInfo | null;
  uses: number;
  maxUses: number;
  temporary: boolean;
  createdTimestamp: number | null;
  expiresTimestamp: number | null;
}

interface DeletedInviteCandidate {
  invite: CachedInvite;
  deletedAt: number;
}

const DELETED_TTL_MS = 15_000;

export class InviteTracker {
  private readonly cache = new Map<string, Map<string, CachedInvite>>();
  private readonly recentlyDeleted = new Map<string, DeletedInviteCandidate[]>();

  constructor(
    private readonly repo: StatsRepository,
    private readonly logger: Logger,
  ) {}

  private async persistInvite(
    guildId: string,
    inv: TrackableInvite,
    now: number,
  ): Promise<void> {
    if (inv.inviter) {
      await this.repo.upsertUser({
        id: inv.inviter.id,
        username: inv.inviter.username,
        globalName: inv.inviter.globalName,
        avatar: inv.inviter.avatar,
        isBot: inv.inviter.bot,
        updatedAt: now,
      });
    }
    if (inv.channel) {
      await this.repo.upsertChannel({
        id: inv.channel.id,
        guildId,
        name: inv.channel.name,
        type: inv.channel.type,
        parentId: inv.channel.parentId,
        deleted: false,
        updatedAt: now,
      });
    }
    await this.repo.upsertInvite({
      guildId,
      code: inv.code,
      inviterId: inv.inviter?.id ?? null,
      channelId: inv.channel?.id ?? null,
      uses: inv.uses,
      maxUses: inv.maxUses,
      temporary: inv.temporary,
      deleted: false,
      createdAt: inv.createdTimestamp,
      expiresAt: inv.expiresTimestamp,
      updatedAt: now,
    });
  }

  private setGuildCache(guildId: string, invites: TrackableInvite[]): void {
    const guildMap = new Map<string, CachedInvite>();
    for (const inv of invites) {
      guildMap.set(inv.code, {
        code: inv.code,
        inviter: inv.inviter,
        channel: inv.channel,
        uses: inv.uses,
        maxUses: inv.maxUses,
        temporary: inv.temporary,
        createdTimestamp: inv.createdTimestamp,
        expiresTimestamp: inv.expiresTimestamp,
      });
    }
    this.cache.set(guildId, guildMap);
  }

  async syncGuildInvites(
    guild: TrackableGuildInfo,
    invites: TrackableInvite[],
    now: number = Date.now(),
  ): Promise<void> {
    await this.repo.upsertGuild({
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      memberCount: guild.memberCount,
      updatedAt: now,
    });

    this.setGuildCache(guild.id, invites);

    for (const inv of invites) {
      await this.persistInvite(guild.id, inv, now);
    }
  }

  async handleInviteCreate(
    guild: TrackableGuildInfo,
    invite: TrackableInvite,
    now: number = Date.now(),
  ): Promise<void> {
    await this.repo.upsertGuild({
      id: guild.id,
      name: guild.name,
      icon: guild.icon,
      memberCount: guild.memberCount,
      updatedAt: now,
    });

    const guildMap = this.cache.get(guild.id) ?? new Map<string, CachedInvite>();
    guildMap.set(invite.code, {
      code: invite.code,
      inviter: invite.inviter,
      channel: invite.channel,
      uses: invite.uses,
      maxUses: invite.maxUses,
      temporary: invite.temporary,
      createdTimestamp: invite.createdTimestamp,
      expiresTimestamp: invite.expiresTimestamp,
    });
    this.cache.set(guild.id, guildMap);

    await this.persistInvite(guild.id, invite, now);
  }

  async handleInviteDelete(
    guildId: string,
    code: string,
    now: number = Date.now(),
  ): Promise<void> {
    const guildMap = this.cache.get(guildId);
    const cached = guildMap?.get(code);
    if (guildMap && cached) {
      guildMap.delete(code);
      const list = (this.recentlyDeleted.get(guildId) ?? []).filter(
        (d) => now - d.deletedAt < DELETED_TTL_MS,
      );
      list.push({ invite: cached, deletedAt: now });
      this.recentlyDeleted.set(guildId, list);
    }
    await this.repo.markInviteDeleted(guildId, code, now);
  }

  async handleMemberJoin(
    guild: TrackableGuildInfo,
    joinedUser: TrackableUserInfo,
    currentInvites: TrackableInvite[] | null,
    now: number = Date.now(),
  ): Promise<string | null> {
    if (joinedUser.bot) return null;

    await this.repo.upsertUser({
      id: joinedUser.id,
      username: joinedUser.username,
      globalName: joinedUser.globalName,
      avatar: joinedUser.avatar,
      isBot: false,
      updatedAt: now,
    });

    if (!currentInvites) {
      return null;
    }

    if (await this.repo.isGuildBlocked(guild.id)) {
      return null;
    }

    const settings = await this.repo.getGuildSettings(guild.id);
    if (!settings.trackInvites) {
      this.setGuildCache(guild.id, currentInvites);
      return null;
    }

    const previousMap = this.cache.get(guild.id) ?? new Map<string, CachedInvite>();
    const currentCodes = new Set(currentInvites.map((i) => i.code));

    let matched: {
      code: string;
      inviter: TrackableUserInfo | null;
      channel: TrackableChannelInfo | null;
      uses: number;
      maxUses: number;
    } | null = null;

    for (const inv of currentInvites) {
      const prev = previousMap.get(inv.code);
      if (prev && inv.uses > prev.uses) {
        matched = {
          code: inv.code,
          inviter: inv.inviter,
          channel: inv.channel,
          uses: inv.uses,
          maxUses: inv.maxUses,
        };
        break;
      }
      if (!prev && inv.uses > 0 && previousMap.size > 0) {
        matched = {
          code: inv.code,
          inviter: inv.inviter,
          channel: inv.channel,
          uses: inv.uses,
          maxUses: inv.maxUses,
        };
        break;
      }
    }

    // Handle 1-use invites that Discord deletes immediately before GuildMemberAdd fires.
    if (!matched) {
      const candidates = (this.recentlyDeleted.get(guild.id) ?? []).filter(
        (d) => now - d.deletedAt < DELETED_TTL_MS && !currentCodes.has(d.invite.code),
      );
      const oneUse = candidates.find(
        (c) => c.invite.maxUses > 0 && c.invite.uses + 1 >= c.invite.maxUses,
      );
      if (oneUse) {
        matched = {
          code: oneUse.invite.code,
          inviter: oneUse.invite.inviter,
          channel: oneUse.invite.channel,
          uses: oneUse.invite.uses + 1,
          maxUses: oneUse.invite.maxUses,
        };
        this.recentlyDeleted.set(
          guild.id,
          candidates.filter((c) => c !== oneUse),
        );
      }
    }

    this.setGuildCache(guild.id, currentInvites);

    for (const inv of currentInvites) {
      await this.persistInvite(guild.id, inv, now);
    }

    if (!matched) {
      this.logger.debug('Could not attribute member join to a specific invite', {
        guildId: guild.id,
        userId: joinedUser.id,
      });
      return null;
    }

    if (matched.inviter) {
      await this.repo.upsertUser({
        id: matched.inviter.id,
        username: matched.inviter.username,
        globalName: matched.inviter.globalName,
        avatar: matched.inviter.avatar,
        isBot: matched.inviter.bot,
        updatedAt: now,
      });
    }

    await this.repo.recordInviteJoin({
      guildId: guild.id,
      userId: joinedUser.id,
      inviteCode: matched.code,
      inviterId: matched.inviter?.id ?? null,
      channelId: matched.channel?.id ?? null,
      uses: matched.uses,
      maxUses: matched.maxUses,
      timestamp: now,
    });

    this.logger.debug('Attributed member join to invite', {
      guildId: guild.id,
      userId: joinedUser.id,
      code: matched.code,
    });

    return matched.code;
  }
}
