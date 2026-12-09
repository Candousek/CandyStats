'use client';

import { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ActivityPoint } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

type SeriesMode = 'all' | 'messages' | 'voice' | 'reactions';

export function ActivityChart({
  title,
  data,
  dict,
}: {
  title: string;
  data: ActivityPoint[];
  dict: WebDictionary;
}) {
  const [mode, setMode] = useState<SeriesMode>('all');

  return (
    <section className="card card-padded">
      <div className="card-header">
        <h2 className="card-title">{title}</h2>
        <div className="segmented" role="group" aria-label={title}>
          <button
            type="button"
            className="segmented-item"
            data-active={mode === 'all'}
            onClick={() => setMode('all')}
          >
            {dict.dashboard.charts.bothLabel}
          </button>
          <button
            type="button"
            className="segmented-item"
            data-active={mode === 'messages'}
            onClick={() => setMode('messages')}
          >
            {dict.dashboard.charts.messagesLabel}
          </button>
          <button
            type="button"
            className="segmented-item"
            data-active={mode === 'voice'}
            onClick={() => setMode('voice')}
          >
            {dict.dashboard.charts.voiceLabel}
          </button>
          <button
            type="button"
            className="segmented-item"
            data-active={mode === 'reactions'}
            onClick={() => setMode('reactions')}
          >
            {dict.dashboard.charts.reactionsLabel}
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="muted" style={{ padding: '3rem 0', textAlign: 'center', fontSize: '0.85rem' }}>
          {dict.dashboard.charts.noData}
        </div>
      ) : (
        <div style={{ width: '100%', height: 280 }}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="msgFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-msg)" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="var(--accent-msg)" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="voiceFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-voice)" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="var(--accent-voice)" stopOpacity={0.01} />
                </linearGradient>
                <linearGradient id="reactFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent-warn)" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="var(--accent-warn)" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis
                dataKey="bucket"
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
                minTickGap={24}
              />
              <YAxis
                tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                tickLine={false}
                axisLine={false}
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
              {(mode === 'all' || mode === 'messages') && (
                <Area
                  type="monotone"
                  dataKey="messages"
                  name={dict.dashboard.charts.messagesLabel}
                  stroke="var(--accent-msg)"
                  strokeWidth={2}
                  fill="url(#msgFill)"
                />
              )}
              {(mode === 'all' || mode === 'voice') && (
                <Area
                  type="monotone"
                  dataKey="voiceMinutes"
                  name={dict.dashboard.charts.voiceLabel}
                  stroke="var(--accent-voice)"
                  strokeWidth={2}
                  fill="url(#voiceFill)"
                />
              )}
              {(mode === 'all' || mode === 'reactions') && (
                <Area
                  type="monotone"
                  dataKey="reactions"
                  name={dict.dashboard.charts.reactionsLabel}
                  stroke="var(--accent-warn)"
                  strokeWidth={2}
                  fill="url(#reactFill)"
                />
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
