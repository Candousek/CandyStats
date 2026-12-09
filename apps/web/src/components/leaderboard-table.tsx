'use client';

import { useMemo, useState } from 'react';
import { formatMinutes, type LeaderboardEntry } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

export function LeaderboardTable({
  entries,
  sortBy,
  onSortChange,
  dict,
}: {
  entries: LeaderboardEntry[];
  sortBy: 'messages' | 'voice';
  onSortChange: (next: 'messages' | 'voice') => void;
  dict: WebDictionary;
}) {
  const [query, setQuery] = useState('');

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
        <h2 className="card-title">{dict.dashboard.leaderboard.title}</h2>
        <div className="row-gap">
          <input
            type="search"
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.dashboard.leaderboard.searchPlaceholder}
            aria-label={dict.dashboard.leaderboard.searchPlaceholder}
          />
          <div className="segmented" role="group" aria-label={dict.dashboard.leaderboard.title}>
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
          aria-label={dict.dashboard.leaderboard.title}
          className="table-wrapper"
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.dashboard.leaderboard.colRank}</th>
                <th>{dict.dashboard.leaderboard.colUser}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colMessages}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colVoice}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colActiveDays}</th>
                <th className="num-cell">{dict.dashboard.leaderboard.colStreak}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((entry) => (
                <tr key={entry.userId}>
                  <td className="mono muted">#{String(entry.rank).padStart(2, '0')}</td>
                  <th scope="row">
                    <span>{entry.globalName ?? entry.username}</span>
                    {entry.globalName && (
                      <span className="muted mono" style={{ marginLeft: '0.4rem', fontSize: '0.75rem' }}>
                        @{entry.username}
                      </span>
                    )}
                  </th>
                  <td className="num-cell mono">{entry.messageCount.toLocaleString('en-US')}</td>
                  <td className="num-cell mono">{formatMinutes(entry.voiceMinutes)}</td>
                  <td className="num-cell mono">{entry.activeDays}</td>
                  <td className="num-cell mono">
                    {entry.currentStreak}d / {entry.longestStreak}d
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
