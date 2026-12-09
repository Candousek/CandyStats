/** @jsxImportSource @candousek/candyhandler */
import { ButtonStyle, SeparatorSpacingSize } from 'discord.js';
import {
  ActionRow,
  Button,
  Container,
  Separator,
  TextDisplay,
  renderComponents,
  type TopLevelComponent,
} from '@candousek/candyhandler/jsx';
import type { PaginatorPageState, TranslationParams } from '@candousek/candyhandler';
import {
  type ChannelStatsEntry,
  type GuildInviteSummary,
  type GuildOverviewStats,
  type LeaderboardEntry,
  PRESET_TIME_RANGES,
  type PresetTimeRange,
  type TimeRange,
  type TopEmojiEntry,
  type UserGuildStats,
  formatMinutes,
} from '@candystats/shared';

function formatDiscordEmoji(entry: TopEmojiEntry): string {
  if (entry.emojiId) {
    return `<${entry.animated ? 'a' : ''}:${entry.emojiName}:${entry.emojiId}>`;
  }
  return entry.emojiName;
}

function formatTopEmojisLine(entries: TopEmojiEntry[] | undefined, t: TranslateFn): string {
  if (!entries || entries.length === 0) return t('common.noData');
  return entries
    .slice(0, 5)
    .map((e) => `${formatDiscordEmoji(e)} \`${formatNumber(e.count)}\``)
    .join(' · ');
}

export type TranslateFn = (key: string, params?: TranslationParams) => string;

export const VALID_RANGES: readonly PresetTimeRange[] = PRESET_TIME_RANGES;
const NEUTRAL_ACCENT = 0x52525b;

export function parseTimeRange(
  raw: string | null | undefined,
  fallback: PresetTimeRange = '30d',
): PresetTimeRange {
  if (raw && (VALID_RANGES as readonly string[]).includes(raw)) {
    return raw as PresetTimeRange;
  }
  return fallback;
}

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function renderBar(percent: number, width = 10): string {
  const clamped = Math.max(0, Math.min(100, percent));
  const filled = Math.round((clamped / 100) * width);
  return `${'█'.repeat(filled)}${'░'.repeat(width - filled)}`;
}

export function renderUserStatsView(
  stats: UserGuildStats,
  t: TranslateFn,
  range: TimeRange,
  topEmojis?: TopEmojiEntry[],
): TopLevelComponent[] {
  const displayName = stats.globalName ? `${stats.globalName} (@${stats.username})` : `@${stats.username}`;
  const avgWords =
    stats.messageCount > 0 ? (stats.wordCount / stats.messageCount).toFixed(1) : '0.0';
  const msgRankText = stats.messageRank ? `#${stats.messageRank}` : '—';
  const voiceRankText = stats.voiceRank ? `#${stats.voiceRank}` : '—';

  const topText = stats.favoriteTextChannel
    ? `#${stats.favoriteTextChannel.name} (${formatNumber(stats.favoriteTextChannel.messageCount)})`
    : t('common.none');
  const topVoice = stats.favoriteVoiceChannel
    ? `${stats.favoriteVoiceChannel.name} (${formatMinutes(stats.favoriteVoiceChannel.voiceMinutes)})`
    : t('common.none');

  const lines = [
    `### ${t('stats.title')} · ${displayName}`,
    `\`${t(`common.rangeLabel.${range}`)}\``,
    '',
    `\`\`\`\n` +
      `${t('stats.messages').padEnd(14)} ${formatNumber(stats.messageCount)}\n` +
      `${t('stats.voice').padEnd(14)} ${formatMinutes(stats.voiceMinutes)} (${formatNumber(stats.voiceSessionCount)} ${t('stats.sessions').toLowerCase()})\n` +
      `${t('stats.words').padEnd(14)} ${formatNumber(stats.wordCount)} (${avgWords}/msg)\n` +
      `${t('stats.attachments').padEnd(14)} ${formatNumber(stats.attachmentCount)}\n` +
      `${t('stats.reactions').padEnd(14)} ${formatNumber(stats.reactionGivenCount)}\n` +
      `${t('stats.activeDays').padEnd(14)} ${formatNumber(stats.activeDays)}\n` +
      `\`\`\``,
    `**${t('stats.streak')}:** ${t('stats.streakValue', {
      current: stats.currentStreak,
      longest: stats.longestStreak,
    })}`,
    `**${t('stats.rank')}:** ${t('stats.rankValue', {
      msgRank: msgRankText.replace('#', ''),
      voiceRank: voiceRankText.replace('#', ''),
      total: stats.totalRankedUsers,
    })}`,
    `**${t('stats.topTextChannel')}:** ${topText}`,
    `**${t('stats.topVoiceChannel')}:** ${topVoice}`,
    ...(topEmojis && topEmojis.length > 0
      ? [`**${t('stats.topEmojis')}:** ${formatTopEmojisLine(topEmojis, t)}`]
      : []),
  ];

  return renderComponents(
    <Container accentColor={NEUTRAL_ACCENT}>
      <TextDisplay>{lines.join('\n')}</TextDisplay>
      <Separator spacing={SeparatorSpacingSize.Small} />
      <ActionRow>
        {VALID_RANGES.map((r) => (
          <Button
            customId={`stats:range::${stats.userId}::${r}`}
            style={r === range ? ButtonStyle.Primary : ButtonStyle.Secondary}
            disabled={r === range}
          >
            {r}
          </Button>
        ))}
      </ActionRow>
    </Container>,
  );
}

