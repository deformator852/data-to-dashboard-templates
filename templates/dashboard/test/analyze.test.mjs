// The calculations of the dashboard template, checked against a separate plain count.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aggregate, applyFilters, breakdown, currencies, defaultPeriod, periodOptions, searchRows, sortRows, trend } from '../src/lib/analyze.ts';
import { createModel } from '../src/lib/data.ts';
import { partialNote } from '../src/lib/format.ts';
import { fromLink } from '../src/lib/link.ts';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const example = JSON.parse(read('../src/data/data.json'));
// data/large.json is what the workflow made from data/large-orders.csv. All of it is synthetic.
const large = createModel(JSON.parse(read('data/large.json')));
const small = createModel(JSON.parse(read('data/small.json')));
const source = csv(read('data/large-orders.csv'));

function csv(text) {
  const lines = [[]];
  for (const [, quoted, plain, end] of text.matchAll(/(?:"((?:[^"]|"")*)"|([^",\n]*))(,|\n)/g)) {
    lines.at(-1).push(quoted?.replaceAll('""', '"') ?? plain);
    if (end === '\n') lines.push([]);
  }
  const [headers, ...rows] = lines.filter((l) => l.length);
  const cell = (v) => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v);
  return rows.map((r) => Object.fromEntries(headers.map((h, c) => [h, cell(r[c])])));
}

