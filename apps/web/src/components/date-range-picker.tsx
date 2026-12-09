'use client';

import { useEffect, useId, useState } from 'react';
import { Calendar } from 'lucide-react';
import {
  PRESET_TIME_RANGES,
  addDaysUtc,
  isCustomTimeRange,
  parseCustomTimeRange,
  toDayBucket,
  type TimeRange,
} from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';

export function DateRangePicker({
  range,
  disabled = false,
  dict,
  onChange,
}: {
  range: TimeRange;
  disabled?: boolean;
  dict: WebDictionary;
  onChange: (next: TimeRange) => void;
}) {
  const fromId = useId();
  const toId = useId();
  const t = dict.dashboard.ranges;
  const activeCustom = parseCustomTimeRange(range);
  const todayUtc = toDayBucket(new Date());
  const defaultFrom = toDayBucket(addDaysUtc(new Date(), -13));

  const [customOpen, setCustomOpen] = useState<boolean>(Boolean(activeCustom));
  const [fromDay, setFromDay] = useState<string>(activeCustom?.startDay ?? defaultFrom);
  const [toDay, setToDay] = useState<string>(activeCustom?.endDay ?? todayUtc);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const parsed = parseCustomTimeRange(range);
    if (parsed) {
      setFromDay(parsed.startDay);
      setToDay(parsed.endDay);
      setCustomOpen(true);
      setError(null);
    }
  }, [range]);

  const draftRange = `custom:${fromDay}:${toDay}`;
  const draftWindow = parseCustomTimeRange(draftRange);
  const isCustomActive = isCustomTimeRange(range);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftWindow) {
      setError(t.invalidCustomRange);
      return;
    }
    setError(null);
    onChange(draftRange as TimeRange);
  };

  return (
    <div className="stack-sm" style={{ alignItems: 'flex-end' }}>
      <div className="segmented" role="group" aria-label="Time range">
        {PRESET_TIME_RANGES.map((r) => (
          <button
            key={r}
            type="button"
            className="segmented-item mono"
            data-active={range === r}
            disabled={disabled}
            onClick={() => {
              setCustomOpen(false);
              setError(null);
              onChange(r);
            }}
          >
            {t[r]}
          </button>
        ))}
        <button
          type="button"
          className="segmented-item row-gap"
          style={{ gap: '0.32rem' }}
          data-active={isCustomActive || customOpen}
          aria-expanded={customOpen}
          disabled={disabled}
          onClick={() => {
            setCustomOpen((prev) => !prev);
            setError(null);
          }}
        >
          <Calendar size={12} />
          <span>{t.custom}</span>
        </button>
      </div>

      {customOpen && (
        <form onSubmit={handleApply} className="custom-range-bar">
          <label htmlFor={fromId} className="muted" style={{ fontSize: '0.75rem' }}>
            {t.from}
          </label>
          <input
            id={fromId}
            type="date"
            className="date-input mono"
            value={fromDay}
            max={todayUtc}
            onChange={(e) => {
              setFromDay(e.target.value);
              setError(null);
            }}
          />
          <label htmlFor={toId} className="muted" style={{ fontSize: '0.75rem' }}>
            {t.to}
          </label>
          <input
            id={toId}
            type="date"
            className="date-input mono"
            value={toDay}
            max={todayUtc}
            onChange={(e) => {
              setToDay(e.target.value);
              setError(null);
            }}
          />
          {draftWindow && (
            <span className="badge mono" style={{ fontSize: '0.7rem' }}>
              {draftWindow.days}d
            </span>
          )}
          <button
            type="submit"
            className="btn btn-primary"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
            disabled={disabled || !draftWindow}
          >
            {t.apply}
          </button>
          {error && (
            <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--accent-danger)' }}>
              {error}
            </span>
          )}
        </form>
      )}
    </div>
  );
}