export function renderServerOverviewView(
  guildName: string,
  overview: GuildOverviewStats,
  topText: ChannelStatsEntry[],
  topVoice: ChannelStatsEntry[],
  t: TranslateFn,
  range: TimeRange,
  topEmojis?: TopEmojiEntry[],
): TopLevelComponent[] {
  const formatTopText =
    topText.length > 0
      ? topText
          .slice(0, 3)
          .map((c, idx) => `${idx + 1}. #${c.name} — \`${formatNumber(c.messageCount)}\` (${c.sharePercent}%)`)
          .join('\n')
      : t('common.noData');

  const formatTopVoice =
    topVoice.length > 0
      ? topVoice
          .slice(0, 3)
          .map((c, idx) => `${idx + 1}. ${c.name} — \`${formatMinutes(c.voiceMinutes)}\` (${c.sharePercent}%)`)
          .join('\n')
      : t('common.noData');

  const summaryBlock =
    `\`\`\`\n` +
    `${t('server.totalMessages').padEnd(16)} ${formatNumber(overview.totalMessages)}\n` +
    `${t('server.totalVoice').padEnd(16)} ${formatMinutes(overview.totalVoiceMinutes)}\n` +
    `${t('server.activeUsers').padEnd(16)} ${formatNumber(overview.activeUsers)}\n` +
    `${t('server.activeChannels').padEnd(16)} ${formatNumber(overview.activeChannels)}\n` +
    `\`\`\``;

  return renderComponents(
    <Container accentColor={NEUTRAL_ACCENT}>
      <TextDisplay>
        {`### ${t('server.title')} · ${guildName}\n\`${t(`common.rangeLabel.${range}`)}\`\n\n${summaryBlock}`}
      </TextDisplay>
      <TextDisplay>
        {`**${t('server.avgPerDay')}:** ${t('server.avgPerDayValue', {
          msgs: overview.avgMessagesPerDay,
          voice: formatMinutes(overview.avgVoiceMinutesPerDay),
        })}\n**${t('server.wordsReactions')}:** ${t('server.wordsReactionsValue', {
          words: formatNumber(overview.totalWords),
          attachments: formatNumber(overview.totalAttachments),
          reactions: formatNumber(overview.totalReactions),
        })}`}
      </TextDisplay>
      <Separator spacing={SeparatorSpacingSize.Small} />
      <TextDisplay>{`**${t('server.topText')}**\n${formatTopText}`}</TextDisplay>
      <TextDisplay>{`**${t('server.topVoice')}**\n${formatTopVoice}`}</TextDisplay>
      {topEmojis && topEmojis.length > 0 && (
        <TextDisplay>{`**${t('server.topEmojis')}:** ${formatTopEmojisLine(topEmojis, t)}`}</TextDisplay>
      )}
      <Separator spacing={SeparatorSpacingSize.Small} />
      <ActionRow>
        {VALID_RANGES.map((r) => (
          <Button
            customId={`server:range::${r}`}
            style={r === range ? ButtonStyle.Primary : ButtonStyle.Secondary}
            disabled={r === range}
          >
            {r}
          </Button>
        ))}
      </ActionRow>
    </Container>,
  );
}

