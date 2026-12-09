'use client';

import type { TopEmojiEntry } from '@candystats/shared';
import { resolveEmojiUrl } from '@/lib/discord-assets';
import type { WebDictionary } from '@/lib/i18n';

export function TopEmojisCard({
  title,
  emojis,
  showUsers = false,
  dict,
}: {
  title: string;
  emojis: TopEmojiEntry[];
  showUsers?: boolean;
  dict: WebDictionary;
}) {
  const t = dict.dashboard.emojis;

  return (
    <section className="card card-padded stack-md">
      <div className="row-between">
        <h2 className="card-title">{title}</h2>
      </div>

      {emojis.length === 0 ? (
        <div className="muted" style={{ fontSize: '0.84rem' }}>
          {t.empty}
        </div>
      ) : (
        <div className="emoji-grid">
          {emojis.map((entry) => {
            const customUrl = resolveEmojiUrl(entry.emojiId, entry.animated);
            const label = entry.emojiId ? `:${entry.emojiName}:` : entry.emojiName;

            return (
              <div key={entry.emojiKey} className="emoji-row">
                <span className="muted mono" style={{ fontSize: '0.75rem', width: '1.75rem' }}>
                  #{entry.rank}
                </span>

                {customUrl ? (
                  <img
                    src={customUrl}
                    alt={label}
                    width={22}
                    height={22}
                    style={{ borderRadius: 4, objectFit: 'contain', flexShrink: 0 }}
                  />
                ) : (
                  <span className="emoji-glyph" aria-hidden="true">
                    {entry.emojiName}
                  </span>
                )}

                <span
                  className={entry.emojiId ? 'mono' : undefined}
                  style={{
                    fontSize: '0.82rem',
                    fontWeight: 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    minWidth: 0,
                  }}
                >
                  {entry.emojiId ? label : ''}
                </span>

                <div
                  className="row-gap"
                  style={{ marginLeft: 'auto', flexShrink: 0, gap: '0.55rem' }}
                >
                  <div className="progress-track" style={{ marginRight: 0 }}>
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, entry.sharePercent)}%`,
                        background: 'var(--accent-warn)',
                      }}
                    />
                  </div>
                  <span className="mono" style={{ fontSize: '0.82rem', minWidth: '3rem', textAlign: 'right' }}>
                    {entry.count.toLocaleString('en-US')}
                  </span>
                  <span className="muted mono" style={{ fontSize: '0.74rem', minWidth: '3.1rem', textAlign: 'right' }}>
                    {entry.sharePercent}%
                  </span>
                  {showUsers && (
                    <span className="muted mono" style={{ fontSize: '0.72rem' }}>
                      · {entry.uniqueUsers} {t.users}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
