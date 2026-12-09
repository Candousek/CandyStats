import {
  addDaysUtc,
  createLogger,
  diffDaysUtc,
  toDayBucket,
} from '@candystats/shared';
import type { SqliteDatabaseClient } from './client.js';
import {
  activeVoiceSessions,
  channelTotals,
  channels,
  compactionRuns,
  dailyActivity,
  dailyEmojiReactions,
  guildBlocklist,
  guildIgnoredChannels,
  guildIgnoredRoles,
  guildInvites,
  guildMembers,
  guildRoles,
  guildSettings,
  guilds,
  hourlyActivity,
  inviteJoins,
  memberEvents,
  monthlyEmojiReactions,
  monthlyGuildStats,
  monthlyUserStats,
  users,
} from './schema/sqlite.js';

const logger = createLogger('db:seed');

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED_EMOJIS = [
  { key: '🔥', weight: 0.24 },
  { key: '👍', weight: 0.21 },
  { key: '❤️', weight: 0.16 },
  { key: '😂', weight: 0.13 },
  { key: '🚀', weight: 0.09 },
  { key: '👀', weight: 0.06 },
  { key: '✅', weight: 0.05 },
  { key: '🎉', weight: 0.03 },
  { key: '💯', weight: 0.02 },
  { key: '⚡', weight: 0.01 },
];

export interface SeedOptions {
  reset?: boolean;
  now?: Date;
}

export interface SeedSummary {
  guilds: number;
  users: number;
  channels: number;
  dailyRows: number;
  hourlyRows: number;
}

interface SeedUserDef {
  id: string;
  username: string;
  globalName: string;
  weight: number;
}

interface SeedChannelDef {
  id: string;
  name: string;
  type: number;
  weight: number;
}

const SEED_USERS: SeedUserDef[] = [
  { id: '200000000000000001', username: 'vojta', globalName: 'Vojta', weight: 1.55 },
  { id: '200000000000000002', username: 'klara.k', globalName: 'Klára', weight: 1.35 },
  { id: '200000000000000003', username: 'marek_dev', globalName: 'Marek', weight: 1.2 },
  { id: '200000000000000004', username: 'ondra', globalName: 'Ondra', weight: 1.05 },
  { id: '200000000000000005', username: 'terka', globalName: 'Tereza', weight: 0.95 },
  { id: '200000000000000006', username: 'lukas.s', globalName: 'Lukáš', weight: 0.85 },
  { id: '200000000000000007', username: 'filip_cz', globalName: 'Filip', weight: 0.72 },
  { id: '200000000000000008', username: 'barabora', globalName: 'Bára', weight: 0.68 },
  { id: '200000000000000009', username: 'jakub99', globalName: 'Jakub', weight: 0.54 },
  { id: '200000000000000010', username: 'nikola', globalName: 'Nikola', weight: 0.45 },
  { id: '200000000000000011', username: 'tomas.n', globalName: 'Tomáš', weight: 0.35 },
  { id: '200000000000000012', username: 'david_k', globalName: 'David', weight: 0.28 },
];

const SEED_GUILDS = [
  {
    id: '100000000000000001',
    name: 'Candy Dev Community',
    icon: '/guild-icons/candy-dev.svg',
    locale: 'en',
    memberCount: 148,
    scale: 1.0,
    channels: [
      { id: '300000000000000101', name: 'general', type: 0, weight: 0.42 },
      { id: '300000000000000102', name: 'dev-talk', type: 0, weight: 0.28 },
      { id: '300000000000000103', name: 'show-and-tell', type: 0, weight: 0.14 },
      { id: '300000000000000104', name: 'help', type: 0, weight: 0.11 },
      { id: '300000000000000105', name: 'off-topic', type: 0, weight: 0.05 },
      { id: '300000000000000106', name: 'General Voice', type: 2, weight: 0.55 },
      { id: '300000000000000107', name: 'Co-working', type: 2, weight: 0.3 },
      { id: '300000000000000108', name: 'Gaming Lounge', type: 2, weight: 0.15 },
    ] satisfies SeedChannelDef[],
  },
  {
    id: '100000000000000002',
    name: 'Prague Gaming Club',
    icon: '/guild-icons/prague-gaming.svg',
    locale: 'cs',
    memberCount: 86,
    scale: 0.65,
    channels: [
      { id: '300000000000000201', name: 'pokec', type: 0, weight: 0.48 },
      { id: '300000000000000202', name: 'lfg', type: 0, weight: 0.3 },
      { id: '300000000000000203', name: 'klipy', type: 0, weight: 0.22 },
      { id: '300000000000000204', name: 'Squad 1', type: 2, weight: 0.65 },
      { id: '300000000000000205', name: 'Chill', type: 2, weight: 0.35 },
    ] satisfies SeedChannelDef[],
  },
];

