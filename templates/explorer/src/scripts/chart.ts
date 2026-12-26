import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import type { Point, Step } from '../lib/analyze.ts';
import type { Column } from '../lib/data.ts';
import { formatDate, formatNumber, formatPoint } from '../lib/format.ts';
import { color } from '../lib/theme.ts';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

export interface ColumnsInput {
  points: Point[];
  step: Step;
  measure?: Column;
  currency?: string;
}

export function drawColumns(canvas: HTMLCanvasElement, { points, step, measure, currency }: ColumnsInput): Chart {
  const ink = color('--ink-2');
  const surface = color('--surface');
  const largest = Math.max(...points.map((p) => Math.abs(p.value ?? 0)));
  const font = { family: getComputedStyle(document.body).fontFamily, size: 13 };

  return new Chart(canvas, {
    type: 'bar',
    data: {
      labels: points.map((p) => p.label),
      datasets: [{
        data: points.map((p) => p.value),
        backgroundColor: points.map((p) => (p.partial ? color('--tint') : color('--accent'))),
        hoverBackgroundColor: color('--accent-hover'),
        borderColor: color('--accent'),
        borderWidth: points.map((p) => (p.partial ? 1 : 0)),
        borderRadius: 3,
        categoryPercentage: 1,
        barPercentage: 0.82,
        maxBarThickness: 32,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', axis: 'x', intersect: false },
      scales: {
        x: {
          border: { color: color('--axis') },
          grid: { display: false },
          ticks: {
            color: ink, font, autoSkipPadding: 28, maxRotation: 0,
            callback: (index) => formatDate(points[Number(index)].label, step === 'week' ? 'day' : step),
          },
        },
        y: {
          beginAtZero: true,
          border: { display: false },
          grid: { color: color('--rule') },
          ticks: { color: ink, font, maxTicksLimit: 4, callback: (v) => formatNumber(Number(v), measure, currency, largest >= 10_000) },
        },
      },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: color('--ink'),
          titleColor: surface,
          bodyColor: surface,
          titleFont: font,
          bodyFont: font,
          padding: 10,
          callbacks: {
            title: ([item]) => formatPoint(points[item.dataIndex], step),
            label: (item) => formatNumber(points[item.dataIndex].value ?? 0, measure, currency),
          },
        },
      },
    },
  });
}
