import type { MetricDelta } from './types.js';

export function computeMetricDelta(current: number, previous: number): MetricDelta {
  if (previous === 0) {
    return {
      current,
      previous: 0,
      percent: current === 0 ? 0 : null,
    };
  }
  const percent = Number((((current - previous) / previous) * 100).toFixed(1));
  return {
    current,
    previous,
    percent,
  };
}
