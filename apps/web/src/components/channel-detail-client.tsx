'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import {
  formatMinutes,
  type LeaderboardSortBy,
  type Locale,
  type TimeRange,
} from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import type { ChannelDetailPayload } from '@/lib/rbac';
import { ActivityChart } from './activity-chart';
import { ActivityHeatmap } from './activity-heatmap';
import { GuildIcon } from './guild-icon';
import { KpiCard } from './kpi-card';
import { LeaderboardTable } from './leaderboard-table';
import { TopEmojisCard } from './top-emojis-card';

const RANGES: readonly TimeRange[] = ['7d', '30d', '90d', '1y', 'all'];

export function ChannelDetailClient({
  initialPayload,
  locale,
  dict,
}: {
  initialPayload: ChannelDetailPayload;
  locale: Locale;
  dict: WebDictionary;
}) {
  const [payload, setPayload] = useState<ChannelDetailPayload>(initialPayload);
  const [tab, setTab] = useState<'channel' | 'personal'>(
    initialPayload.role === 'admin' ? 'channel' : 'personal',
  );
  const [loading, setLoading] = useState(false);

  const refreshChannel = async (params: {
    range?: TimeRange;
    sortBy?: LeaderboardSortBy;
  }) => {
    const nextRange = params.range ?? payload.range;
    const nextSort = params.sortBy ?? payload.sortBy;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range: nextRange, sortBy: nextSort });
      const res = await fetch(
        `/api/guilds/${encodeURIComponent(payload.guild.id)}/channels/${encodeURIComponent(payload.channel.id)}/stats?${qs.toString()}`,
      );
      if (res.ok) {
        setPayload((await res.json()) as ChannelDetailPayload);
      }
    } finally {
      setLoading(false);
    }
  };

  const isVoice = payload.channel.type === 2 || payload.channel.type === 13;
  const channelLabel = isVoice ? `🔊 ${payload.channel.name}` : `#${payload.channel.name}`;
  const activeTab = payload.role === 'admin' ? tab : 'personal';
  const server = payload.server;
  const personal = payload.personal.stats;

  return (
    <main className="container stack-lg" style={{ paddingBlock: '1.5rem 3rem' }}>
      <div className="row-between">
        <div className="stack-sm">
          <Link
            href={`/dashboard/${payload.guild.id}?range=${payload.range}`}
            className="muted row-gap"
            style={{ fontSize: '0.8rem', width: 'fit-content' }}
          >
            <ArrowLeft size={14} />
            <GuildIcon
              guildId={payload.guild.id}
              name={payload.guild.name}
              icon={payload.guild.icon}
              size={18}
            />
            <span>{payload.guild.name}</span>
          </Link>

          <div className="row-gap" style={{ gap: '0.6rem' }}>
            <h1 className="mono" style={{ margin: 0, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>
              {channelLabel}
            </h1>
            <span className="badge mono">
              {isVoice
                ? dict.dashboard.detail.voiceChannelBadge
                : dict.dashboard.detail.textChannelBadge}
            </span>
            {payload.channel.deleted && (
              <span className="badge mono" style={{ color: 'var(--accent-danger)' }}>
                {dict.dashboard.detail.deletedTag}
              </span>
            )}
            {loading && (
              <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                ...
              </span>
            )}
          </div>
        </div>

        <div className="row-gap">
          {payload.role === 'admin' && (
            <div className="segmented" role="tablist" aria-label="Channel view mode">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'channel'}
                className="segmented-item"
                data-active={activeTab === 'channel'}
                onClick={() => setTab('channel')}
              >
                {dict.dashboard.detail.tabChannel}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'personal'}
                className="segmented-item"
                data-active={activeTab === 'personal'}
                onClick={() => setTab('personal')}
              >
                {dict.dashboard.detail.tabPersonalChannel}
              </button>
            </div>
          )}

          <div className="segmented" role="group" aria-label="Time range">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                className="segmented-item mono"
                data-active={payload.range === r}
                disabled={loading}
                onClick={() => refreshChannel({ range: r })}
              >
                {dict.dashboard.ranges[r]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {payload.role === 'member' && (
        <div
          className="card card-padded muted"
          style={{ fontSize: '0.82rem', background: 'var(--surface-subtle)' }}
        >
          {dict.dashboard.detail.memberChannelNotice}
        </div>
      )}

      {activeTab === 'channel' && server ? (
        <div className="stack-lg">
          <section className="kpi-grid">
            <KpiCard
              label={dict.dashboard.kpi.messages}
              value={server.details.totalMessages.toLocaleString('en-US')}
              sub={`${server.details.shareOfGuildMessages}% ${dict.dashboard.detail.shareOfServer} · ${server.details.avgMessagesPerDay}${dict.dashboard.kpi.dailyAvg}`}
              delta={server.deltas?.messages}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.voiceTime}
              value={formatMinutes(server.details.totalVoiceMinutes)}
              sub={`${server.details.shareOfGuildVoice}% ${dict.dashboard.detail.shareOfServer} · ${formatMinutes(server.details.avgVoiceMinutesPerDay)}${dict.dashboard.kpi.dailyAvg}`}
              delta={server.deltas?.voiceMinutes}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.activeUsers}
              value={server.details.activeUsers.toLocaleString('en-US')}
              sub={`${server.details.totalReactions.toLocaleString('en-US')} / ${server.details.totalAttachments.toLocaleString('en-US')} ${dict.dashboard.kpi.reactionsFiles}`}
              delta={server.deltas?.activeUsers}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.reactions}
              value={server.details.totalReactions.toLocaleString('en-US')}
              sub={`${server.details.totalAttachments.toLocaleString('en-US')} ${dict.dashboard.detail.attachmentsShared.toLowerCase()} · ${server.details.totalMessages > 0 ? (server.details.totalWords / server.details.totalMessages).toFixed(1) : '0.0'} ${dict.dashboard.kpi.wordsAvg}`}
              delta={server.deltas?.reactions}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
          </section>

          <ActivityChart
            title={dict.dashboard.charts.activityTitle}
            data={server.series}
            dict={dict}
          />

          <ActivityHeatmap
            title={dict.dashboard.detail.channelHeatmapTitle}
            cells={server.heatmap}
            locale={locale}
            dict={dict}
          />

          <LeaderboardTable
            guildId={payload.guild.id}
            range={payload.range}
            title={dict.dashboard.detail.topContributors}
            entries={server.topUsers.entries}
            sortBy={payload.sortBy}
            onSortChange={(next) => refreshChannel({ sortBy: next })}
            dict={dict}
          />

          <TopEmojisCard
            title={dict.dashboard.emojis.channelTitle}
            emojis={server.topEmojis}
            showUsers
            dict={dict}
          />
        </div>
      ) : !personal ? (
        <div className="card card-padded muted" style={{ fontSize: '0.88rem' }}>
          {dict.dashboard.noPersonalStats}
        </div>
      ) : (
        <div className="stack-lg">
          <section className="kpi-grid">
            <KpiCard
              label={dict.dashboard.kpi.messages}
              value={personal.messageCount.toLocaleString('en-US')}
              sub={`${personal.messageCount > 0 ? (personal.wordCount / personal.messageCount).toFixed(1) : '0.0'} ${dict.dashboard.kpi.wordsAvg}`}
            />
            <KpiCard
              label={dict.dashboard.kpi.voiceTime}
              value={formatMinutes(personal.voiceMinutes)}
              sub={`${personal.activeDays} ${dict.dashboard.kpi.activeDays}`}
            />
            <KpiCard
              label={dict.dashboard.detail.reactionsGiven}
              value={personal.reactionCount.toLocaleString('en-US')}
            />
            <KpiCard
              label={dict.dashboard.detail.attachmentsShared}
              value={personal.attachmentCount.toLocaleString('en-US')}
            />
          </section>

          <ActivityChart
            title={dict.dashboard.charts.activityTitle}
            data={payload.personal.series}
            dict={dict}
          />
        </div>
      )}
    </main>
  );
}
