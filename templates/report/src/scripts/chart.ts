import { CategoryScale, Chart, LinearScale, LineController, LineElement, PointElement, Tooltip } from 'chart.js';
import type { Point, Step } from '../lib/analyze.ts';
import type { Column } from '../lib/data.ts';
import { formatDate, formatNumber, formatPoint } from '../lib/format.ts';
import { color } from '../lib/theme.ts';

Chart.register(CategoryScale, LinearScale, LineController, LineElement, PointElement, Tooltip);

export interface LineInput {
  points: Point[];
  step: Step;
  measure?: Column;
  currency?: string;
}

export function drawLine(canvas: HTMLCanvasElement, { points, step, measure, currency }: LineInput): Chart {
  const accent = color('--accent');
  const page = color('--page');
  const ink = color('--ink-2');
  const largest = Math.max(...points.map((p) => Math.abs(p.value ?? 0)));
  const font = { family: getComputedStyle(document.body).fontFamily, size: 13 };

  return new Chart(canvas, {
    type: 'line',
    data: {
      labels: points.map((p) => p.label),
      datasets: [{
        data: points.map((p) => p.value),
        clip: 8, // let the first and last markers draw past the plot edge
        borderColor: accent,
        borderWidth: 2.5,
        borderJoinStyle: 'round',
        segment: { borderDash: ({ p0DataIndex, p1DataIndex }) => (points[p0DataIndex].partial || points[p1DataIndex].partial ? [5, 5] : undefined) },
        pointRadius: points.length <= 31 ? 4 : 0,
        pointHoverRadius: 6,
        pointBackgroundColor: accent,
        pointBorderColor: page,
        pointBorderWidth: 2,
        pointHoverBackgroundColor: accent,
        pointHoverBorderColor: page,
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
          ticks: { color: ink, font, maxTicksLimit: 5, callback: (v) => formatNumber(Number(v), measure, currency, largest >= 10_000) },
        },
      },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: color('--ink'),
          titleColor: page,
          bodyColor: page,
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
