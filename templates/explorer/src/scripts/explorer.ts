// Builds the page from data.json. Nothing here knows the names of the columns: what to show follows from the types.
import type { Chart } from 'chart.js';
import {
  aggregate, applyFilters, currencies, distinct, periodOptions, searchRows, sortRows, trend,
  type Filters, type Span,
} from '../lib/analyze.ts';
import { createModel, type Cell, type Column, type DashboardData } from '../lib/data.ts';
import { byId as $, el, select } from '../lib/dom.ts';
import { formatCell, formatHeadline, formatNumber, measureName, partialNote } from '../lib/format.ts';
import { followLinks, fromLink, readLink, writeLink } from '../lib/link.ts';
import { setupTheme } from '../lib/theme.ts';
import { drawColumns } from './chart.ts';

const MAX_FIGURES = 9;
const MAX_VALUES = 200; // a longer list is for the search
const FIRST_VALUES = 7;
const PAGE_SIZE = 100;

let redraw = () => {};

const measureKey = (m?: Column) => m?.key ?? 'records';
const isNumber = (c: Column) => ['money', 'number', 'percent'].includes(c.type);

interface Facet {
  column: Column;
  chosen: Set<string>;
  options: { value: string; label: string; input: HTMLInputElement; count: HTMLElement; row: HTMLElement }[];
}

