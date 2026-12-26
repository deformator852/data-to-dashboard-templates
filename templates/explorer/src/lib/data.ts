// Shape of data.json, see schema/data.schema.v1.json in the repository.
export type FieldType = 'date' | 'money' | 'number' | 'percent' | 'category' | 'text' | 'boolean';
export type Cell = string | number | boolean | null;

export interface Field {
  key: string;
  label: string;
  description?: string;
  type: FieldType;
  aggregate?: 'sum' | 'average';
  chartTitle?: string;
  currency?: string;
}

export interface DashboardData {
  schemaVersion: 1;
  dashboard: { title: string; description?: string; lastUpdated: string };
  fields: Field[];
  layout: { date?: string; measure?: string; currency?: string; dimensions: string[] };
  rows: Cell[][];
}

/** A field together with its position in a row. */
export interface Column extends Field {
  index: number;
}

export interface Model {
  rows: Cell[][];
  columns: Column[];
  measures: Column[];
  dimensions: Column[];
  date?: Column;
  currency?: Column;
  /** The day when the data was read from the sheet. */
  updated?: string;
}

/** Reads the field types once, so that the rest of the code works with roles and not with names. */
export function createModel(data: DashboardData): Model {
  if (data.schemaVersion !== 1) {
    throw new Error(`This template reads data.json version 1, got ${data.schemaVersion}`);
  }
  const columns = data.fields.map((f, index) => ({ ...f, index }));
  const find = (key?: string) => columns.find((c) => c.key === key);
  const main = find(data.layout.measure);
  const measures = columns.filter((c) => c.aggregate);
  return {
    rows: data.rows,
    columns,
    measures: main?.aggregate ? [main, ...measures.filter((m) => m !== main)] : measures,
    dimensions: data.layout.dimensions.map(find).filter((c) => c !== undefined),
    date: find(data.layout.date),
    currency: find(data.layout.currency),
    updated: data.dashboard.lastUpdated?.slice(0, 10),
  };
}
