export type Interval = { start: number; end: number };

export function suggestSlots(windows: Interval[], busy: Interval[], duration: number, step: number, earliest: number, limit = 100): Interval[] {
  if (!Number.isSafeInteger(duration) || duration <= 0 || !Number.isSafeInteger(step) || step <= 0 ||
    !Number.isFinite(earliest) || !Number.isSafeInteger(limit) || limit < 1 || limit > 1000) {
    throw new Error('Invalid scheduling parameters');
  }

  const slots: Interval[] = [];
  const seen = new Set<number>();
  for (const window of [...windows].sort((first, second) => first.start - second.start)) {
    if (!Number.isFinite(window.start) || !Number.isFinite(window.end) || window.end <= window.start) continue;
    for (let start = Math.ceil(Math.max(window.start, earliest) / step) * step; start + duration <= window.end; start += step) {
      if (seen.has(start) || busy.some((interval) => interval.start < start + duration && interval.end > start)) continue;
      seen.add(start);
      slots.push({ start, end: start + duration });
    }
  }

  return slots.sort((first, second) => first.start - second.start).slice(0, limit);
}
