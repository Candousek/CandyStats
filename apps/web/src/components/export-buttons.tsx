'use client';

import { Download } from 'lucide-react';
import type { LeaderboardSortBy, TimeRange } from '@candystats/shared';
import type { ExportDataset } from '@/lib/export';

export function ExportButtons({
  guildId,
  dataset,
  range,
  sortBy,
  channelType,
  csvLabel = 'CSV',
  jsonLabel = 'JSON',
}: {
  guildId: string;
  dataset: ExportDataset;
  range: TimeRange;
  sortBy?: LeaderboardSortBy;
  channelType?: 'all' | 'text' | 'voice';
  csvLabel?: string;
  jsonLabel?: string;
}) {
  const buildHref = (format: 'csv' | 'json') => {
    const qs = new URLSearchParams({
      dataset,
      format,
      range,
    });
    if (sortBy) qs.set('sortBy', sortBy);
    if (channelType) qs.set('channelType', channelType);
    return `/api/guilds/${encodeURIComponent(guildId)}/export?${qs.toString()}`;
  };

  return (
    <div className="row-gap" style={{ gap: '0.35rem' }}>
      <a
        href={buildHref('csv')}
        download
        className="btn mono"
        style={{ padding: '0.28rem 0.55rem', fontSize: '0.75rem' }}
      >
        <Download size={13} />
        <span>{csvLabel}</span>
      </a>
      <a
        href={buildHref('json')}
        download
        className="btn mono"
        style={{ padding: '0.28rem 0.55rem', fontSize: '0.75rem' }}
      >
        <Download size={13} />
        <span>{jsonLabel}</span>
      </a>
    </div>
  );
}
