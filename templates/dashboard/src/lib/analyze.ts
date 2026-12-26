// All calculations. Pure functions without any DOM, covered by the tests of the dashboard template.
import type { Cell, Column, Model } from './data.ts';

const DAY = 86_400_000;
const toDay = (iso: string) => Date.parse(iso) / DAY;
const toIso = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
const round = (n: number) => Math.round((n + Number.EPSILON) * 10_000) / 10_000;

export interface Filters {
  /** 'all', 'last:90' or 'year:2026' */
  period: string;
  currency?: string;
  /** Field key → the chosen value as text */
  values: Record<string, string>;
}

export interface Point {
  label: string;
  value: number | null;
  /** The data covers only a part of this day, week, month or year, so a low total is not a fall. */
  partial?: boolean;
}

/** Sum or average of a measure. Without a measure it is the number of rows. */
export function aggregate(rows: Cell[][], measure?: Column): number | null {
  if (!measure) return rows.length;
  let sum = 0;
  let count = 0;
  for (const row of rows) {
    const v = row[measure.index];
    if (typeof v === 'number') {
      sum += v;
      count += 1;
    }
  }
  if (!count) return null;
  return round(measure.aggregate === 'average' ? sum / count : sum);
}

export function distinct(rows: Cell[][], column: Column): string[] {
  const values = new Set<string>();
  for (const row of rows) if (row[column.index] !== null) values.add(String(row[column.index]));
  return [...values].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

/** Currency codes of the rows, the most frequent first. Amounts in different currencies are never added up. */
export function currencies({ rows, currency }: Model): string[] {
  if (!currency) return [];
  const counts = new Map<string, number>();
  for (const row of rows) {
    const code = row[currency.index];
    if (code !== null) counts.set(String(code), (counts.get(String(code)) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([code]) => code);
}

export function dateRange(model: Model): { min: number; max: number } | null {
  if (!model.date) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const row of model.rows) {
    const v = row[model.date.index];
    if (typeof v !== 'string') continue;
    const day = toDay(v);
    if (day < min) min = day;
    if (day > max) max = day;
  }
  return min <= max ? { min, max } : null;
}

/** Only offers periods that change something: short tables get no period filter. */
export function periodOptions(model: Model): { value: string; label: string }[] {
  const range = dateRange(model);
  if (!range) return [];
  const span = range.max - range.min + 1;
  const last = [30, 90, 365].filter((n) => span > n * 1.2).map((n) => ({ value: `last:${n}`, label: `Last ${n} days` }));
  const from = new Date(range.min * DAY).getUTCFullYear();
  const to = new Date(range.max * DAY).getUTCFullYear();
  const years = from === to || to - from > 10
    ? []
    : Array.from({ length: to - from + 1 }, (_, i) => ({ value: `year:${to - i}`, label: String(to - i) }));
  const options = [...last, ...years];
  return options.length ? [{ value: 'all', label: 'All dates' }, ...options] : [];
}

function periodBounds(period: string, max: number): [number, number] | null {
  const [kind, n] = period.split(':');
  // Counted back from the latest date in the data, not from today.
  if (kind === 'last') return [max - Number(n) + 1, max];
  if (kind === 'year') return [toDay(`${n}-01-01`), toDay(`${n}-12-31`)];
  return null;
}

export interface Selection {
  rows: Cell[][];
  /** The period of the same length right before, if the data covers it completely. */
  previous: Cell[][] | null;
  /** The days that the data covers completely. Without `from` it starts with the first record. */
  span?: Span;
}

export interface Span {
  from?: number;
  to: number;
}

/**
 * The last day that is over and has all its records. After the last record, a pause no longer than the longest one
 * before it is normal: a list of a few projects has no gap in November because nothing started after the 20th.
 */
function coveredUntil({ rows, updated }: Model, date: Column, max: number): number {
  const today = updated ? toDay(updated) : max + 1;
  if (today <= max) return today === max ? max - 1 : max; // later dates are plans
  const days = [...new Set(rows.map((row) => row[date.index]).filter((v) => typeof v === 'string'))].map(toDay).sort((a, b) => a - b);
  let pause = 1;
  for (let i = 1; i < days.length; i += 1) pause = Math.max(pause, days[i] - days[i - 1]);
  return Math.min(today - 1, max + pause - 1);
}

export function applyFilters(model: Model, filters: Filters): Selection {
  const checks = model.columns.filter((c) => filters.values[c.key]).map((c) => [c.index, filters.values[c.key]] as const);
  const { currency, date } = model;
  if (currency && filters.currency) checks.push([currency.index, filters.currency]);
  const matching = model.rows.filter((row) => checks.every(([i, v]) => row[i] !== null && String(row[i]) === v));

  const range = dateRange(model);
  if (!date || !range) return { rows: matching, previous: null };
  const bounds = periodBounds(filters.period, range.max);
  const covered = coveredUntil(model, date, range.max);
  if (!bounds) return { rows: matching, previous: null, span: { to: covered } };

  const between = (from: number, to: number) =>
    matching.filter((row) => {
      const v = row[date.index];
      if (typeof v !== 'string') return false;
      const day = toDay(v);
      return day >= from && day <= to;
    });
  const [from, to] = bounds;
  const length = to - from + 1;
  const comparable = filters.period.startsWith('last:') && range.min <= from - length;
  return {
    rows: between(from, to),
    previous: comparable ? between(from - length, from - 1) : null,
    // The last days end with the data itself, a year can cut it off.
    span: { from, to: to === range.max ? covered : Math.min(to, covered) },
  };
}

const MIN_COMPARED = 10;

/** The period to open with: the shortest one that has enough records to compare with the days before, or else everything. */
export function defaultPeriod(model: Model, currency?: string): string {
  const options = periodOptions(model).map((o) => o.value);
  return ['last:30', 'last:90'].find((period) => {
    if (!options.includes(period)) return false;
    const { rows, previous } = applyFilters(model, { period, currency, values: {} });
    return previous && Math.min(rows.length, previous.length) >= MIN_COMPARED;
  }) ?? 'all';
}

export type Step = 'day' | 'week' | 'month' | 'year';

function bucketStart(day: number, step: Step): number {
  if (step === 'day') return day;
  if (step === 'week') return day - ((((day + 3) % 7) + 7) % 7); // Monday
  const iso = toIso(day);
  return toDay(step === 'month' ? `${iso.slice(0, 7)}-01` : `${iso.slice(0, 4)}-01-01`);
}

function nextBucket(start: number, step: Step): number {
  if (step === 'day') return start + 1;
  if (step === 'week') return start + 7;
  return bucketStart(start + (step === 'month' ? 31 : 366), step);
}

/** Values over time. Picks days, weeks, months or years so that the line stays readable. */
export function trend(rows: Cell[][], date: Column, measure?: Column, covered?: Span): { step: Step; points: Point[] } {
  const dated = rows.filter((r) => typeof r[date.index] === 'string').map((row) => ({ row, day: toDay(row[date.index] as string) }));
  if (!dated.length) return { step: 'day', points: [] };
  let min = Infinity;
  let max = -Infinity;
  for (const { day } of dated) {
    min = Math.min(min, day);
    max = Math.max(max, day);
  }
  const span = max - min + 1;

  for (const step of ['day', 'week', 'month', 'year'] as const) {
    const groups = new Map<number, Cell[][]>();
    for (const { row, day } of dated) {
      const start = bucketStart(day, step);
      const group = groups.get(start);
      if (group) group.push(row);
      else groups.set(start, [row]);
    }
    const size = span / { day: 1, week: 7, month: 30.4, year: 365 }[step];
    // Too many points, or mostly empty ones: try a longer step.
    if (step !== 'year' && (size > 62 || groups.size < size * 0.5)) continue;
    const points: Point[] = [];
    for (let start = bucketStart(min, step); start <= max; start = nextBucket(start, step)) {
      const group = groups.get(start) ?? [];
      // Nothing sold in a week is a real zero, but an average of nothing is a gap.
      const empty = measure?.aggregate === 'average' ? null : 0;
      points.push({ label: toIso(start), value: group.length ? aggregate(group, measure) : empty });
    }
    // An average of a few days is still an average. A total of a few days only looks like a fall.
    if (covered && measure?.aggregate !== 'average') {
      const last = points[points.length - 1];
      if (nextBucket(toDay(last.label), step) - 1 > covered.to) last.partial = true;
      if (covered.from !== undefined && toDay(points[0].label) < covered.from) points[0].partial = true;
    }
    return { step, points };
  }
  return { step: 'year', points: [] };
}

const MAX_BARS = 8;

/** Values by category, the largest first. The tail is folded into one "other" bar. */
export function breakdown(rows: Cell[][], dimension: Column, measure?: Column): Point[] {
  const groups = new Map<string, Cell[][]>();
  for (const row of rows) {
    const v = row[dimension.index];
    if (v === null) continue;
    const key = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const all = [...groups]
    .map(([label, group]) => ({ label, group, value: aggregate(group, measure) }))
    .filter((g) => g.value !== null)
    .sort((a, b) => b.value! - a.value! || a.label.localeCompare(b.label));
  const shown = all.length > MAX_BARS + 1 ? all.slice(0, MAX_BARS) : all;
  const rest = all.slice(shown.length);
  const points: Point[] = shown.map(({ label, value }) => ({ label, value }));
  if (rest.length) points.push({ label: `${rest.length} others`, value: aggregate(rest.flatMap((g) => g.group), measure) });
  return points;
}

export function sortRows(rows: Cell[][], column: Column, descending: boolean): Cell[][] {
  const direction = descending ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[column.index];
    const y = b[column.index];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // empty cells stay last
    if (typeof x === 'number' && typeof y === 'number') return (x - y) * direction;
    return String(x).localeCompare(String(y), undefined, { numeric: true }) * direction;
  });
}

export function searchRows(rows: Cell[][], query: string): Cell[][] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => {
    const text = row.join(' ').toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
