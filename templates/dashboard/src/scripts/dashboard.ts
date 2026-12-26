// Builds the page from data.json. Nothing here knows the names of the columns: what to show follows from the types.
import type { Chart } from 'chart.js';
import {
  aggregate, applyFilters, breakdown, currencies, defaultPeriod, distinct, periodOptions, searchRows, sortRows, trend,
  type Filters, type Point, type Span, type Step,
} from '../lib/analyze.ts';
import { createModel, type Cell, type Column, type DashboardData } from '../lib/data.ts';
import { byId as $, el, select, watchOverflow } from '../lib/dom.ts';
import { formatCell, formatHeadline, formatNumber, formatPoint, measureName, partialNote } from '../lib/format.ts';
import { followLinks, fromLink, readLink, writeLink } from '../lib/link.ts';
import { setupTheme } from '../lib/theme.ts';
import { drawChart } from './charts.ts';

const FILTER_MIN_ROWS = 20; // below this a filter only gets in the way
const MAX_FILTERS = 4;
const MAX_OPTIONS = 100;
const MAX_KPIS = 6;
const PAGE_SIZE = 50;

let redraw = () => {};

const measureKey = (m?: Column) => m?.key ?? 'records';

function start(data: DashboardData) {
  const model = createModel(data);
  const { rows, columns, measures, dimensions, date, currency } = model;
  const codes = currencies(model);
  const enough = rows.length >= FILTER_MIN_ROWS;
  const opening = enough ? defaultPeriod(model, codes[0]) : 'all';
  const filters: Filters = { period: opening, currency: codes[0], values: {} };
  const link = readLink();
  let measure: Column | undefined = measures[0];
  let span: Span | undefined;
  let sort: { column: Column; descending: boolean } | null = null;
  let query = '';
  let page = 0;
  let charts: Chart[] = [];

  function renderFilters() {
    const bar = $('filters');
    const controls: HTMLElement[] = [];

    const periods = enough ? periodOptions(model) : [];
    if (periods.length) {
      filters.period = fromLink(link, 'period', periods.map((p) => p.value), opening);
      controls.push(select('Period', periods, (v) => { filters.period = v; update(); }, filters.period));
    }

    if (currency) {
      filters.currency = fromLink(link, 'currency', codes, codes[0]);
      // No "all" option: amounts in different currencies cannot be added up.
      if (codes.length > 1) controls.push(select(currency.label, codes.map((code) => ({ value: code, label: code })), (v) => { filters.currency = v; update(); }, filters.currency));
    }

    if (enough) {
      for (const d of dimensions.slice(0, MAX_FILTERS)) {
        const values = distinct(rows, d);
        if (values.length > MAX_OPTIONS) continue;
        filters.values[d.key] = fromLink(link, d.key, values, '');
        const name = (v: string) => (d.type === 'boolean' ? (v === 'true' ? 'Yes' : 'No') : v);
        controls.push(select(d.label, [{ value: '', label: 'All' }, ...values.map((v) => ({ value: v, label: name(v) }))], (v) => {
          filters.values[d.key] = v;
          update();
        }, filters.values[d.key]));
      }
    }

    const choices = [...measures, undefined];
    if (choices.length > 1 && (date || dimensions.length)) {
      const keys = choices.map(measureKey);
      measure = choices[keys.indexOf(fromLink(link, 'measure', keys, measureKey(measure)))];
      controls.push(select('Charts show', choices.map((m, i) => ({ value: String(i), label: measureName(m) })), (v) => {
        measure = choices[Number(v)];
        update();
      }, String(choices.indexOf(measure))));
    }
    bar.replaceChildren(...controls);
    bar.hidden = !controls.length;
  }

  function saveLink() {
    const state: [string, string][] = Object.entries(filters.values).filter(([, v]) => v);
    if (measure !== measures[0]) state.unshift(['measure', measureKey(measure)]);
    if (filters.currency && filters.currency !== codes[0]) state.unshift(['currency', filters.currency]);
    if (filters.period !== opening) state.unshift(['period', filters.period]);
    writeLink(state);
  }

  function renderKpis(current: Cell[][], previous: Cell[][] | null) {
    // The main measure first, then totals, then averages.
    const [main, ...others] = measures;
    const ordered = others.sort((a, b) => Number(a.aggregate === 'average') - Number(b.aggregate === 'average'));
    const list = [main, ...ordered].filter((m) => m !== undefined).slice(0, MAX_KPIS - 1) as (Column | undefined)[];
    list.push(undefined);
    $('kpis').replaceChildren(...list.map((m) => {
      const value = aggregate(current, m);
      const card = el('div', { className: 'card', title: m?.description ?? '' },
        el('dt', {}, m ? measureName(m) : 'Records'),
        el('dd', {}, value === null ? '–' : formatHeadline(value, m, filters.currency)));
      const before = previous && aggregate(previous, m);
      if (value !== null && before) {
        const change = (value - before) / Math.abs(before);
        const sign = change > 0 ? '▲' : change < 0 ? '▼' : '';
        card.append(el('dd', { className: 'delta' }, `${sign} ${formatNumber(Math.abs(change), { type: 'percent' })} vs previous ${filters.period.split(':')[1]} days`));
      }
      return card;
    }));
  }

  function chartCard(title: string, caption: string | undefined, labelHeader: string, points: Point[], step?: Step) {
    const name = measureName(measure);
    const canvas = el('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${title}. The values are in the table below the chart.`);
    const plot = el('div', { className: 'plot' }, canvas);
    plot.style.height = `${step ? 280 : points.length * 36 + 40}px`;
    const table = el('table', {},
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, labelHeader), el('th', { scope: 'col', className: 'num' }, name))),
      el('tbody', {}, ...points.map((p) => el('tr', {},
        el('td', {}, step ? formatPoint(p, step) : p.label),
        el('td', { className: 'num' }, p.value === null ? '–' : formatNumber(p.value, measure, filters.currency))))));
    const card = el('section', { className: step ? 'card wide' : 'card' },
      el('div', { className: 'chart-head' }, el('h2', {}, title), ...(caption ? [el('p', {}, caption)] : [])), plot,
      el('details', {}, el('summary', {}, 'View as table'), el('div', { className: 'table-scroll' }, table)));
    return { card, draw: () => drawChart(canvas, { points, step, measure, currency: filters.currency }) };
  }

  function renderCharts(current: Cell[][]) {
    charts.forEach((c) => c.destroy());
    const name = measureName(measure);
    const cards: ReturnType<typeof chartCard>[] = [];
    if (date) {
      const { step, points } = trend(current, date, measure, span);
      if (points.length > 1) {
        const title = measure?.chartTitle;
        const note = partialNote(points, step);
        const caption = [title && `By ${step}.`, measure?.description, note && `Dashed: ${note[0].toLowerCase()}${note.slice(1)}`].filter(Boolean).join(' ');
        cards.push(chartCard(title ?? `${name} by ${step}`, caption, date.label, points, step));
      }
    }
    for (const d of dimensions) {
      const points = breakdown(current, d, measure);
      // One bar is not a comparison. It is left when a filter picks a single value.
      if (points.length > 1) cards.push(chartCard(`${name} by ${d.label}`, d.description, d.label, points));
    }
    $('charts').dataset.bars = String(cards.filter((c) => !c.card.classList.contains('wide')).length);
    $('charts').replaceChildren(...cards.map((c) => c.card));
    charts = cards.map((c) => c.draw());
  }

  let tableRows: Cell[][] = [];
  function renderTable() {
    const found = searchRows(tableRows, query);
    const sorted = sort ? sortRows(found, sort.column, sort.descending) : found;
    const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    const isNumber = (c: Column) => ['money', 'number', 'percent'].includes(c.type);

    $('head').replaceChildren(el('tr', {}, ...columns.map((c) => {
      const active = sort?.column === c;
      const th = el('th', { scope: 'col', className: isNumber(c) ? 'num' : '' },
        el('button', {
          type: 'button',
          title: c.description ?? '',
          onclick: () => {
            sort = { column: c, descending: active ? !sort!.descending : isNumber(c) || c.type === 'date' };
            page = 0;
            renderTable();
          },
        }, `${c.label}${active ? (sort!.descending ? ' ↓' : ' ↑') : ''}`));
      if (active) th.setAttribute('aria-sort', sort!.descending ? 'descending' : 'ascending');
      return th;
    })));
    $('body').replaceChildren(...visible.map((row) => {
      const code = currency ? String(row[currency.index]) : undefined;
      return el('tr', {}, ...columns.map((c) =>
        el('td', { className: isNumber(c) ? 'num' : c.type === 'date' ? 'nowrap' : '' }, formatCell(row[c.index], c, code))));
    }));
    $('count').textContent = sorted.length
      ? `${formatNumber(page * PAGE_SIZE + 1)}–${formatNumber(page * PAGE_SIZE + visible.length)} of ${formatNumber(sorted.length)}`
      : 'No records match';
    $('pager').hidden = pages === 1;
    $<HTMLButtonElement>('prev').disabled = page === 0;
    $<HTMLButtonElement>('next').disabled = page === pages - 1;
  }

  function update() {
    const { rows: current, previous, ...rest } = applyFilters(model, filters);
    span = rest.span;
    tableRows = current;
    page = 0;
    $('nothing').hidden = current.length > 0;
    renderKpis(current, previous);
    renderCharts(current);
    renderTable();
    saveLink();
  }

  $('search').hidden = rows.length < FILTER_MIN_ROWS;
  $<HTMLInputElement>('search').addEventListener('input', (e) => {
    query = (e.target as HTMLInputElement).value;
    page = 0;
    renderTable();
  });
  $('prev').addEventListener('click', () => { page -= 1; renderTable(); });
  $('next').addEventListener('click', () => { page += 1; renderTable(); });

  renderFilters();
  update();
  $('sideways').textContent = `Scroll sideways to see all ${columns.length} columns`;
  watchOverflow($('records-table'), (scrolls) => { $('sideways').hidden = !scrolls; });
  $('loading').hidden = true;
  $('dashboard').hidden = false;
  redraw = () => renderCharts(tableRows);
  followLinks();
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
