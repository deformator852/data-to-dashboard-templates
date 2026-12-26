// Builds the report from data.json. Nothing here knows the names of the columns: what to show follows from the types.
import type { Chart } from 'chart.js';
import {
  aggregate, applyFilters, breakdown, currencies, defaultPeriod, periodOptions, trend,
  type Filters, type Point, type Span, type Step,
} from '../lib/analyze.ts';
import { createModel, type Cell, type Column, type DashboardData } from '../lib/data.ts';
import { byId as $, el, select, watchOverflow } from '../lib/dom.ts';
import { formatCell, formatDate, formatHeadline, formatNumber, formatPoint, measureName, partialNote } from '../lib/format.ts';
import { followLinks, fromLink, readLink, writeLink } from '../lib/link.ts';
import { setupTheme } from '../lib/theme.ts';
import { drawLine } from './chart.ts';

const PERIOD_MIN_ROWS = 20; // a shorter table is read as a whole
const FIRST_RECORDS = 15;
const MORE_RECORDS = 100;
const PRINT_MAX_COLUMNS = 8; // a wider table does not fit on paper

let redraw = () => {};

const measureKey = (m?: Column) => m?.key ?? 'records';

const isNumber = (c: Column) => ['money', 'number', 'percent'].includes(c.type);

function part(title: string, note: string | undefined, ...content: Node[]) {
  return el('section', { className: 'part' },
    el('div', { className: 'side' }, el('h2', {}, title), ...(note ? [el('p', {}, note)] : [])),
    el('div', {}, ...content));
}

