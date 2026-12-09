import { describe, expect, it } from 'vitest';
import { computeMetricDelta } from '../src/metrics.js';
import {
  addDaysUtc,
  addHoursUtc,
  diffDaysUtc,
  enumerateDays,
  enumerateMonths,
  formatMinutes,
  formatTimeRangeFilename,
  getPreviousRangeWindow,
  getRangeStartDay,
  getRangeWindow,
  isCustomTimeRange,
  isValidUtcDay,
  makeCustomTimeRange,
  parseCustomTimeRange,
  toDayBucket,
  toHourBucket,
  toMonthBucket,
} from '../src/time.js';

describe('time utilities', () => {
  const ref = new Date('2026-12-09T15:42:10.000Z');

  it('formats UTC hour, day, and month buckets', () => {
    expect(toHourBucket(ref)).toBe('2026-12-09T15');
    expect(toDayBucket(ref)).toBe('2026-12-09');
    expect(toMonthBucket(ref)).toBe('2026-12');
    expect(toHourBucket(ref.getTime())).toBe('2026-12-09T15');
  });

  it('adds days and hours in UTC without DST drift', () => {
    expect(toDayBucket(addDaysUtc(ref, -7))).toBe('2026-12-02');
    expect(toHourBucket(addHoursUtc(ref, 10))).toBe('2026-12-10T01');
  });

  it('computes exact signed UTC day differences', () => {
    expect(diffDaysUtc('2026-12-08', '2026-12-09')).toBe(1);
    expect(diffDaysUtc('2026-12-01', '2026-12-09')).toBe(8);
    expect(diffDaysUtc('2026-12-09', '2026-12-07')).toBe(-2);
  });

  it('computes inclusive range start days', () => {
    expect(getRangeStartDay('7d', ref)).toBe('2026-12-03');
    expect(getRangeStartDay('30d', ref)).toBe('2026-11-10');
    expect(getRangeStartDay('90d', ref)).toBe('2026-09-11');
    expect(getRangeStartDay('1y', ref)).toBe('2025-12-10');
    expect(getRangeStartDay('all', ref)).toBeNull();
  });

  it('enumerates days and months inclusively', () => {
    expect(enumerateDays('2026-12-07', '2026-12-09')).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(enumerateDays('2026-12-10', '2026-12-09')).toEqual([]);

    expect(enumerateMonths('2025-11', '2026-02')).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
  });

  it('formats voice minutes concisely', () => {
    expect(formatMinutes(0)).toBe('0m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(125)).toBe('2h 5m');
    expect(formatMinutes(-10)).toBe('0m');
  });

  it('computes current/previous date windows and metric deltas', () => {
    expect(getRangeWindow('7d', ref)).toEqual({
      startDay: '2026-12-03',
      endDay: '2026-12-09',
      days: 7,
    });
    expect(getPreviousRangeWindow('7d', ref)).toEqual({
      startDay: '2026-11-26',
      endDay: '2026-12-02',
      days: 7,
    });
    expect(getPreviousRangeWindow('all', ref)).toBeNull();

    expect(computeMetricDelta(120, 100)).toEqual({
      current: 120,
      previous: 100,
      percent: 20,
    });
    expect(computeMetricDelta(50, 100)).toEqual({
      current: 50,
      previous: 100,
      percent: -50,
    });
    expect(computeMetricDelta(15, 0)).toEqual({
      current: 15,
      previous: 0,
      percent: null,
    });
    expect(computeMetricDelta(0, 0)).toEqual({
      current: 0,
      previous: 0,
      percent: 0,
    });
  });

  it('validates and resolves custom date ranges and preceding delta windows', () => {
    expect(isValidUtcDay('2024-02-29')).toBe(true);
    expect(isValidUtcDay('2026-02-29')).toBe(false);
    expect(isValidUtcDay('2026-13-01')).toBe(false);

    expect(parseCustomTimeRange('custom:2026-11-10:2026-11-19')).toEqual({
      startDay: '2026-11-10',
      endDay: '2026-11-19',
      days: 10,
    });
    expect(parseCustomTimeRange('custom:2026-11-19:2026-11-10')).toBeNull();
    expect(parseCustomTimeRange('custom:2024-01-01:2026-12-01')).toBeNull();
    expect(parseCustomTimeRange('custom:2026-02-30:2026-03-02')).toBeNull();

    const custom = makeCustomTimeRange('2026-11-10', '2026-11-19');
    expect(isCustomTimeRange(custom)).toBe(true);
    expect(getRangeWindow(custom, ref)).toEqual({
      startDay: '2026-11-10',
      endDay: '2026-11-19',
      days: 10,
    });
    expect(getPreviousRangeWindow(custom, ref)).toEqual({
      startDay: '2026-10-31',
      endDay: '2026-11-09',
      days: 10,
    });
    expect(formatTimeRangeFilename(custom)).toBe('2026-11-10_to_2026-11-19');
    expect(formatTimeRangeFilename('30d')).toBe('30d');
  });
});