export async function seedDummyData(
  client: SqliteDatabaseClient,
  options: SeedOptions = {},
): Promise<SeedSummary> {
  const now = options.now ?? new Date();
  const nowMs = now.getTime();
  const rand = mulberry32(20261209);

  const summary = client.sqlite.transaction((): SeedSummary => {
    if (options.reset) {
      client.db.delete(activeVoiceSessions).run();
      client.db.delete(dailyEmojiReactions).run();
      client.db.delete(monthlyEmojiReactions).run();
      client.db.delete(guildBlocklist).run();
      client.db.delete(guildIgnoredChannels).run();
      client.db.delete(guildIgnoredRoles).run();
      client.db.delete(guildSettings).run();
      client.db.delete(guildRoles).run();
      client.db.delete(inviteJoins).run();
      client.db.delete(guildInvites).run();
      client.db.delete(hourlyActivity).run();
      client.db.delete(dailyActivity).run();
      client.db.delete(monthlyGuildStats).run();
      client.db.delete(monthlyUserStats).run();
      client.db.delete(channelTotals).run();
      client.db.delete(guildMembers).run();
      client.db.delete(memberEvents).run();
      client.db.delete(channels).run();
      client.db.delete(users).run();
      client.db.delete(guilds).run();
      client.db.delete(compactionRuns).run();
    } else {
      const existingGuilds = client.db.select().from(guilds).all();
      if (existingGuilds.length > 0) {
        logger.info('Database already contains guilds; skipping seed (use --reset to overwrite)');
        return {
          guilds: existingGuilds.length,
          users: 0,
          channels: 0,
          dailyRows: 0,
          hourlyRows: 0,
        };
      }
    }

    for (const u of SEED_USERS) {
      client.db
        .insert(users)
        .values({
          id: u.id,
          username: u.username,
          globalName: u.globalName,
          avatar: null,
          isBot: 0,
          updatedAt: nowMs,
        })
        .run();
    }

    let totalChannels = 0;
    let totalDailyRows = 0;
    let totalHourlyRows = 0;
    const totalDays = 400;

    for (const guildDef of SEED_GUILDS) {
      const joinedAt = addDaysUtc(now, -totalDays).getTime();
      client.db
        .insert(guilds)
        .values({
          id: guildDef.id,
          name: guildDef.name,
          icon: guildDef.icon,
          memberCount: guildDef.memberCount,
          locale: guildDef.locale,
          botPresent: 1,
          leaveRequestedAt: null,
          joinedAt,
          updatedAt: nowMs,
        })
        .run();

      for (const ch of guildDef.channels) {
        client.db
          .insert(channels)
          .values({
            id: ch.id,
            guildId: guildDef.id,
            name: ch.name,
            type: ch.type,
            parentId: null,
            deleted: 0,
            updatedAt: nowMs,
          })
          .run();
        totalChannels += 1;
      }

      const textChannels = guildDef.channels.filter((c) => c.type === 0);
      const voiceChannels = guildDef.channels.filter((c) => c.type === 2);

      const memberAcc = new Map<
        string,
        {
          messageCount: number;
          wordCount: number;
          attachmentCount: number;
          reactionGivenCount: number;
          voiceMinutes: number;
          voiceSessionCount: number;
          activeDays: Set<string>;
          lastMessageAt: number | null;
          lastVoiceAt: number | null;
        }
      >();

      const channelAcc = new Map<
        string,
        {
          messageCount: number;
          wordCount: number;
          attachmentCount: number;
          voiceMinutes: number;
          lastActivityAt: number | null;
        }
      >();

      for (const u of SEED_USERS) {
        memberAcc.set(u.id, {
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          reactionGivenCount: 0,
          voiceMinutes: 0,
          voiceSessionCount: 0,
          activeDays: new Set<string>(),
          lastMessageAt: null,
          lastVoiceAt: null,
        });
      }

      for (const ch of guildDef.channels) {
        channelAcc.set(ch.id, {
          messageCount: 0,
          wordCount: 0,
          attachmentCount: 0,
          voiceMinutes: 0,
          lastActivityAt: null,
        });
      }

      const dailyBatch: Array<typeof dailyActivity.$inferInsert> = [];
      const hourlyBatch: Array<typeof hourlyActivity.$inferInsert> = [];
      const memberEventsBatch: Array<typeof memberEvents.$inferInsert> = [];

      for (let dayOffset = totalDays - 1; dayOffset >= 0; dayOffset -= 1) {
        const dayDate = addDaysUtc(now, -dayOffset);
        const dayBucket = toDayBucket(dayDate);
        const dayTs = dayDate.getTime();
        const dow = dayDate.getUTCDay();
        const weekendBoost = dow === 0 || dow === 5 || dow === 6 ? 1.25 : 1.0;

        if (rand() < 0.35) {
          memberEventsBatch.push({
            guildId: guildDef.id,
            dayBucket,
            joins: rand() < 0.7 ? 1 : 2,
            leaves: rand() < 0.28 ? 1 : 0,
          });
        }

        const perUserDayChannel = new Map<string, typeof dailyActivity.$inferInsert>();
        const addDaily = (
          userId: string,
          channelId: string,
          msgs: number,
          words: number,
          atts: number,
          reacts: number,
          voiceMins: number,
        ) => {
          const key = `${userId}:${channelId}`;
          const cur = perUserDayChannel.get(key);
          if (!cur) {
            perUserDayChannel.set(key, {
              guildId: guildDef.id,
              userId,
              channelId,
              dayBucket,
              messageCount: msgs,
              wordCount: words,
              attachmentCount: atts,
              reactionCount: reacts,
              voiceMinutes: voiceMins,
            });
          } else {
            cur.messageCount = (cur.messageCount ?? 0) + msgs;
            cur.wordCount = (cur.wordCount ?? 0) + words;
            cur.attachmentCount = (cur.attachmentCount ?? 0) + atts;
            cur.reactionCount = (cur.reactionCount ?? 0) + reacts;
            cur.voiceMinutes = (cur.voiceMinutes ?? 0) + voiceMins;
          }
        };

        for (const u of SEED_USERS) {
          const m = memberAcc.get(u.id)!;

          // Keep top users active frequently while tail users drop in occasionally.
          const activeChance = Math.min(0.92, 0.25 + u.weight * 0.45);
          if (rand() > activeChance) continue;

          const baseMsgs = Math.max(
            1,
            Math.round((4 + rand() * 18) * u.weight * guildDef.scale * weekendBoost),
          );
          const ch =
            textChannels[Math.min(textChannels.length - 1, Math.floor(rand() * textChannels.length))]!;
          const words = baseMsgs * (6 + Math.floor(rand() * 9));
          const atts = Math.floor(baseMsgs * (0.08 + rand() * 0.12));
          const reacts = Math.floor(baseMsgs * (0.2 + rand() * 0.3));

          addDaily(u.id, ch.id, baseMsgs, words, atts, reacts, 0);

          m.messageCount += baseMsgs;
          m.wordCount += words;
          m.attachmentCount += atts;
          m.reactionGivenCount += reacts;
          m.activeDays.add(dayBucket);
          m.lastMessageAt = dayTs;

          const cAcc = channelAcc.get(ch.id)!;
          cAcc.messageCount += baseMsgs;
          cAcc.wordCount += words;
          cAcc.attachmentCount += atts;
          cAcc.lastActivityAt = dayTs;

          let voiceMins = 0;
          let voiceChId: string | null = null;
          if (rand() < 0.42 * u.weight) {
            const vCh =
              voiceChannels[Math.floor(rand() * voiceChannels.length)]!;
            voiceChId = vCh.id;
            voiceMins = Math.round((15 + rand() * 95) * u.weight * weekendBoost);
            addDaily(u.id, vCh.id, 0, 0, 0, 0, voiceMins);

            m.voiceMinutes += voiceMins;
            m.voiceSessionCount += 1;
            m.activeDays.add(dayBucket);
            m.lastVoiceAt = dayTs;

            const vcAcc = channelAcc.get(vCh.id)!;
            vcAcc.voiceMinutes += voiceMins;
            vcAcc.lastActivityAt = dayTs;
          }

          // Generate hourly rows for the most recent 35 days so heatmap + >30d pruning work.
          if (dayOffset < 35) {
            const peakHours = [15, 16, 18, 19, 20, 21, 22];
            const hour =
              rand() < 0.72
                ? peakHours[Math.floor(rand() * peakHours.length)]!
                : Math.floor(rand() * 24);
            const hourBucket = `${dayBucket}T${String(hour).padStart(2, '0')}`;

            hourlyBatch.push({
              guildId: guildDef.id,
              userId: u.id,
              channelId: ch.id,
              hourBucket,
              messageCount: baseMsgs,
              wordCount: words,
              attachmentCount: atts,
              reactionCount: reacts,
              voiceMinutes: 0,
            });

            if (voiceMins > 0 && voiceChId) {
              hourlyBatch.push({
                guildId: guildDef.id,
                userId: u.id,
                channelId: voiceChId,
                hourBucket,
                messageCount: 0,
                wordCount: 0,
                attachmentCount: 0,
                reactionCount: 0,
                voiceMinutes: voiceMins,
              });
            }
          }
        }

        for (const row of perUserDayChannel.values()) {
          dailyBatch.push(row);
        }
      }

      for (let i = 0; i < dailyBatch.length; i += 250) {
        client.db.insert(dailyActivity).values(dailyBatch.slice(i, i + 250)).run();
      }
      totalDailyRows += dailyBatch.length;

      const dailyEmojiBatch: Array<typeof dailyEmojiReactions.$inferInsert> = [];
      for (const row of dailyBatch) {
        const reactions = row.reactionCount ?? 0;
        if (reactions <= 0) continue;

        const counts = new Map<string, number>();
        for (let rIdx = 0; rIdx < reactions; rIdx += 1) {
          const rVal = rand();
          let accW = 0;
          let pickedKey = SEED_EMOJIS[0]!.key;
          for (const em of SEED_EMOJIS) {
            accW += em.weight;
            if (rVal <= accW) {
              pickedKey = em.key;
              break;
            }
          }
          counts.set(pickedKey, (counts.get(pickedKey) ?? 0) + 1);
        }

        for (const [emojiKey, count] of counts.entries()) {
          dailyEmojiBatch.push({
            guildId: row.guildId,
            userId: row.userId,
            channelId: row.channelId,
            dayBucket: row.dayBucket,
            emojiKey,
            emojiName: emojiKey,
            emojiId: null,
            animated: 0,
            count,
          });
        }
      }

      for (let i = 0; i < dailyEmojiBatch.length; i += 100) {
        client.db
          .insert(dailyEmojiReactions)
          .values(dailyEmojiBatch.slice(i, i + 100))
          .run();
      }

      for (let i = 0; i < hourlyBatch.length; i += 250) {
        client.db.insert(hourlyActivity).values(hourlyBatch.slice(i, i + 250)).run();
      }
      totalHourlyRows += hourlyBatch.length;

      if (memberEventsBatch.length > 0) {
        client.db.insert(memberEvents).values(memberEventsBatch).run();
      }

      for (const ch of guildDef.channels) {
        const acc = channelAcc.get(ch.id)!;
        client.db
          .insert(channelTotals)
          .values({
            guildId: guildDef.id,
            channelId: ch.id,
            messageCount: acc.messageCount,
            wordCount: acc.wordCount,
            attachmentCount: acc.attachmentCount,
            voiceMinutes: acc.voiceMinutes,
            lastActivityAt: acc.lastActivityAt,
            updatedAt: nowMs,
          })
          .run();
      }

      for (const u of SEED_USERS) {
        const acc = memberAcc.get(u.id)!;
        const sortedDays = [...acc.activeDays].sort();
        let longestStreak = 0;
        let running = 0;
        for (let i = 0; i < sortedDays.length; i += 1) {
          if (i === 0 || diffDaysUtc(sortedDays[i - 1]!, sortedDays[i]!) === 1) {
            running += 1;
          } else {
            running = 1;
          }
          if (running > longestStreak) longestStreak = running;
        }
        const todayBucket = toDayBucket(now);
        const lastActiveDay = sortedDays[sortedDays.length - 1] ?? null;
        const currentStreak =
          lastActiveDay && diffDaysUtc(lastActiveDay, todayBucket) <= 1 ? running : 0;

        client.db
          .insert(guildMembers)
          .values({
            guildId: guildDef.id,
            userId: u.id,
            messageCount: acc.messageCount,
            wordCount: acc.wordCount,
            attachmentCount: acc.attachmentCount,
            reactionGivenCount: acc.reactionGivenCount,
            voiceMinutes: acc.voiceMinutes,
            voiceSessionCount: acc.voiceSessionCount,
            activeDays: sortedDays.length,
            currentStreak,
            longestStreak,
            lastActiveDay,
            lastMessageAt: acc.lastMessageAt,
            lastVoiceAt: acc.lastVoiceAt,
            firstSeenAt: joinedAt,
            updatedAt: nowMs,
          })
          .run();
      }

      // Seed realistic invite codes & historical invite_joins for both guilds
      const inviteDefs =
        guildDef.id === '100000000000000001'
          ? [
              {
                code: 'candydev',
                inviterId: SEED_USERS[0]!.id,
                channelId: guildDef.channels[0]!.id,
                maxUses: 0,
                deleted: false,
                baseWeight: 0.46,
              },
              {
                code: 'ts-guild-24',
                inviterId: SEED_USERS[1]!.id,
                channelId: guildDef.channels[1]!.id,
                maxUses: 100,
                deleted: false,
                baseWeight: 0.28,
              },
              {
                code: 'meetup-prg',
                inviterId: SEED_USERS[2]!.id,
                channelId: guildDef.channels[0]!.id,
                maxUses: 25,
                deleted: false,
                baseWeight: 0.16,
              },
              {
                code: 'legacy-oct',
                inviterId: SEED_USERS[3]!.id,
                channelId: guildDef.channels[2]!.id,
                maxUses: 20,
                deleted: true,
                baseWeight: 0.1,
              },
            ]
          : [
              {
                code: 'prague-gg',
                inviterId: SEED_USERS[1]!.id,
                channelId: guildDef.channels[0]!.id,
                maxUses: 0,
                deleted: false,
                baseWeight: 0.55,
              },
              {
                code: 'squad-lfg',
                inviterId: SEED_USERS[0]!.id,
                channelId: guildDef.channels[1]!.id,
                maxUses: 50,
                deleted: false,
                baseWeight: 0.3,
              },
              {
                code: 'lan-2026',
                inviterId: SEED_USERS[4]!.id,
                channelId: guildDef.channels[0]!.id,
                maxUses: 15,
                deleted: true,
                baseWeight: 0.15,
              },
            ];

      const inviteJoinBatch: Array<typeof inviteJoins.$inferInsert> = [];
      const inviteStatsMap = new Map<string, { uses: number; lastUsedAt: number | null }>();
      for (const inv of inviteDefs) {
        inviteStatsMap.set(inv.code, { uses: 0, lastUsedAt: null });
      }

      for (const ev of memberEventsBatch) {
        const joinCount = ev.joins ?? 0;
        for (let j = 0; j < joinCount; j += 1) {
          const rVal = rand();
          let accW = 0;
          let picked = inviteDefs[0]!;
          for (const inv of inviteDefs) {
            accW += inv.baseWeight;
            if (rVal <= accW) {
              picked = inv;
              break;
            }
          }
          const joinDate = new Date(`${ev.dayBucket}T16:00:00.000Z`);
          const joinTs = joinDate.getTime() + Math.floor(rand() * 3_600_000);
          const joiningUser = SEED_USERS[Math.floor(rand() * SEED_USERS.length)]!;

          inviteJoinBatch.push({
            guildId: guildDef.id,
            userId: joiningUser.id,
            inviteCode: picked.code,
            inviterId: picked.inviterId,
            joinedAt: joinTs,
            dayBucket: ev.dayBucket,
          });

          const st = inviteStatsMap.get(picked.code)!;
          st.uses += 1;
          if (!st.lastUsedAt || joinTs > st.lastUsedAt) {
            st.lastUsedAt = joinTs;
          }
        }
      }

      for (const inv of inviteDefs) {
        const st = inviteStatsMap.get(inv.code)!;
        client.db
          .insert(guildInvites)
          .values({
            guildId: guildDef.id,
            code: inv.code,
            inviterId: inv.inviterId,
            channelId: inv.channelId,
            uses: st.uses,
            maxUses: inv.maxUses,
            temporary: 0,
            deleted: inv.deleted ? 1 : 0,
            createdAt: joinedAt,
            expiresAt: null,
            lastUsedAt: st.lastUsedAt,
            updatedAt: nowMs,
          })
          .run();
      }

      for (let i = 0; i < inviteJoinBatch.length; i += 250) {
        client.db.insert(inviteJoins).values(inviteJoinBatch.slice(i, i + 250)).run();
      }

      const roleDefs =
        guildDef.id === SEED_GUILDS[0]!.id
          ? [
              { id: '400000000000000101', name: 'Admins', color: 0xef4444, position: 5, managed: false },
              { id: '400000000000000102', name: 'Moderators', color: 0x3b82f6, position: 4, managed: false },
              { id: '400000000000000103', name: 'Contributors', color: 0x10b981, position: 3, managed: false },
              { id: '400000000000000104', name: 'Bots', color: 0x6b7280, position: 2, managed: true },
              { id: '400000000000000105', name: 'Muted', color: 0xf59e0b, position: 1, managed: false },
            ]
          : [
              { id: '400000000000000201', name: 'Officers', color: 0xef4444, position: 4, managed: false },
              { id: '400000000000000202', name: 'Squad Leads', color: 0x3b82f6, position: 3, managed: false },
              { id: '400000000000000203', name: 'VIP', color: 0x10b981, position: 2, managed: false },
              { id: '400000000000000204', name: 'Bots', color: 0x6b7280, position: 1, managed: true },
            ];

      for (const role of roleDefs) {
        client.db
          .insert(guildRoles)
          .values({
            id: role.id,
            guildId: guildDef.id,
            name: role.name,
            color: role.color,
            position: role.position,
            managed: role.managed ? 1 : 0,
            deleted: 0,
            updatedAt: nowMs,
          })
          .run();
      }

      client.db
        .insert(guildSettings)
        .values({
          guildId: guildDef.id,
          trackMessages: 1,
          trackVoice: 1,
          trackReactions: 1,
          trackInvites: 1,
          ignoreAfkVoice: 1,
          updatedAt: nowMs,
        })
        .run();

      if (guildDef.id === SEED_GUILDS[0]!.id) {
        // Pre-ignore off-topic channel and Bots/Muted roles so demo mode surfaces live exclusions.
        client.db
          .insert(guildIgnoredChannels)
          .values({
            guildId: guildDef.id,
            channelId: '300000000000000105',
            createdAt: nowMs,
          })
          .run();
        client.db
          .insert(guildIgnoredRoles)
          .values([
            { guildId: guildDef.id, roleId: '400000000000000104', createdAt: nowMs },
            { guildId: guildDef.id, roleId: '400000000000000105', createdAt: nowMs },
          ])
          .run();
      }
    }

    return {
      guilds: SEED_GUILDS.length,
      users: SEED_USERS.length,
      channels: totalChannels,
      dailyRows: totalDailyRows,
      hourlyRows: totalHourlyRows,
    };
  })();

  logger.info('Seeded dummy data', { ...summary });
  return summary;
}