function start(data: DashboardData) {
  const model = createModel(data);
  const { rows, columns, measures, dimensions, date, currency } = model;
  const codes = currencies(model);
  const enough = rows.length >= PERIOD_MIN_ROWS;
  const opening = enough ? defaultPeriod(model, codes[0]) : 'all';
  const link = readLink();
  const filters: Filters = { period: opening, currency: fromLink(link, 'currency', codes, codes[0]), values: {} };
  let measure: Column | undefined = measures[0];
  let current: Cell[][] = [];
  let span: Span | undefined;
  let shown = FIRST_RECORDS;
  let chart: Chart | undefined;
  let line: { canvas: HTMLCanvasElement; points: Point[]; step: Step } | undefined;

  const formatAs = (value: number | null, m?: Column) => (value === null ? '–' : formatNumber(value, m, filters.currency));
  const format = (value: number | null) => formatAs(value, measure);
  const previousDays = () => `the previous ${filters.period.split(':')[1]} days`;

  function renderFilters() {
    const controls: HTMLElement[] = [];
    const choices = [...measures, undefined];
    if (measures.length) {
      const keys = choices.map(measureKey);
      measure = choices[keys.indexOf(fromLink(link, 'measure', keys, measureKey(measure)))];
      controls.push(select('Report on', choices.map((m, i) => ({ value: String(i), label: measureName(m) })), (v) => {
        measure = choices[Number(v)];
        update();
      }, String(choices.indexOf(measure))));
    }
    const periods = enough ? periodOptions(model) : [];
    if (periods.length) {
      filters.period = fromLink(link, 'period', periods.map((p) => p.value), opening);
      controls.push(select('Period', periods, (v) => { filters.period = v; update(); }, filters.period));
    }
    // No "all" option: amounts in different currencies cannot be added up.
    if (codes.length > 1) controls.push(select(currency!.label, codes.map((c) => ({ value: c, label: c })), (v) => { filters.currency = v; update(); }, filters.currency));
    $('filters').replaceChildren(...controls);
    $('filters').hidden = !controls.length;
  }

  /** The dates that the chosen records really cover, and the currency, so that a printed page explains itself. */
  function scope() {
    const parts: string[] = [];
    if (date) {
      let from = '';
      let to = '';
      for (const row of current) {
        const day = row[date.index];
        if (typeof day !== 'string') continue;
        if (!from || day < from) from = day;
        if (day > to) to = day;
      }
      if (from) parts.push(from === to ? `${formatDate(from)}.` : `${formatDate(from)} to ${formatDate(to)}.`);
    }
    if (codes.length > 1) parts.push(`Only records in ${filters.currency}.`);
    return parts;
  }

  function renderLead(previous: Cell[][] | null) {
    const value = aggregate(current, measure);
    // An average only comes from the records that have a value.
    const counted = measure?.aggregate === 'average' && value !== null ? current.filter((r) => r[measure!.index] !== null).length : current.length;
    const count = `${formatNumber(counted)} ${counted === 1 ? 'record' : 'records'}`;
    if (!current.length) {
      $('headline').textContent = 'No records in this period';
    } else if (!measure) {
      $('headline').textContent = count;
    } else {
      const name = measure.aggregate === 'average' || /^total\b/i.test(measure.label) ? measureName(measure) : `Total ${measure.label}`;
      $('headline').textContent = value === null ? `${name}: no values in ${count}` : `${name}: ${formatHeadline(value, measure, filters.currency)} across ${count}`;
    }
    const text = scope();
    const before = previous && aggregate(previous, measure);
    if (value !== null && before) {
      const change = (value - before) / Math.abs(before);
      const size = formatNumber(Math.abs(change), { type: 'percent' });
      text.push(change === 0 ? `The same as in ${previousDays()}.` : `${size} ${change > 0 ? 'more' : 'less'} than in ${previousDays()}.`);
    }
    $('context').textContent = text.join(' ');
  }

  function trendPart() {
    line = undefined;
    if (!date) return [];
    const { step, points } = trend(current, date, measure, span);
    if (points.length < 2) return [];
    const canvas = el('canvas');
    canvas.setAttribute('role', 'img');
    line = { canvas, points, step };
    const title = measure?.chartTitle ?? `${measureName(measure)} by ${step}`;
    canvas.setAttribute('aria-label', `${title}. The values are in the table below the chart.`);
    const highest = points.reduce((a, b) => ((b.value ?? -Infinity) > (a.value ?? -Infinity) ? b : a));
    const incomplete = partialNote(points, step);
    const note = [measure?.chartTitle && `By ${step}.`, measure?.description, `Highest: ${formatDate(highest.label, step)}, ${format(highest.value)}.`, incomplete && `Dashed: ${incomplete[0].toLowerCase()}${incomplete.slice(1)}`];
    return [part(title, note.filter(Boolean).join(' '),
      el('div', { className: 'plot' }, canvas),
      el('details', {}, el('summary', {}, 'View as table'), el('div', { className: 'table-scroll short' },
        el('table', {},
          el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, date.label), el('th', { scope: 'col', className: 'num' }, measureName(measure)))),
          el('tbody', {}, ...points.map((p) => el('tr', {}, el('td', {}, formatPoint(p, step)), el('td', { className: 'num' }, format(p.value)))))))))];
  }

  /** A ranking: the bars are part of the table, so the numbers are always next to them. */
  function rankingPart(dimension: Column) {
    const points = breakdown(current, dimension, measure);
    if (points.length < 2) return [];
    const values = points.map((p) => p.value ?? 0);
    const largest = Math.max(...values.map(Math.abs));
    const sum = values.reduce((a, b) => a + b, 0);
    // Averages have no total, and with negative values the shares would not add up to 100%.
    const shares = measure?.aggregate !== 'average' && sum > 0 && values.every((v) => v >= 0);
    const table = el('table', { className: 'ranking' },
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, dimension.label),
        el('td', {}),
        el('th', { scope: 'col', className: 'num' }, measureName(measure)),
        ...(shares ? [el('th', { scope: 'col', className: 'num' }, 'Share')] : []))),
      el('tbody', {}, ...points.map((p, i) => {
        const bar = el('span', { className: values[i] < 0 ? 'bar negative' : 'bar' });
        bar.style.inlineSize = `${largest ? (Math.abs(values[i]) / largest) * 100 : 0}%`;
        return el('tr', {},
          el('th', { scope: 'row' }, p.label),
          el('td', { className: 'track' }, ...(values[i] ? [bar] : [])),
          el('td', { className: 'num' }, format(p.value)),
          ...(shares ? [el('td', { className: 'num share' }, formatNumber(values[i] / sum, { type: 'percent' }))] : []));
      })));
    return [part(`By ${dimension.label}`, dimension.description, table)];
  }

  function figuresPart(previous: Cell[][] | null) {
    if (measures.length < 2) return [];
    const table = el('table', {},
      el('thead', {}, el('tr', {},
        el('th', { scope: 'col' }, 'Figure'),
        el('th', { scope: 'col', className: 'num' }, 'Value'),
        ...(previous ? [el('th', { scope: 'col', className: 'num' }, 'Before'), el('th', { scope: 'col', className: 'num' }, 'Change')] : []))),
      el('tbody', {}, ...[...measures, undefined].map((m) => {
        const value = aggregate(current, m);
        const before = previous && aggregate(previous, m);
        const change = value !== null && before ? (value - before) / Math.abs(before) : null;
        return el('tr', {},
          el('th', { scope: 'row' }, measureName(m), ...(m?.description ? [el('small', {}, m.description)] : [])),
          el('td', { className: 'num' }, formatAs(value, m)),
          ...(previous ? [
            el('td', { className: 'num' }, formatAs(before, m)),
            el('td', { className: 'num' }, change === null ? '–' : `${change > 0 ? '+' : change < 0 ? '−' : ''}${formatNumber(Math.abs(change), { type: 'percent' })}`),
          ] : []));
      })));
    return [part('All figures', previous ? `Compared with ${previousDays()}.` : 'Totals and averages of the same records.', table)];
  }

  function renderRecords() {
    const visible = current.slice(0, shown);
    $('records').hidden = !current.length;
    $('records').classList.toggle('no-print', columns.length > PRINT_MAX_COLUMNS);
    $('count').textContent = `${formatNumber(visible.length)} of ${formatNumber(current.length)}`;
    $('head').replaceChildren(el('tr', {}, ...columns.map((c) =>
      el('th', { scope: 'col', className: isNumber(c) ? 'num' : '', title: c.description ?? '' }, c.label))));
    $('body').replaceChildren(...visible.map((row) => {
      const code = currency ? String(row[currency.index]) : undefined;
      return el('tr', {}, ...columns.map((c) =>
        el('td', { className: isNumber(c) ? 'num' : c.type === 'date' ? 'nowrap' : '' }, formatCell(row[c.index], c, code))));
    }));
    const next = Math.min(MORE_RECORDS, current.length - visible.length);
    $('more').hidden = next <= 0;
    $('more').textContent = `Show ${formatNumber(next)} more`;
  }

  function draw() {
    chart?.destroy();
    chart = line && drawLine(line.canvas, { ...line, measure, currency: filters.currency });
  }

  function update() {
    const selection = applyFilters(model, filters);
    current = selection.rows;
    span = selection.span;
    shown = FIRST_RECORDS;
    renderLead(selection.previous);
    $('parts').replaceChildren(...(current.length ? [
      ...trendPart(),
      ...dimensions.flatMap(rankingPart),
      ...figuresPart(selection.previous),
    ] : []));
    draw();
    renderRecords();
    const state: [string, string][] = [];
    if (filters.period !== opening) state.push(['period', filters.period]);
    if (filters.currency && filters.currency !== codes[0]) state.push(['currency', filters.currency]);
    if (measure !== measures[0]) state.push(['measure', measureKey(measure)]);
    writeLink(state);
  }

  $('more').addEventListener('click', () => { shown += MORE_RECORDS; renderRecords(); });
  $('sideways').textContent = `Scroll sideways to see all ${columns.length} columns`;
  watchOverflow($('records-table'), (scrolls) => { $('sideways').hidden = !scrolls; });
  renderFilters();
  $('loading').hidden = true;
  $('report').hidden = false;
  update();
  redraw = draw;
  followLinks();
  document.fonts.ready.then(draw); // the canvas does not wait for the font by itself

  // Paper is white: print the light theme, then go back.
  const root = document.documentElement;
  let theme: string | undefined;
  window.addEventListener('beforeprint', () => {
    theme = root.dataset.theme;
    root.dataset.theme = 'light';
    draw();
  });
  window.addEventListener('afterprint', () => {
    if (theme) root.dataset.theme = theme;
    else delete root.dataset.theme;
    draw();
  });
  $('print').hidden = false;
  $('print').addEventListener('click', () => window.print());
}

setupTheme($('theme'), () => redraw());

try {
  const response = await fetch(document.body.dataset.source!);
  if (!response.ok) throw new Error(`data.json: status ${response.status}`);
  start(await response.json());
} catch (error) {
  console.error(error);
  $('loading').textContent = 'The data could not be loaded. Reload the page to try again.';
}
