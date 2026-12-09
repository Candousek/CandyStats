export function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="card card-padded">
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
