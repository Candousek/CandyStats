'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  formatMinutes,
  type LeaderboardEntry,
  type LeaderboardSortBy,
  type TimeRange,
} from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import { UserAvatar } from './guild-icon';

export function LeaderboardTable({
  guildId,
  range,
  title,
  entries,
  sortBy,
  onSortChange,
  dict,
  clickableUsers = true,
}: {
  guildId: string;
  range: TimeRange;
  title?: string;
  entries: LeaderboardEntry[];
  sortBy: LeaderboardSortBy;
  onSortChange: (next: LeaderboardSortBy) => void;
  dict: WebDictionary;
  clickableUsers?: boolean;
}) {
  const [query, setQuery] = useState('');
  const heading = title ?? dict.dashboard.leaderboard.title;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.username.toLowerCase().includes(q) ||
        (e.globalName?.toLowerCase().includes(q) ?? false),
    );
  }, [entries, query]);

  return (
    <section className="card card-padded stack-md">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 className="card-title">{heading}</h2>
        <div className="row-gap">
          <input
            type="search"
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.dashboard.leaderboard.searchPlaceholder}
            aria-label={dict.dashboard.leaderboard.searchPlaceholder}
          />
          <div className="segmented" role="group" aria-label={heading}>
            <button
              type="button"
              className="segmented-item"
              data-active={sortBy === 'messages'}
              onClick={() => onSortChange('messages')}
            >
              {dict.dashboard.leaderboard.sortMessages}
            </button>
            <button
              type="button"
              className="segmented-item"
              data-active={sortBy === 'voice'}
              onClick={() => onSortChange('voice')}
            >
              {dict.dashboard.leaderboard.sortVoice}
            </button>
            <button
              type="button"
              className="segmented-item"
              data-active={sortBy === 'reactions'}
              onClick={() => onSortChange('reactions')}
            >
              {dict.dashboard.leaderboard.sortReactions}
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="muted" style={{ padding: '2rem 0', textAlign: 'center', fontSize: '0.84rem' }}>
          {dict.dashboard.leaderboard.empty}
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={heading}
          className="table-wrapper"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.dashboard.leaderboard.colRank}</th>
                <th>{dict.dashboard.leaderboard.colUser}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colMessages}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colVoice}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colReactions}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colActiveDays}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colStreak}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => {
                const displayName = entry.globalName ?? entry.username;
                const inner = (
                  <>
                    <UserAvatar
                      userId={entry.userId}
                      name={displayName}
                      avatar={entry.avatar}
                      size={22}
                    />
                    <span>{displayName}</span>
                    {entry.globalName && (
                      <span className="muted mono" style={{ fontSize: '0.75rem' }}>
                        @{entry.username}
                      </span>
                    )}
                  </>
                );

                return (
                  <tr key={entry.userId}>
                    <td className="mono muted">#{String(entry.rank).padStart(2, '0')}</td>
                    <th scope="row">
                      {clickableUsers ? (
                        <Link
                          href={`/dashboard/${guildId}/users/${entry.userId}?range=${encodeURIComponent(range)}`}
                          className="row-link"
                        >
                          {inner}
                        </Link>
                      ) : (
                        <span className="row-gap">{inner}</span>
                      )}
                    </th>
                    <td className="num-cell mono">{entry.messageCount.toLocaleString('en-US')}</td>
                    <td className="num-cell mono">{formatMinutes(entry.voiceMinutes)}</td>
                    <td className="num-cell mono">{entry.reactionCount.toLocaleString('en-US')}</td>
                    <td className="num-cell mono">{entry.activeDays}</td>
                    <td className="num-cell mono">
                      {entry.currentStreak}d / {entry.longestStreak}d
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
