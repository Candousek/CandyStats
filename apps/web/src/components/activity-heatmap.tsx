import type { HeatmapCell, Locale } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

const DAY_LABELS: Record<Locale, string[]> = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  cs: ['Ne', 'Po', 'Út', 'St', 'Čt', 'Pá', 'So'],
};

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function ActivityHeatmap({
  cells,
  locale,
  dict,
  title,
}: {
  cells: HeatmapCell[];
  locale: Locale;
  dict: WebDictionary;
  title?: string;
}) {
  const byKey = new Map(cells.map((c) => [`${c.dayOfWeek}:${c.hour}`, c]));
  const intensities = cells.map((c) => c.messages + Math.round(c.voiceMinutes / 5));
  const maxIntensity = Math.max(1, ...intensities);
  const labels = DAY_LABELS[locale];

  return (
    <section className="card card-padded">
      <div className="card-header">
        <div>
          <h2 className="card-title">{title ?? dict.dashboard.charts.heatmapTitle}</h2>
          <p className="card-subtitle">{dict.dashboard.charts.heatmapSubtitle}</p>
        </div>
      </div>

      <div className="heatmap-scroll">
        <div className="heatmap-grid">
          <div />
          {Array.from({ length: 24 }, (_, hour) => (
            <div
              key={hour}
              className="mono muted"
              style={{ fontSize: '0.66rem', textAlign: 'center' }}
            >
              {hour % 3 === 0 ? String(hour).padStart(2, '0') : ''}
            </div>
          ))}

          {DAY_ORDER.map((dow) => (
            <div key={dow} style={{ display: 'contents' }}>
              <div className="mono muted" style={{ fontSize: '0.72rem' }}>
                {labels[dow]}
              </div>
              {Array.from({ length: 24 }, (_, hour) => {
                const cell = byKey.get(`${dow}:${hour}`);
                const msgs = cell?.messages ?? 0;
                const voice = cell?.voiceMinutes ?? 0;
                const score = msgs + Math.round(voice / 5);
                const ratio = score / maxIntensity;

                let bg = 'var(--surface-subtle)';
                if (score > 0) {
                  if (ratio > 0.75) bg = 'color-mix(in srgb, var(--accent-msg) 85%, transparent)';
                  else if (ratio > 0.5) bg = 'color-mix(in srgb, var(--accent-msg) 62%, transparent)';
                  else if (ratio > 0.25) bg = 'color-mix(in srgb, var(--accent-msg) 40%, transparent)';
                  else bg = 'color-mix(in srgb, var(--accent-msg) 20%, transparent)';
                }

                const title = `${labels[dow]} ${String(hour).padStart(2, '0')}:00 UTC — ${msgs} msgs, ${voice}m voice`;

                return (
                  <div
                    key={`${dow}-${hour}`}
                    className="heatmap-cell"
                    title={title}
                    aria-label={title}
                    style={{ backgroundColor: bg }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
