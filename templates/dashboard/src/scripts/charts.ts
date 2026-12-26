import {
  BarController, BarElement, CategoryScale, Chart, Filler, LinearScale,
  LineController, LineElement, PointElement, Tooltip,
  type ChartConfiguration, type Plugin,
} from 'chart.js';
import type { Point, Step } from '../lib/analyze.ts';
import type { Column } from '../lib/data.ts';
import { formatDate, formatNumber, formatPoint } from '../lib/format.ts';
import { color } from '../lib/theme.ts';

Chart.register(
  BarController, BarElement, CategoryScale, Filler, LinearScale,
  LineController, LineElement, PointElement, Tooltip,
);

export interface ChartInput {
  points: Point[];
  /** Set for a line over time, absent for bars. */
  step?: Step;
  measure?: Column;
  currency?: string;
}

const shorten = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

const crosshair: Plugin = {
  id: 'crosshair',
  beforeDatasetsDraw({ tooltip, ctx, chartArea }) {
    const active = tooltip?.getActiveElements()[0];
    if (!active) return;
    ctx.save();
    ctx.strokeStyle = color('--axis');
    ctx.beginPath();
    ctx.moveTo(active.element.x, chartArea.top);
    ctx.lineTo(active.element.x, chartArea.bottom);
    ctx.stroke();
    ctx.restore();
  },
};

export function drawChart(canvas: HTMLCanvasElement, { points, step, measure, currency }: ChartInput): Chart {
  const series = color('--series-1');
  const surface = color('--surface');
  const ink = color('--ink-2');
  const isLine = step !== undefined;
  const largest = Math.max(...points.map((p) => Math.abs(p.value ?? 0)));
  const format = (v: number, compact = false) => formatNumber(v, measure, currency, compact);

  const valueScale = {
    beginAtZero: true,
    border: { display: false },
    grid: { color: color('--grid') },
    ticks: {
      color: ink,
      maxTicksLimit: isLine ? 6 : 5,
      maxRotation: 0,
      callback: (v: string | number) => format(Number(v), largest >= 10_000),
    },
  };
  const labelScale = {
    border: { color: color('--axis') },
    grid: { display: false },
    ticks: {
      color: ink,
      autoSkip: isLine,
      autoSkipPadding: 24,
      maxRotation: 0,
      callback(index: string | number) {
        const { label } = points[Number(index)];
        return isLine ? formatDate(label, step === 'week' ? 'day' : step) : shorten(label, 22);
      },
    },
  };

  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  const config: ChartConfiguration = {
    type: isLine ? 'line' : 'bar',
    data: {
      labels: points.map((p) => p.label),
      datasets: [
        isLine
          ? {
              data: points.map((p) => p.value),
              clip: 8, // let the first and last markers draw past the plot edge
              borderColor: series,
              borderWidth: 2,
              borderJoinStyle: 'round',
              segment: { borderDash: ({ p0DataIndex, p1DataIndex }) => (points[p0DataIndex].partial || points[p1DataIndex].partial ? [5, 5] : undefined) },
              backgroundColor: color('--series-1-fill'),
              fill: 'origin',
              pointRadius: points.length <= 31 ? 4 : 0,
              pointHoverRadius: 5,
              pointBackgroundColor: series,
              pointBorderColor: surface,
              pointBorderWidth: 2,
              pointHoverBackgroundColor: series,
              pointHoverBorderColor: surface,
            }
          : {
              data: points.map((p) => p.value),
              backgroundColor: series,
              hoverBackgroundColor: color('--series-1-hover'),
              maxBarThickness: 24,
              borderRadius: 4,
            },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      indexAxis: isLine ? 'x' : 'y',
      interaction: { mode: 'index', axis: isLine ? 'x' : 'y', intersect: false },
      scales: isLine ? { x: labelScale, y: valueScale } : { x: valueScale, y: labelScale },
      plugins: {
        tooltip: {
          displayColors: false,
          backgroundColor: color('--ink'),
          titleColor: surface,
          bodyColor: surface,
          padding: 10,
          callbacks: {
            title: ([item]) => {
              const point = points[item.dataIndex];
              return isLine ? formatPoint(point, step) : point.label;
            },
            label: (item) => format(points[item.dataIndex].value ?? 0),
          },
        },
      },
    },
    plugins: isLine ? [crosshair] : [],
  };
  return new Chart(canvas, config);
}