const total = (rows, key) => rows.reduce((s, r) => s + (typeof r[key] === 'number' ? r[key] : 0), 0);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} ≠ ${b}`);
const col = (m, label) => m.columns.find((c) => c.label === label);

test('demo sheet: the totals from the spec', () => {
  const m = createModel(example);
  assert.deepEqual(m.measures.map((x) => aggregate(m.rows, x)), [4050, 50]);
  assert.deepEqual(breakdown(m.rows, m.dimensions[0], m.measures[0])[0], { label: 'Product A', value: 2800 });
  assert.deepEqual(periodOptions(m), []);
});

test('large table: filters and totals match the source', () => {
  const usd = source.filter((r) => r.Currency === 'USD' && r.Region === 'North America' && r['Order Date'].startsWith('2025'));
  const { rows } = applyFilters(large, { period: 'year:2025', currency: 'USD', values: { [col(large, 'Region').key]: 'North America' } });
  assert.equal(rows.length, usd.length);
  near(aggregate(rows, large.measures[0]), total(usd, 'Net Revenue'));
  const rated = usd.filter((r) => typeof r['Customer Rating'] === 'number');
  near(aggregate(rows, col(large, 'Customer Rating')), total(rated, 'Customer Rating') / rated.length);
});

test('large table: the previous period has the same length and does not overlap', () => {
  const { rows, previous } = applyFilters(large, { period: 'last:90', currency: 'USD', values: {} });
  const dates = (list) => list.map((r) => r[large.date.index]).sort();
  const last = source.map((r) => r['Order Date']).sort().at(-1);
  const back = (n) => new Date(Date.parse(last) - n * 86_400_000).toISOString().slice(0, 10);
  assert.ok(dates(rows)[0] >= back(89) && dates(rows).at(-1) <= last);
  assert.ok(dates(previous)[0] >= back(179) && dates(previous).at(-1) <= back(90));
  assert.equal(applyFilters(small, { period: 'last:365', values: {} }).previous, null);
});

test('charts add up to the total, including the "others" bar', () => {
  const { rows } = applyFilters(large, { period: 'all', currency: 'EUR', values: {} });
  const revenue = large.measures[0];
  const sum = (points) => points.reduce((s, p) => s + p.value, 0);
  const all = aggregate(rows, revenue);
  const products = breakdown(rows, col(large, 'Product'), revenue);
  assert.equal(products.length, 9);
  assert.match(products.at(-1).label, /others$/);
  near(sum(products), all);
  const line = trend(rows, large.date, revenue);
  assert.equal(line.step, 'month');
  assert.equal(line.points.length, 35);
  near(sum(line.points), all);
});

test('the time step follows the amount of data', () => {
  const step = (period) => trend(applyFilters(large, { period, currency: 'USD', values: {} }).rows, large.date).step;
  assert.equal(step('last:30'), 'day');
  assert.equal(step('last:365'), 'week');
  const line = trend(small.rows, small.date, small.measures[0]);
  assert.equal(line.step, 'month');
  assert.equal(line.points.length, 11);
  assert.equal(trend([], small.date).points.length, 0);
});

test('averages have gaps and not zeros', () => {
  const m = createModel({
    schemaVersion: 1, dashboard: {}, layout: { date: 'f1', dimensions: [] },
    fields: [{ key: 'f1', label: 'D', type: 'date' }, { key: 'f2', label: 'A', type: 'number', aggregate: 'average' }],
    rows: [['2026-01-01', 4], ['2026-01-02', 6], ['2026-01-04', null], ['2026-01-05', 2]],
  });
  assert.deepEqual(trend(m.rows, m.date, m.measures[0]).points.map((p) => p.value), [4, 6, null, null, 2]);
});

test('table: sorting keeps empty cells last, search needs every word', () => {
  const rating = col(large, 'Customer Rating');
  for (const descending of [true, false]) {
    const sorted = sortRows(large.rows, rating, descending).map((r) => r[rating.index]);
    assert.equal(sorted[0], descending ? 5 : 1);
    assert.equal(sorted.at(-1), null);
  }
  assert.equal(searchRows(large.rows, 'so-100001').length, 1);
  assert.equal(searchRows(large.rows, 'so-100001 nowhere').length, 0);
});

test('currencies: the most frequent first, none without the column', () => {
  const count = (code) => source.filter((r) => r.Currency === code).length;
  const codes = currencies(large);
  assert.equal(codes.length, 3);
  assert.ok(count(codes[0]) >= count(codes[1]) && count(codes[1]) >= count(codes[2]));
  assert.deepEqual(currencies(small), []);
});

/** One sale of 1 on every day from `from` to `to`, read from the sheet on `updated`. */
function daily(from, to, updated, aggregate = 'sum') {
  const rows = [];
  for (let day = Date.parse(from); day <= Date.parse(to); day += 86_400_000) rows.push([new Date(day).toISOString().slice(0, 10), 1]);
  return createModel({
    schemaVersion: 1, dashboard: { lastUpdated: `${updated}T06:00:00.000Z` }, layout: { date: 'f1', measure: 'f2', dimensions: [] },
    fields: [{ key: 'f1', label: 'D', type: 'date' }, { key: 'f2', label: 'A', type: 'number', aggregate }], rows,
  });
}
const line = (m, period = 'all') => {
  const { rows, span } = applyFilters(m, { period, values: {} });
  return trend(rows, m.date, m.measures[0], span);
};
const partial = (m, period) => line(m, period).points.flatMap((p, i, all) => (p.partial ? [i === 0 ? 'first' : i === all.length - 1 ? 'last' : i] : []));

test('a month that is not over is marked and does not look like a fall', () => {
  assert.equal(line(daily('2024-01-01', '2026-12-10', '2026-12-11')).step, 'month');
  assert.deepEqual(partial(daily('2024-01-01', '2026-12-10', '2026-12-11')), ['last']);
  assert.deepEqual(partial(daily('2024-01-01', '2026-11-30', '2026-12-11')), [], 'November is complete');
  assert.deepEqual(partial(daily('2024-01-01', '2026-11-30', '2026-11-30')), ['last'], 'its last day is not over');
  assert.deepEqual(partial(daily('2024-01-01', '2026-12-10', '2026-12-11', 'average')), [], 'an average does not fall');
  assert.deepEqual(partial(large), [], 'the demo ends with a full month');
});

test('a normal pause after the last record does not make a month incomplete', () => {
  assert.deepEqual(partial(small), [], 'a few projects, the last one in November, read in December');
  const only = (m, keep) => ({ ...m, rows: m.rows.filter(([day]) => keep(new Date(day))) });
  // October 2026 ends with a Saturday.
  const workdays = (updated) => only(daily('2024-01-01', '2026-10-30', updated), (d) => d.getUTCDay() % 6 !== 0);
  assert.deepEqual(partial(workdays('2026-11-02')), []);
  assert.deepEqual(partial(workdays('2026-10-31')), ['last'], 'October is not over');
  assert.deepEqual(partial(daily('2024-01-01', '2026-11-12', '2026-12-11')), ['last'], 'daily sales that stop are missing data');
});

test('today and the edges of a period are marked too', () => {
  const m = daily('2025-01-01', '2026-12-10', '2026-12-10'); // a Thursday
  assert.deepEqual(partial(m, 'last:30'), ['last'], 'today is not over');
  assert.deepEqual(partial(daily('2025-01-01', '2026-12-10', '2026-12-11'), 'last:30'), []);
  assert.equal(line(m, 'last:90').step, 'week');
  assert.deepEqual(partial(m, 'last:90'), ['first', 'last']);
  assert.deepEqual(partial(m, 'year:2025'), ['first', 'last'], '2025 starts and ends in the middle of a week');
});

test('the note says which points are incomplete', () => {
  const p = (...marks) => marks.map((partial) => ({ label: '2026-01-01', value: 1, ...(partial ? { partial } : {}) }));
  assert.equal(partialNote(p(0, 0, 0), 'month'), '');
  assert.equal(partialNote(p(0, 0, 1), 'month'), 'The last month is incomplete.');
  assert.equal(partialNote(p(1, 0, 0), 'week'), 'The first week is incomplete.');
  assert.equal(partialNote(p(1, 0, 1), 'week'), 'The first and the last week are incomplete.');
  assert.equal(partialNote([], 'day'), '');
});

test('the page opens with the last days if there is something to compare', () => {
  assert.equal(defaultPeriod(large, currencies(large)[0]), 'last:30');
  assert.equal(defaultPeriod(small), 'all');
  assert.equal(defaultPeriod(daily('2026-11-01', '2026-12-10', '2026-12-11')), 'all', 'the 30 days before are not covered');
  // Four sales a month: 30 days have too few, 90 days have enough.
  const rare = daily('2026-01-01', '2026-12-31', '2027-01-01');
  assert.equal(defaultPeriod({ ...rare, rows: rare.rows.filter((_, i) => i % 7 === 0) }), 'last:90');
  assert.equal(defaultPeriod({ ...rare, rows: rare.rows.filter((_, i) => i % 30 === 0) }), 'all');
});

test('a link only sets what the sheet still has', () => {
  const link = new URLSearchParams('period=last%3A90&f8=Atlantis');
  assert.equal(fromLink(link, 'period', ['all', 'last:90'], 'all'), 'last:90');
  assert.equal(fromLink(link, 'f8', ['Europe'], ''), '');
  assert.equal(fromLink(link, 'measure', ['f2'], 'f2'), 'f2');
});
