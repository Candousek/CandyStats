'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMinutes, type ChannelStatsEntry, type TimeRange } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

export function ChannelChart({
  guildId,
  range,
  title,
  channels,
  channelType,
  onChannelTypeChange,
  dict,
  showFilter = true,
}: {
  guildId: string;
  range: TimeRange;
  title: string;
  channels: ChannelStatsEntry[];
  channelType: 'all' | 'text' | 'voice';
  onChannelTypeChange?: (next: 'all' | 'text' | 'voice') => void;
  dict: WebDictionary;
  showFilter?: boolean;
}) {
  const router = useRouter();
  const chartData = channels.slice(0, 8).map((c) => ({
    channelId: c.channelId,
    label: c.type === 2 || c.type === 13 ? c.name : `#${c.name}`,
    value: channelType === 'voice' ? c.voiceMinutes : c.messageCount,
  }));

  const navigateToChannel = (channelId: string | undefined) => {
    if (!channelId) return;
    router.push(`/dashboard/${guildId}/channels/${channelId}?range=${encodeURIComponent(range)}`);
  };

  return (
    <section className="card card-padded stack-md">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <h2 className="card-title">{title}</h2>
        {showFilter && onChannelTypeChange && (
          <div className="segmented" role="group" aria-label={title}>
            {(['all', 'text', 'voice'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className="segmented-item"
                data-active={channelType === t}
                onClick={() => onChannelTypeChange(t)}
              >
                {t === 'all'
                  ? dict.dashboard.charts.allChannels
                  : t === 'text'
                    ? dict.dashboard.charts.textChannels
                    : dict.dashboard.charts.voiceChannels}
              </button>
            ))}
          </div>
        )}
      </div>

      {channels.length === 0 ? (
        <div className="muted" style={{ padding: '2rem 0', textAlign: 'center', fontSize: '0.84rem' }}>
          {dict.dashboard.channelsTable.empty}
        </div>
      ) : (
        <>
          <div style={{ width: '100%', height: Math.max(160, chartData.length * 28) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 2, right: 16, left: 10, bottom: 2 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: 'var(--text-muted)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
                  tickLine={false}
                  axisLine={{ stroke: 'var(--border)' }}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={110}
                  tick={{ fill: 'var(--text)', fontSize: 11, fontFamily: 'var(--font-mono)' }}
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
                <Bar
                  dataKey="value"
                  fill={channelType === 'voice' ? 'var(--accent-voice)' : 'var(--accent-msg)'}
                  radius={[0, 4, 4, 0]}
                  barSize={14}
                  cursor="pointer"
                  onClick={(entry) => {
                    const id = (entry as unknown as { channelId?: string })?.channelId;
                    navigateToChannel(id);
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={title}
            className="table-wrapper"
            style={{ maxBlockSize: 240 }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>{dict.dashboard.channelsTable.colChannel}</th>
                  <th>{dict.dashboard.channelsTable.colShare}</th>
                  <th className="num-cell">{dict.dashboard.channelsTable.colMessages}</th>
                  <th className="num-cell">{dict.dashboard.channelsTable.colVoice}</th>
                  <th className="num-cell">{dict.dashboard.channelsTable.colReactions}</th>
                </tr>
              </thead>
              <tbody>
                {channels.map((ch) => (
                  <tr key={ch.channelId}>
                    <th scope="row" className="mono">
                      <Link
                        href={`/dashboard/${guildId}/channels/${ch.channelId}?range=${encodeURIComponent(range)}`}
                        className="row-link"
                      >
                        {ch.type === 2 || ch.type === 13 ? `🔊 ${ch.name}` : `#${ch.name}`}
                        {ch.deleted ? ` (${dict.dashboard.detail.deletedTag})` : ''}
                      </Link>
                    </th>
                    <td className="mono">
                      <span className="progress-track">
                        <span
                          className="progress-fill"
                          style={{
                            width: `${Math.min(100, ch.sharePercent)}%`,
                            backgroundColor:
                              channelType === 'voice'
                                ? 'var(--accent-voice)'
                                : 'var(--accent-msg)',
                          }}
                        />
                      </span>
                      {ch.sharePercent.toFixed(1)}%
                    </td>
                    <td className="num-cell mono">{ch.messageCount.toLocaleString('en-US')}</td>
                    <td className="num-cell mono">{formatMinutes(ch.voiceMinutes)}</td>
                    <td className="num-cell mono">{ch.reactionCount.toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
