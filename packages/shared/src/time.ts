export type PresetTimeRange = '7d' | '30d' | '90d' | '1y' | 'all';
export type CustomTimeRange = `custom:${string}:${string}`;
export type TimeRange = PresetTimeRange | CustomTimeRange;

export const PRESET_TIME_RANGES: readonly PresetTimeRange[] = ['7d', '30d', '90d', '1y', 'all'];
export const MAX_CUSTOM_RANGE_DAYS = 730;

const MS_PER_DAY = 86_400_000;
const MS_PER_HOUR = 3_600_000;

function toDate(input: Date | number): Date {
  return input instanceof Date ? input : new Date(input);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Formats a timestamp in UTC as `YYYY-MM-DDTHH`. */
export function toHourBucket(date: Date | number): string {
  const d = toDate(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${pad2(d.getUTCHours())}`;
}

/** Formats a timestamp in UTC as `YYYY-MM-DD`. */
export function toDayBucket(date: Date | number): string {
  const d = toDate(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Formats a timestamp in UTC as `YYYY-MM`. */
export function toMonthBucket(date: Date | number): string {
  const d = toDate(date);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}`;
}

export function addDaysUtc(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function addHoursUtc(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * MS_PER_HOUR);
}

export function parseDayToUtcDate(day: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) {
    throw new Error(`Invalid UTC day bucket: "${day}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const dayNum = Number(match[3]);
  return new Date(Date.UTC(year, month, dayNum, 0, 0, 0, 0));
}

/** Returns signed whole days between two `YYYY-MM-DD` buckets (`dayB - dayA`). */
export function diffDaysUtc(dayA: string, dayB: string): number {
  const a = parseDayToUtcDate(dayA).getTime();
  const b = parseDayToUtcDate(dayB).getTime();
  return Math.round((b - a) / MS_PER_DAY);
}

export interface DateWindow {
  startDay: string;
  endDay: string;
  days: number;
}

export function isValidUtcDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  try {
    return toDayBucket(parseDayToUtcDate(day)) === day;
  } catch {
    return false;
  }
}

export function isPresetTimeRange(raw: string): raw is PresetTimeRange {
  return (PRESET_TIME_RANGES as readonly string[]).includes(raw);
}

export function parseCustomTimeRange(raw: string): DateWindow | null {
  const match = /^custom:(\d{4}-\d{2}-\d{2}):(\d{4}-\d{2}-\d{2})$/.exec(raw);
  if (!match) return null;
  const [, startDay, endDay] = match;
  if (!startDay || !endDay || !isValidUtcDay(startDay) || !isValidUtcDay(endDay)) {
    return null;
  }
  const days = diffDaysUtc(startDay, endDay) + 1;
  if (days < 1 || days > MAX_CUSTOM_RANGE_DAYS) {
    return null;
  }
  return { startDay, endDay, days };
}

export function isCustomTimeRange(raw: string): raw is CustomTimeRange {
  return parseCustomTimeRange(raw) !== null;
}

export function makeCustomTimeRange(startDay: string, endDay: string): CustomTimeRange {
  const candidate = `custom:${startDay}:${endDay}`;
  if (!isCustomTimeRange(candidate)) {
    throw new Error(`Invalid custom time range: "${candidate}"`);
  }
  return candidate;
}

export function formatTimeRangeFilename(range: TimeRange): string {
  const custom = parseCustomTimeRange(range);
  if (custom) {
    return `${custom.startDay}_to_${custom.endDay}`;
  }
  return range;
}

/**
 * Returns the inclusive UTC start day (`YYYY-MM-DD`) for a time range,
 * or `null` for `'all'`.
 */
export function getRangeStartDay(range: TimeRange, now: Date = new Date()): string | null {
  const custom = parseCustomTimeRange(range);
  if (custom) return custom.startDay;

  switch (range) {
    case '7d':
      return toDayBucket(addDaysUtc(now, -6));
    case '30d':
      return toDayBucket(addDaysUtc(now, -29));
    case '90d':
      return toDayBucket(addDaysUtc(now, -89));
    case '1y':
      return toDayBucket(addDaysUtc(now, -364));
    case 'all':
    default:
      return null;
  }
}

export function getRangeWindow(range: TimeRange, now: Date = new Date()): DateWindow | null {
  const custom = parseCustomTimeRange(range);
  if (custom) return custom;

  const startDay = getRangeStartDay(range, now);
  if (!startDay) return null;
  const endDay = toDayBucket(now);
  return {
    startDay,
    endDay,
    days: Math.max(1, diffDaysUtc(startDay, endDay) + 1),
  };
}

/**
 * Returns the immediately preceding equal-length UTC window for period-over-period deltas,
 * or `null` when `range === 'all'`.
 */
export function getPreviousRangeWindow(
  range: TimeRange,
  now: Date = new Date(),
): DateWindow | null {
  const current = getRangeWindow(range, now);
  if (!current) return null;
  const prevEndDate = addDaysUtc(parseDayToUtcDate(current.startDay), -1);
  const prevStartDate = addDaysUtc(prevEndDate, -(current.days - 1));
  return {
    startDay: toDayBucket(prevStartDate),
    endDay: toDayBucket(prevEndDate),
    days: current.days,
  };
}

/** Lists every UTC `YYYY-MM-DD` bucket between `startDay` and `endDay` inclusive. */
export function enumerateDays(startDay: string, endDay: string): string[] {
  const startMs = parseDayToUtcDate(startDay).getTime();
  const endMs = parseDayToUtcDate(endDay).getTime();
  if (endMs < startMs) return [];

  const days: string[] = [];
  for (let ms = startMs; ms <= endMs; ms += MS_PER_DAY) {
    days.push(toDayBucket(ms));
  }
  return days;
}

/** Lists every UTC `YYYY-MM` bucket between `startMonth` and `endMonth` inclusive. */
export function enumerateMonths(startMonth: string, endMonth: string): string[] {
  const startMatch = /^(\d{4})-(\d{2})$/.exec(startMonth);
  const endMatch = /^(\d{4})-(\d{2})$/.exec(endMonth);
  if (!startMatch || !endMatch) {
    throw new Error(`Invalid month range: "${startMonth}" .. "${endMonth}"`);
  }

  let year = Number(startMatch[1]);
  let month = Number(startMatch[2]);
  const endYear = Number(endMatch[1]);
  const endMonthNum = Number(endMatch[2]);

  if (year > endYear || (year === endYear && month > endMonthNum)) {
    return [];
  }

  const out: string[] = [];
  while (year < endYear || (year === endYear && month <= endMonthNum)) {
    out.push(`${year}-${pad2(month)}`);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safe / 60);
  const minutes = safe % 60;
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}
