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
import type { DashboardPayload } from '@/lib/rbac';
import { ActivityChart } from './activity-chart';
import { ActivityHeatmap } from './activity-heatmap';
import { ChannelChart } from './channel-chart';
import { ExportButtons } from './export-buttons';
import { GuildIcon } from './guild-icon';
import { InvitesPanel } from './invites-panel';
import { KpiCard } from './kpi-card';
import { LeaderboardTable } from './leaderboard-table';
import { MemberGrowthChart } from './member-growth-chart';
import { SettingsPanel } from './settings-panel';
import { TopEmojisCard } from './top-emojis-card';

const RANGES: readonly TimeRange[] = ['7d', '30d', '90d', '1y', 'all'];

export function GuildDashboardClient({
  initialPayload,
  locale,
  dict,
}: {
  initialPayload: DashboardPayload;
  locale: Locale;
  dict: WebDictionary;
}) {
  const [payload, setPayload] = useState<DashboardPayload>(initialPayload);
  const [tab, setTab] = useState<'server' | 'personal' | 'settings'>(
    initialPayload.role === 'admin' ? 'server' : 'personal',
  );
  const [loading, setLoading] = useState(false);

  const refreshStats = async (params: {
    range?: TimeRange;
    sortBy?: LeaderboardSortBy;
    channelType?: 'all' | 'text' | 'voice';
  }) => {
    const nextRange = params.range ?? payload.range;
    const nextSort = params.sortBy ?? payload.sortBy;
    const nextChannelType = params.channelType ?? payload.channelType;

    setLoading(true);
    try {
      const qs = new URLSearchParams({
        range: nextRange,
        sortBy: nextSort,
        channelType: nextChannelType,
      });
      const res = await fetch(
        `/api/guilds/${encodeURIComponent(payload.guild.id)}/stats?${qs.toString()}`,
      );
      if (res.ok) {
        const updated = (await res.json()) as DashboardPayload;
        setPayload(updated);
      }
    } finally {
      setLoading(false);
    }
  };

  const personal = payload.personal.stats;
  const server = payload.server;
  const activeTab = payload.role === 'admin' ? tab : 'personal';

  return (
    <main className="container stack-lg" style={{ paddingBlock: '1.5rem 3rem' }}>
      <div className="row-between">
        <div className="stack-sm">
          <Link
            href="/dashboard"
            className="muted row-gap"
            style={{ fontSize: '0.8rem', width: 'fit-content' }}
          >
            <ArrowLeft size={14} />
            <span>{dict.dashboard.backToServers}</span>
          </Link>
          <div className="row-gap" style={{ gap: '0.65rem' }}>
            <GuildIcon
              guildId={payload.guild.id}
              name={payload.guild.name}
              icon={payload.guild.icon}
              size={32}
            />
            <h1 style={{ margin: 0, fontSize: '1.45rem', letterSpacing: '-0.02em' }}>
              {payload.guild.name}
            </h1>
            <span
              className={`badge mono ${payload.role === 'admin' ? 'badge-admin' : 'badge-member'}`}
            >
              {payload.role === 'admin' ? dict.nav.adminRole : dict.nav.memberRole}
            </span>
            {loading && (
              <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                ...
              </span>
            )}
          </div>
        </div>

        <div className="row-gap">
          {payload.role === 'admin' && (
            <div className="segmented" role="tablist" aria-label="View mode">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'server'}
                className="segmented-item"
                data-active={activeTab === 'server'}
                onClick={() => setTab('server')}
              >
                {dict.dashboard.tabServer}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'personal'}
                className="segmented-item"
                data-active={activeTab === 'personal'}
                onClick={() => setTab('personal')}
              >
                {dict.dashboard.tabPersonal}
              </button>
              {payload.settingsPayload && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'settings'}
                  className="segmented-item"
                  data-active={activeTab === 'settings'}
                  onClick={() => setTab('settings')}
                >
                  {dict.dashboard.tabSettings}
                </button>
              )}
            </div>
          )}

          {activeTab !== 'settings' && (
            <div className="segmented" role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="segmented-item mono"
                  data-active={payload.range === r}
                  disabled={loading}
                  onClick={() => refreshStats({ range: r })}
                >
                  {dict.dashboard.ranges[r]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {payload.role === 'member' && (
        <div
          className="card card-padded muted"
          style={{ fontSize: '0.82rem', background: 'var(--surface-subtle)' }}
        >
          {dict.dashboard.memberNotice}
        </div>
      )}

      {activeTab === 'settings' && payload.role === 'admin' && payload.settingsPayload ? (
        <SettingsPanel
          guildId={payload.guild.id}
          initialData={payload.settingsPayload}
          dict={dict}
          onSaved={(updated) =>
            setPayload((prev) => ({
              ...prev,
              guild: { ...prev.guild, locale: updated.settings.locale },
              settingsPayload: updated,
            }))
          }
        />
      ) : activeTab === 'server' && server ? (
        <div className="stack-lg">
          <section className="kpi-grid-5">
            <KpiCard
              label={dict.dashboard.kpi.messages}
              value={server.overview.totalMessages.toLocaleString('en-US')}
              sub={`${server.overview.avgMessagesPerDay} ${dict.dashboard.kpi.dailyAvg}`}
              delta={server.deltas?.messages}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.voiceTime}
              value={formatMinutes(server.overview.totalVoiceMinutes)}
              sub={`${formatMinutes(server.overview.avgVoiceMinutesPerDay)} ${dict.dashboard.kpi.dailyAvg}`}
              delta={server.deltas?.voiceMinutes}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.reactions}
              value={server.overview.totalReactions.toLocaleString('en-US')}
              sub={`${server.overview.totalAttachments.toLocaleString('en-US')} ${dict.dashboard.detail.attachmentsShared.toLowerCase()}`}
              delta={server.deltas?.reactions}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.activeUsers}
              value={server.overview.activeUsers.toLocaleString('en-US')}
              sub={`${server.overview.totalWords.toLocaleString('en-US')} words`}
              delta={server.deltas?.activeUsers}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.activeChannels}
              value={server.overview.activeChannels.toLocaleString('en-US')}
              delta={server.deltas?.activeChannels}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
          </section>

          <div className="row-between">
            <div className="row-gap">
              <ExportButtons
                guildId={payload.guild.id}
                dataset="activity"
                range={payload.range}
                csvLabel={dict.dashboard.export.activityCsv}
                jsonLabel={dict.dashboard.export.activityJson}
              />
              <ExportButtons
                guildId={payload.guild.id}
                dataset="channels"
                range={payload.range}
                channelType={payload.channelType}
                csvLabel={dict.dashboard.export.channelsCsv}
                jsonLabel={dict.dashboard.export.channelsJson}
              />
              <ExportButtons
                guildId={payload.guild.id}
                dataset="leaderboard"
                range={payload.range}
                sortBy={payload.sortBy}
                csvLabel={dict.dashboard.export.leaderboardCsv}
                jsonLabel={dict.dashboard.export.leaderboardJson}
              />
            </div>
          </div>

          <ActivityChart
            title={dict.dashboard.charts.activityTitle}
            data={server.series}
            dict={dict}
          />

          <div className="two-col-grid">
            <ChannelChart
              guildId={payload.guild.id}
              range={payload.range}
              title={dict.dashboard.charts.channelsTitle}
              channels={server.channels}
              channelType={payload.channelType}
              onChannelTypeChange={(next) => refreshStats({ channelType: next })}
              dict={dict}
            />
            <MemberGrowthChart data={server.growth} dict={dict} />
          </div>

          <ActivityHeatmap cells={server.heatmap} locale={locale} dict={dict} />

          <LeaderboardTable
            guildId={payload.guild.id}
            range={payload.range}
            entries={server.leaderboard.entries}
            sortBy={payload.sortBy}
            onSortChange={(next) => refreshStats({ sortBy: next })}
            dict={dict}
          />

          <InvitesPanel
            guildId={payload.guild.id}
            range={payload.range}
            summary={server.invites}
            dict={dict}
          />

          <TopEmojisCard
            title={dict.dashboard.emojis.title}
            emojis={server.topEmojis}
            showUsers
            dict={dict}
          />

          <footer
            className="card card-padded row-between muted mono"
            style={{ fontSize: '0.76rem' }}
          >
            <span>
              {dict.dashboard.retention.title}: {dict.dashboard.retention.policySummary}
            </span>
            <span>
              {dict.dashboard.retention.lastCompaction}:{' '}
              {server.compactionRuns[0]
                ? new Date(server.compactionRuns[0].ranAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'
                : dict.dashboard.retention.neverRan}
            </span>
          </footer>
        </div>
      ) : !personal ? (
        <div className="card card-padded muted" style={{ fontSize: '0.88rem' }}>
          {dict.dashboard.noPersonalStats}
        </div>
      ) : (
        <div className="stack-lg">
          <section className="kpi-grid-5">
            <KpiCard
              label={dict.dashboard.kpi.messages}
              value={personal.messageCount.toLocaleString('en-US')}
              sub={`${personal.messageCount > 0 ? (personal.wordCount / personal.messageCount).toFixed(1) : '0.0'} ${dict.dashboard.kpi.wordsAvg}`}
              delta={payload.personal.deltas?.messages}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.voiceTime}
              value={formatMinutes(personal.voiceMinutes)}
              sub={`${personal.voiceSessionCount} ${dict.dashboard.kpi.sessions}`}
              delta={payload.personal.deltas?.voiceMinutes}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.reactions}
              value={personal.reactionGivenCount.toLocaleString('en-US')}
              sub={`${personal.attachmentCount.toLocaleString('en-US')} ${dict.dashboard.detail.attachmentsShared.toLowerCase()}`}
              delta={payload.personal.deltas?.reactions}
              prevLabel={dict.dashboard.deltas.previousValue}
            />
            <KpiCard
              label={dict.dashboard.kpi.rank}
              value={personal.messageRank ? `#${personal.messageRank}` : '—'}
              sub={`Voice ${personal.voiceRank ? `#${personal.voiceRank}` : '—'} / ${personal.totalRankedUsers}`}
            />
            <KpiCard
              label={dict.dashboard.kpi.streak}
              value={`${personal.currentStreak}d`}
              sub={`${dict.dashboard.kpi.bestStreak} ${personal.longestStreak}d · ${personal.activeDays} ${dict.dashboard.kpi.activeDays}`}
            />
          </section>

          <div className="row-between">
            <ExportButtons
              guildId={payload.guild.id}
              dataset="personal"
              range={payload.range}
              csvLabel={dict.dashboard.export.personalCsv}
              jsonLabel={dict.dashboard.export.personalJson}
            />
          </div>

          <ActivityChart
            title={dict.dashboard.charts.activityTitle}
            data={payload.personal.series}
            dict={dict}
          />

          <div className="two-col-grid">
            {personal.favoriteTextChannel ? (
              <Link
                href={`/dashboard/${payload.guild.id}/channels/${personal.favoriteTextChannel.channelId}?range=${payload.range}`}
                className="card card-padded stack-sm clickable-card"
              >
                <div className="card-title">{dict.dashboard.personal.favoriteText}</div>
                <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                  #{personal.favoriteTextChannel.name}
                </div>
                <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                  {personal.favoriteTextChannel.messageCount.toLocaleString('en-US')}{' '}
                  {dict.dashboard.charts.messagesLabel.toLowerCase()}
                </div>
              </Link>
            ) : (
              <div className="card card-padded stack-sm">
                <div className="card-title">{dict.dashboard.personal.favoriteText}</div>
                <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                  {dict.dashboard.personal.none}
                </div>
              </div>
            )}

            {personal.favoriteVoiceChannel ? (
              <Link
                href={`/dashboard/${payload.guild.id}/channels/${personal.favoriteVoiceChannel.channelId}?range=${payload.range}`}
                className="card card-padded stack-sm clickable-card"
              >
                <div className="card-title">{dict.dashboard.personal.favoriteVoice}</div>
                <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                  {personal.favoriteVoiceChannel.name}
                </div>
                <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                  {formatMinutes(personal.favoriteVoiceChannel.voiceMinutes)}
                </div>
              </Link>
            ) : (
              <div className="card card-padded stack-sm">
                <div className="card-title">{dict.dashboard.personal.favoriteVoice}</div>
                <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
                  {dict.dashboard.personal.none}
                </div>
              </div>
            )}
          </div>

          <ChannelChart
            guildId={payload.guild.id}
            range={payload.range}
            title={dict.dashboard.personal.myChannelsTitle}
            channels={payload.personal.topChannels}
            channelType="all"
            showFilter={false}
            dict={dict}
          />

          <TopEmojisCard
            title={dict.dashboard.emojis.personalTitle}
            emojis={payload.personal.topEmojis}
            dict={dict}
          />
        </div>
      )}
    </main>
  );
}