export function renderLeaderboardPage(
  guildName: string,
  metric: 'messages' | 'voice',
  range: TimeRange,
  slice: LeaderboardEntry[],
  pageState: PaginatorPageState,
  totalCount: number,
  t: TranslateFn,
): TopLevelComponent[] {
  const titleKey = metric === 'voice' ? 'leaderboard.titleVoice' : 'leaderboard.titleMessages';
  const title = t(titleKey, { range: t(`common.rangeLabel.${range}`) });

  const rows = slice.map((entry) => {
    const rankStr = `#${String(entry.rank).padStart(2, '0')}`;
    const name = (entry.globalName ?? entry.username).slice(0, 18).padEnd(18);
    const msgs = `${formatNumber(entry.messageCount)} ${t('leaderboard.msgsUnit')}`.padStart(12);
    const voice = formatMinutes(entry.voiceMinutes).padStart(9);
    return `${rankStr}  ${name}  ${msgs}  |  ${voice}`;
  });

  const footer = t('leaderboard.footer', {
    page: pageState.page,
    totalPages: pageState.totalPages,
    total: totalCount,
  });

  return renderComponents(
    <Container accentColor={NEUTRAL_ACCENT}>
      <TextDisplay>{`### ${title}\n${guildName}`}</TextDisplay>
      <TextDisplay>{`\`\`\`\n${rows.join('\n')}\n\`\`\``}</TextDisplay>
      <TextDisplay>{`-# ${footer}`}</TextDisplay>
    </Container>,
  );
}

export function renderChannelsView(
  guildName: string,
  type: 'all' | 'text' | 'voice',
  range: TimeRange,
  entries: ChannelStatsEntry[],
  t: TranslateFn,
): TopLevelComponent[] {
  const titleKey =
    type === 'voice'
      ? 'channels.titleVoice'
      : type === 'text'
        ? 'channels.titleText'
        : 'channels.titleAll';
  const title = t(titleKey, { range: t(`common.rangeLabel.${range}`) });

  const body =
    entries.length === 0
      ? t('channels.empty')
      : `\`\`\`\n${entries
          .map((ch) => {
            const prefix = ch.type === 2 || ch.type === 13 ? '🔊' : '#';
            const label = `${prefix}${ch.name}`.slice(0, 18).padEnd(18);
            const bar = renderBar(ch.sharePercent, 8);
            const pct = `${ch.sharePercent.toFixed(1)}%`.padStart(6);
            const metric =
              type === 'voice'
                ? formatMinutes(ch.voiceMinutes).padStart(9)
                : `${formatNumber(ch.messageCount)} ${t('channels.msgsUnit')}`.padStart(12);
            return `${label} ${bar} ${pct}  ${metric}`;
          })
          .join('\n')}\n\`\`\``;

  return renderComponents(
    <Container accentColor={NEUTRAL_ACCENT}>
      <TextDisplay>{`### ${title}\n${guildName}`}</TextDisplay>
      <TextDisplay>{body}</TextDisplay>
    </Container>,
  );
}

export function renderInvitesView(
  guildName: string,
  summary: GuildInviteSummary,
  t: TranslateFn,
): TopLevelComponent[] {
  const title = t('invites.title', { range: t(`common.rangeLabel.${summary.range}`) });
  const summaryLine = t('invites.summary', {
    joins: formatNumber(summary.totalJoinsInRange),
    uses: formatNumber(summary.totalAllTimeUses),
    active: formatNumber(summary.activeCodes),
  });

  const codeRows =
    summary.invites.length === 0
      ? t('invites.empty')
      : `\`\`\`\n${summary.invites
          .slice(0, 12)
          .map((inv) => {
            const code = inv.code.slice(0, 14).padEnd(14);
            const inviter = (inv.inviterGlobalName ?? inv.inviterUsername ?? t('invites.unknownInviter'))
              .slice(0, 14)
              .padEnd(14);
            const maxLabel = inv.maxUses > 0 ? String(inv.maxUses) : '∞';
            const rangeJoins = `+${inv.joinsInRange}`.padStart(5);
            const uses = `${inv.uses}/${maxLabel}`.padStart(8);
            const flag = inv.deleted ? ' [del]' : '';
            return `${code}  ${inviter}  ${rangeJoins}  (${uses})${flag}`;
          })
          .join('\n')}\n\`\`\``;

  const topInvitersLines =
    summary.topInviters.length > 0
      ? summary.topInviters
          .slice(0, 5)
          .map(
            (u) =>
              `${u.rank}. ${u.globalName ?? u.username} — \`+${u.joinsInRange}\` (${u.totalUses} total)`,
          )
          .join('\n')
      : '';

  return renderComponents(
    <Container accentColor={NEUTRAL_ACCENT}>
      <TextDisplay>{`### ${title}\n${guildName}\n\n${summaryLine}`}</TextDisplay>
      <TextDisplay>{codeRows}</TextDisplay>
      {topInvitersLines && (
        <>
          <Separator spacing={SeparatorSpacingSize.Small} />
          <TextDisplay>{`**${t('invites.topInviters')}**\n${topInvitersLines}`}</TextDisplay>
        </>
      )}
    </Container>,
  );
}