function start(data: DashboardData) {
  const model = createModel(data);
  const { rows, columns, measures, dimensions, date, currency } = model;
  const codes = currencies(model);
  const link = readLink();
  // This page is for finding records, so it opens with all of them.
  const filters: Filters = { period: 'all', currency: fromLink(link, 'currency', codes, codes[0]), values: {} };
  const facets: Facet[] = [];
  const choices = [...measures.slice(0, MAX_FIGURES - 1), undefined];
  let measure = choices[choices.map(measureKey).indexOf(fromLink(link, 'measure', choices.map(measureKey), measureKey(measures[0])))];
  let span: Span | undefined;
  let sort: { column: Column; descending: boolean } | null = null;
  let query = link.get('search') ?? '';
  let page = 0;
  let found: Cell[][] = [];
  let chart: Chart | undefined;

  function buildSelects() {
    const controls: HTMLElement[] = [];
    const periods = periodOptions(model);
    if (periods.length) {
      filters.period = fromLink(link, 'period', periods.map((p) => p.value), 'all');
      controls.push(select('Period', periods, (v) => { filters.period = v; update(); }, filters.period));
    }
    // No "all" option: amounts in different currencies cannot be added up.
    if (codes.length > 1) controls.push(select(currency!.label, codes.map((c) => ({ value: c, label: c })), (v) => { filters.currency = v; update(); }, filters.currency));
    $('selects').replaceChildren(...controls);
  }

  /** The lists are built once and only their counts change, so the keyboard focus stays in place. */
  function buildFacets() {
    for (const column of dimensions) {
      const values = distinct(rows, column);
      if (values.length < 2 || values.length > MAX_VALUES) continue;
      const total = new Map<string, number>();
      for (const row of rows) total.set(String(row[column.index]), (total.get(String(row[column.index])) ?? 0) + 1);
      values.sort((a, b) => total.get(b)! - total.get(a)!);

      const facet: Facet = { column, chosen: new Set(link.getAll(column.key).filter((v) => values.includes(v))), options: [] };
      const list = el('div', { className: 'options' });
      for (const [i, value] of values.entries()) {
        const label = column.type === 'boolean' ? (value === 'true' ? 'Yes' : 'No') : value;
        const input = el('input', {
          type: 'checkbox',
          checked: facet.chosen.has(value),
          onchange: () => {
            if (input.checked) facet.chosen.add(value);
            else facet.chosen.delete(value);
            update();
          },
        });
        const count = el('span', { className: 'count' });
        const row = el('label', { className: 'option', hidden: i >= FIRST_VALUES && !input.checked }, input, el('span', { className: 'name' }, label), count);
        facet.options.push({ value, label, input, count, row });
        list.append(row);
      }
      const box = el('fieldset', {}, el('legend', { title: column.description ?? '' }, column.label), list);
      if (values.length > FIRST_VALUES) {
        const more = el('button', {
          type: 'button', className: 'link',
          onclick: () => {
            const open = more.getAttribute('aria-expanded') !== 'true';
            more.setAttribute('aria-expanded', String(open));
            more.textContent = open ? 'Show fewer' : `Show all ${values.length}`;
            // A chosen value never disappears from view.
            facet.options.forEach((o, i) => { o.row.hidden = !open && i >= FIRST_VALUES && !o.input.checked; });
          },
        }, `Show all ${values.length}`);
        more.setAttribute('aria-expanded', 'false');
        box.append(more);
      }
      facets.push(facet);
      $('facets').append(box);
    }
  }

  const passes = (row: Cell[], except?: Facet) =>
    facets.every((f) => f === except || !f.chosen.size || (row[f.column.index] !== null && f.chosen.has(String(row[f.column.index]))));

  function renderFacets(base: Cell[][]) {
    for (const facet of facets) {
      // Counts ignore the choice in their own list, so they tell what adding a value would bring.
      const counts = new Map<string, number>();
      for (const row of base) {
        if (!passes(row, facet)) continue;
        const value = String(row[facet.column.index]);
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
      const largest = Math.max(1, ...facet.options.map((o) => counts.get(o.value) ?? 0));
      for (const o of facet.options) {
        const n = counts.get(o.value) ?? 0;
        o.count.textContent = formatNumber(n);
        o.row.style.setProperty('--size', `${(n / largest) * 100}%`);
        o.row.classList.toggle('none', n === 0);
      }
    }
  }

  function renderChips() {
    const chips = facets.flatMap((f) => f.options.filter((o) => f.chosen.has(o.value)).map((o) => {
      const chip = el('button', { type: 'button', className: 'chip', onclick: () => { o.input.checked = false; f.chosen.delete(o.value); update(); } }, `${f.column.label}: ${o.label} ×`);
      chip.setAttribute('aria-label', `Remove filter ${f.column.label}: ${o.label}`);
      return chip;
    }));
    if (chips.length > 1) {
      chips.push(el('button', {
        type: 'button', className: 'link',
        onclick: () => {
          facets.forEach((f) => { f.chosen.clear(); f.options.forEach((o) => { o.input.checked = false; }); });
          update();
        },
      }, 'Remove all'));
    }
    $('chips').replaceChildren(...chips);
    const n = facets.reduce((sum, f) => sum + f.chosen.size, 0);
    $('toggle').textContent = n ? `Filters (${n})` : 'Filters';
  }

  /** The figures double as the switch for the chart below them. */
  function renderFigures() {
    $('figures').replaceChildren(...choices.map((m) => {
      const value = aggregate(found, m);
      const content = [
        el('span', { className: 'label' }, m ? measureName(m) : 'Records'),
        el('span', { className: 'value' }, value === null ? '–' : formatHeadline(value, m, filters.currency)),
      ];
      if (!date) return el('div', { className: 'figure', title: m?.description ?? '' }, ...content);
      const button = el('button', {
        type: 'button', className: 'figure', title: m?.description ?? '',
        onclick: () => {
          measure = m;
          renderFigures();
          draw();
          saveLink();
          $('figures').querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
        },
      }, ...content);
      button.setAttribute('aria-pressed', String(m === measure));
      return button;
    }));
  }

  function draw() {
    chart?.destroy();
    chart = undefined;
    const { step, points } = date ? trend(found, date, measure, span) : { step: 'day' as const, points: [] };
    const note = points.length < 2 ? '' : partialNote(points, step);
    $('timeline').hidden = points.length < 2;
    $('note').hidden = !note;
    $('note').textContent = note && `Pale: ${note[0].toLowerCase()}${note.slice(1)}`;
    if (points.length < 2) return;
    $('chart').setAttribute('aria-label', `${measureName(measure)} by ${step}. The records are in the table below.`);
    chart = drawColumns($<HTMLCanvasElement>('chart'), { points, step, measure, currency: filters.currency });
  }

  function openRecord(row: Cell[]) {
    const code = currency ? String(row[currency.index]) : undefined;
    $('record-title').textContent = formatCell(row[0], columns[0], code);
    $('record-fields').replaceChildren(...columns.map((c) =>
      el('div', {}, el('dt', { title: c.description ?? '' }, c.label), el('dd', {}, formatCell(row[c.index], c, code)))));
    $<HTMLDialogElement>('record').showModal();
  }

  function renderTable() {
    const sorted = sort ? sortRows(found, sort.column, sort.descending) : found;
    const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
    page = Math.min(page, pages - 1);
    const visible = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    $('head').replaceChildren(el('tr', {}, ...columns.map((c) => {
      const active = sort?.column === c;
      const th = el('th', { scope: 'col', className: isNumber(c) ? 'num' : '' }, el('button', {
        type: 'button',
        title: c.description ?? '',
        onclick: () => {
          sort = { column: c, descending: active ? !sort!.descending : isNumber(c) || c.type === 'date' };
          page = 0;
          renderTable();
          $('head').querySelectorAll('button')[c.index].focus();
        },
      }, `${c.label}${active ? (sort!.descending ? ' ↓' : ' ↑') : ''}`));
      if (active) th.setAttribute('aria-sort', sort!.descending ? 'descending' : 'ascending');
      return th;
    })));
    $('body').replaceChildren(...visible.map((row) => {
      const code = currency ? String(row[currency.index]) : undefined;
      return el('tr', { onclick: () => { if (!getSelection()?.toString()) openRecord(row); } }, ...columns.map((c, i) => {
        const text = formatCell(row[c.index], c, code);
        // The button makes the row reachable with the keyboard.
        return el('td', { className: isNumber(c) ? 'num' : '', title: text.length > 40 ? text : '' }, i === 0 ? el('button', { type: 'button' }, text) : text);
      }));
    }));
    $('scroll').scrollTop = 0;
    $('nothing').hidden = sorted.length > 0;
    $('count').textContent = sorted.length === rows.length
      ? `${formatNumber(rows.length)} records`
      : `${formatNumber(sorted.length)} of ${formatNumber(rows.length)} records`;
    $('pager').hidden = pages === 1;
    $('page').textContent = `Page ${page + 1} of ${pages}`;
    $<HTMLButtonElement>('prev').disabled = page === 0;
    $<HTMLButtonElement>('next').disabled = page === pages - 1;
  }

  function saveLink() {
    const state: [string, string][] = [];
    if (query) state.push(['search', query]);
    if (filters.period !== 'all') state.push(['period', filters.period]);
    if (filters.currency && filters.currency !== codes[0]) state.push(['currency', filters.currency]);
    if (measure !== measures[0]) state.push(['measure', measureKey(measure)]);
    for (const f of facets) for (const value of f.chosen) state.push([f.column.key, value]);
    writeLink(state);
  }

  function update() {
    const selection = applyFilters(model, filters);
    span = selection.span;
    const base = searchRows(selection.rows, query);
    found = base.filter((row) => passes(row));
    page = 0;
    renderFacets(base);
    renderChips();
    renderFigures();
    draw();
    renderTable();
    saveLink();
  }

  $<HTMLInputElement>('search').value = query;
  $<HTMLInputElement>('search').addEventListener('input', (e) => { query = (e.target as HTMLInputElement).value; update(); });
  $('prev').addEventListener('click', () => { page -= 1; renderTable(); });
  $('next').addEventListener('click', () => { page += 1; renderTable(); });
  $('close').addEventListener('click', () => $<HTMLDialogElement>('record').close());
  // A click on the dimmed page around the record closes it too.
  $('record').addEventListener('click', (e) => { if (e.target === $('record')) $<HTMLDialogElement>('record').close(); });
  $('toggle').addEventListener('click', () => {
    const open = $('filters').classList.toggle('open');
    $('toggle').setAttribute('aria-expanded', String(open));
  });

  buildSelects();
  buildFacets();
  $('toggle').hidden = !$('selects').childElementCount && !facets.length;
  $('loading').hidden = true;
  $('explorer').hidden = false;
  update();
  redraw = draw;
  followLinks();
  document.fonts.ready.then(draw); // the canvas does not wait for the font by itself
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
