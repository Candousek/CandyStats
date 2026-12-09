'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MemberGrowthPoint } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

export function MemberGrowthChart({
  data,
  dict,
}: {
  data: MemberGrowthPoint[];
  dict: WebDictionary;
}) {
  const nonEmpty = data.some((d) => d.joins > 0 || d.leaves > 0);

  return (
    <section className="card card-padded">
      <div className="card-header">
        <h2 className="card-title">{dict.dashboard.charts.growthTitle}</h2>
      </div>

      {!nonEmpty ? (
        <div className="muted" style={{ padding: '3rem 0', textAlign: 'center', fontSize: '0.84rem' }}>
          {dict.dashboard.charts.noData}
        </div>
      ) : (
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="day"
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  fontFamily: 'var(--font-mono)',
                }}
              />
              <Bar
                dataKey="joins"
                name={dict.dashboard.charts.joins}
                fill="var(--accent-voice)"
                radius={[3, 3, 0, 0]}
              />
              <Bar
                dataKey="leaves"
                name={dict.dashboard.charts.leaves}
                fill="var(--accent-danger)"
                radius={[3, 3, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
