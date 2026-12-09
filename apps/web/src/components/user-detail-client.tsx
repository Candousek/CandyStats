'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatMinutes, type TimeRange } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import type { UserDetailPayload } from '@/lib/rbac';
import { ActivityChart } from './activity-chart';
import { ChannelChart } from './channel-chart';
import { GuildIcon, UserAvatar } from './guild-icon';
import { KpiCard } from './kpi-card';
import { TopEmojisCard } from './top-emojis-card';

const RANGES: readonly TimeRange[] = ['7d', '30d', '90d', '1y', 'all'];

function formatTimestamp(ts: number | null, fallback: string): string {
  if (!ts) return fallback;
  return `${new Date(ts).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function UserDetailClient({
  initialPayload,
  dict,
}: {
  initialPayload: UserDetailPayload;
  dict: WebDictionary;
}) {
  const [payload, setPayload] = useState<UserDetailPayload>(initialPayload);
  const [loading, setLoading] = useState(false);

  const changeRange = async (range: TimeRange) => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/guilds/${encodeURIComponent(payload.guild.id)}/users/${encodeURIComponent(payload.userStats.userId)}/stats?range=${range}`,
      );
      if (res.ok) {
        setPayload((await res.json()) as UserDetailPayload);
      }
    } finally {
      setLoading(false);
    }
  };

  const u = payload.userStats;
  const displayName = u.globalName ?? u.username;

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

          <div className="row-gap" style={{ gap: '0.75rem' }}>
            <UserAvatar userId={u.userId} name={displayName} avatar={u.avatar} size={40} />
            <div>
              <h1 style={{ margin: 0, fontSize: '1.4rem', letterSpacing: '-0.02em' }}>
                {displayName}
              </h1>
              <div className="muted mono" style={{ fontSize: '0.78rem' }}>
                @{u.username}
              </div>
            </div>
            {loading && (
              <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                ...
              </span>
            )}
          </div>
        </div>

        <div className="segmented" role="group" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              className="segmented-item mono"
              data-active={payload.range === r}
              disabled={loading}
              onClick={() => changeRange(r)}
            >
              {dict.dashboard.ranges[r]}
            </button>
          ))}
        </div>
      </div>

      <section className="kpi-grid-5">
        <KpiCard
          label={dict.dashboard.kpi.messages}
          value={u.messageCount.toLocaleString('en-US')}
          sub={`${u.messageCount > 0 ? (u.wordCount / u.messageCount).toFixed(1) : '0.0'} ${dict.dashboard.kpi.wordsAvg}`}
          delta={payload.deltas?.messages}
          prevLabel={dict.dashboard.deltas.previousValue}
        />
        <KpiCard
          label={dict.dashboard.kpi.voiceTime}
          value={formatMinutes(u.voiceMinutes)}
          sub={`${u.voiceSessionCount} ${dict.dashboard.kpi.sessions}`}
          delta={payload.deltas?.voiceMinutes}
          prevLabel={dict.dashboard.deltas.previousValue}
        />
        <KpiCard
          label={dict.dashboard.kpi.reactions}
          value={u.reactionGivenCount.toLocaleString('en-US')}
          sub={`${u.attachmentCount.toLocaleString('en-US')} ${dict.dashboard.detail.attachmentsShared.toLowerCase()}`}
          delta={payload.deltas?.reactions}
          prevLabel={dict.dashboard.deltas.previousValue}
        />
        <KpiCard
          label={dict.dashboard.kpi.rank}
          value={u.messageRank ? `#${u.messageRank}` : '—'}
          sub={`Voice ${u.voiceRank ? `#${u.voiceRank}` : '—'} / ${u.totalRankedUsers}`}
        />
        <KpiCard
          label={dict.dashboard.kpi.streak}
          value={`${u.currentStreak}d`}
          sub={`${dict.dashboard.kpi.bestStreak} ${u.longestStreak}d · ${u.activeDays} ${dict.dashboard.kpi.activeDays}`}
        />
      </section>

      <div className="two-col-grid">
        <div className="card card-padded row-between mono" style={{ fontSize: '0.82rem' }}>
          <span className="muted">
            {dict.dashboard.detail.reactionsGiven}:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {u.reactionGivenCount.toLocaleString('en-US')}
            </strong>
          </span>
          <span className="muted">
            {dict.dashboard.detail.attachmentsShared}:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {u.attachmentCount.toLocaleString('en-US')}
            </strong>
          </span>
        </div>
        <div className="card card-padded row-between mono" style={{ fontSize: '0.82rem' }}>
          <span className="muted">
            {dict.dashboard.detail.lastMessage}:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {formatTimestamp(u.lastMessageAt, dict.dashboard.detail.never)}
            </strong>
          </span>
          <span className="muted">
            {dict.dashboard.detail.lastVoice}:{' '}
            <strong style={{ color: 'var(--text)' }}>
              {formatTimestamp(u.lastVoiceAt, dict.dashboard.detail.never)}
            </strong>
          </span>
        </div>
      </div>

      <ActivityChart
        title={dict.dashboard.charts.activityTitle}
        data={payload.series}
        dict={dict}
      />

      <div className="two-col-grid">
        {u.favoriteTextChannel ? (
          <Link
            href={`/dashboard/${payload.guild.id}/channels/${u.favoriteTextChannel.channelId}?range=${payload.range}`}
            className="card card-padded stack-sm clickable-card"
          >
            <div className="card-title">{dict.dashboard.personal.favoriteText}</div>
            <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              #{u.favoriteTextChannel.name}
            </div>
            <div className="muted mono" style={{ fontSize: '0.78rem' }}>
              {u.favoriteTextChannel.messageCount.toLocaleString('en-US')}{' '}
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

        {u.favoriteVoiceChannel ? (
          <Link
            href={`/dashboard/${payload.guild.id}/channels/${u.favoriteVoiceChannel.channelId}?range=${payload.range}`}
            className="card card-padded stack-sm clickable-card"
          >
            <div className="card-title">{dict.dashboard.personal.favoriteVoice}</div>
            <div className="mono" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              {u.favoriteVoiceChannel.name}
            </div>
            <div className="muted mono" style={{ fontSize: '0.78rem' }}>
              {formatMinutes(u.favoriteVoiceChannel.voiceMinutes)}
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
        title={dict.dashboard.detail.userChannelsTitle}
        channels={payload.topChannels}
        channelType="all"
        showFilter={false}
        dict={dict}
      />

      <TopEmojisCard
        title={dict.dashboard.emojis.personalTitle}
        emojis={payload.topEmojis}
        dict={dict}
      />
    </main>
  );
}
