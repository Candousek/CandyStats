import type { MetricDelta } from '@candystats/shared';

export function KpiCard({
  label,
  value,
  sub,
  delta,
  prevLabel,
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: MetricDelta | null;
  prevLabel?: string;
}) {
  let deltaText: string | null = null;
  let deltaColor = 'var(--text-muted)';

  if (delta) {
    if (delta.percent === null) {
      deltaText = `+${delta.current.toLocaleString('en-US')}`;
      deltaColor = 'var(--accent-voice)';
    } else if (delta.percent > 0) {
      deltaText = `+${delta.percent.toFixed(1)}%`;
      deltaColor = 'var(--accent-voice)';
    } else if (delta.percent < 0) {
      deltaText = `${delta.percent.toFixed(1)}%`;
      deltaColor = 'var(--accent-danger)';
    } else {
      deltaText = '0.0%';
      deltaColor = 'var(--text-muted)';
    }
  }

  return (
    <div className="card card-padded">
      <div className="row-between" style={{ gap: '0.4rem' }}>
        <div
          className="muted"
          style={{
            fontSize: '0.72rem',
            fontWeight: 500,
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          {label}
        </div>
        {deltaText !== null && delta && (
          <span
            className="mono"
            title={`${prevLabel ?? 'Previous'}: ${delta.previous.toLocaleString('en-US')}`}
            style={{
              fontSize: '0.72rem',
              fontWeight: 600,
              color: deltaColor,
            }}
          >
            {deltaText}
          </span>
        )}
      </div>
      <div
        className="mono"
        style={{
          fontSize: '1.55rem',
          fontWeight: 600,
          letterSpacing: '-0.02em',
          marginTop: '0.25rem',
        }}
      >
        {value}
      </div>
      {sub && (
        <div className="muted mono" style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
          {sub}
        </div>
      )}
    </div>
  );
}
