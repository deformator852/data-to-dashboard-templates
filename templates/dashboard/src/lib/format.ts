import type { Cell, Column } from './data.ts';
import type { Point, Step } from './analyze.ts';

const LOCALE = 'en-US';

export function formatDate(iso: string, step: Step = 'day') {
  const options: Intl.DateTimeFormatOptions =
    step === 'year' ? { year: 'numeric' }
    : step === 'month' ? { month: 'short', year: 'numeric' }
    : { month: 'short', day: 'numeric', year: 'numeric' };
  // UTC, so that the day never shifts with the reader's time zone.
  const text = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' }).format(new Date(iso));
  return step === 'week' ? `Week of ${text}` : text;
}

/** The name of a point on a chart over time. */
export const formatPoint = (point: Point, step: Step) => `${formatDate(point.label, step)}${point.partial ? ' (incomplete)' : ''}`;

/** Explains the points that are drawn differently. Empty when all of them are complete. */
export function partialNote(points: Point[], step: Step): string {
  const first = points[0]?.partial;
  const last = points.length > 1 && points[points.length - 1].partial;
  if (first && last) return `The first and the last ${step} are incomplete.`;
  return first || last ? `The ${first ? 'first' : 'last'} ${step} is incomplete.` : '';
}

export const formatTimestamp = (iso: string) =>
  `${new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(iso))} UTC`;

/** Formats a number the way its field type needs. Without a field it is a plain count. */
export function formatNumber(value: number, field?: Pick<Column, 'type' | 'currency'>, currency?: string, compact = false) {
  const options: Intl.NumberFormatOptions = compact
    ? { notation: 'compact', maximumFractionDigits: 1 }
    : { maximumFractionDigits: 2 };
  if (field?.type === 'percent') {
    return new Intl.NumberFormat(LOCALE, { style: 'percent', maximumFractionDigits: 1 }).format(value);
  }
  const code = field?.type === 'money' ? (currency ?? field.currency) : undefined;
  if (code) Object.assign(options, { style: 'currency', currency: code });
  if (field?.type === 'money' && !compact) options.minimumFractionDigits = Number.isInteger(value) ? 0 : 2;
  return new Intl.NumberFormat(LOCALE, options).format(value);
}

export function formatCell(value: Cell, column: Column, currency?: string): string {
  if (value === null) return '–';
  if (column.type === 'date') return formatDate(String(value));
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'number' ? formatNumber(value, column, currency) : String(value);
}

/** The name of a measure on its own. Without a measure it is the count of rows. */
export function measureName(m?: Column) {
  if (!m) return 'Number of records';
  if (m.aggregate === 'average') return /average|avg|mean/i.test(m.label) ? m.label : `Average ${m.label}`;
  return m.label;
}

/** For big type: cents do not matter in a big number and would not fit. */
export const formatHeadline = (value: number, m?: Column, currency?: string) =>
  formatNumber(Math.abs(value) >= 1000 ? Math.round(value) : value, m, currency, Math.abs(value) >= 1_000_000);
