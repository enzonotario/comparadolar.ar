/**
 * Daily breakdown store for the public analytics (`public/api/analytics/daily/*.json`).
 *
 * GA4 only serves custom-dimension breakdowns (`customEvent:*`) for the property's data-retention
 * period (2 months), so recomputing every window from GA silently drops older days. Instead, each
 * run keeps the previously published daily rows, re-fetches a recent overlap window (GA revises
 * recent days) and replaces only those dates. The window/cumulative endpoints are then computed
 * from the store.
 *
 * Rows are additive: one count (eventCount) per date and dimension values. Unique users are not
 * additive and stay as direct per-window GA queries.
 */

/** Days re-fetched on every run: GA keeps processing (and revising) the most recent days. */
export const DAILY_OVERLAP_DAYS = 10;

export const DAILY_STORE_VERSION = 1;

/** One stored row: `date` (YYYYMMDD), the dataset's dimension columns and an additive count. */
export type DailyRow<C extends string> = { date: string; count: number } & {
  [K in C]: string;
};

/**
 * GA reports a missing parameter as `(not set)` once a day is processed and as `""` while it is
 * fresh: both become `""`, so overlap re-fetches replace rows instead of adding a second bucket.
 */
export function normalizeDimension(value: string | null | undefined): string {
  const text = value ?? "";
  return text === "(not set)" ? "" : text;
}

const YMD = /^\d{8}$/;

function rowKey<C extends string>(
  row: DailyRow<C>,
  columns: readonly C[],
): string {
  return JSON.stringify([row.date, ...columns.map((column) => row[column])]);
}

/** Rows with the same date and dimension values summed; zero rows dropped; sorted. */
export function compactDailyRows<C extends string>(
  rows: ReadonlyArray<DailyRow<C>>,
  columns: readonly C[],
): DailyRow<C>[] {
  const merged = new Map<string, DailyRow<C>>();
  for (const row of rows) {
    if (!YMD.test(row.date) || !(row.count > 0)) continue;
    const normalized = { ...row };
    for (const column of columns)
      (normalized as Record<string, unknown>)[column] = normalizeDimension(
        row[column],
      );
    const key = rowKey(normalized, columns);
    const existing = merged.get(key);
    if (existing) existing.count += normalized.count;
    else merged.set(key, normalized);
  }
  return [...merged.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, row]) => row);
}

/**
 * Stored rows with every date present in `fetched` replaced by the fetched rows. Dates GA did not
 * return are kept as stored: a failed or empty GA answer never deletes history.
 */
export function mergeDailyRows<C extends string>(
  stored: ReadonlyArray<DailyRow<C>>,
  fetched: ReadonlyArray<DailyRow<C>>,
  columns: readonly C[],
): DailyRow<C>[] {
  const replaced = new Set(
    fetched.filter((row) => row.count > 0).map((row) => row.date),
  );
  return compactDailyRows(
    [...stored.filter((row) => !replaced.has(row.date)), ...fetched],
    columns,
  );
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function ymdToIso(ymd: string): string {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

/**
 * Dates (ISO) to fetch: everything from `earliest` when the store is empty (bootstrap), otherwise
 * the last `overlapDays` up to `endDate`, starting earlier if the last stored day is older (runs
 * were missed).
 */
export function dailyRefreshRange(
  stored: ReadonlyArray<{ date: string }>,
  endDate: string,
  earliest: string,
  overlapDays = DAILY_OVERLAP_DAYS,
): { startDate: string; endDate: string; bootstrap: boolean } {
  const last = stored.reduce<string | null>(
    (max, row) =>
      YMD.test(row.date) && (!max || row.date > max) ? row.date : max,
    null,
  );
  if (!last) return { startDate: earliest, endDate, bootstrap: true };
  const overlapStart = addDays(endDate, -(overlapDays - 1));
  const lastIso = ymdToIso(last);
  return {
    startDate: lastIso < overlapStart ? lastIso : overlapStart,
    endDate,
    bootstrap: false,
  };
}

/**
 * Combines a standard-dimension query (the totals, available for the whole history) with the same
 * query plus custom dimensions (only served for GA's retention period, and only once the
 * parameter is registered). For each standard key, the custom rows are used when they add up to
 * the standard total; otherwise the total is kept with empty custom values, so counts are never
 * lost for days GA no longer breaks down.
 */
export function reconcileCustomRows<K extends string, C extends string>(
  standard: ReadonlyArray<DailyRow<K>>,
  custom: ReadonlyArray<DailyRow<K | C>> | null,
  keyColumns: readonly K[],
  customColumns: readonly C[],
): DailyRow<K | C>[] {
  const key = (row: DailyRow<K>) =>
    JSON.stringify([
      row.date,
      ...keyColumns.map((column) => normalizeDimension(row[column])),
    ]);
  const customByKey = new Map<string, DailyRow<K | C>[]>();
  for (const row of custom ?? []) {
    const group = customByKey.get(key(row as DailyRow<K>)) ?? [];
    group.push(row);
    customByKey.set(key(row as DailyRow<K>), group);
  }
  const empty = Object.fromEntries(customColumns.map((column) => [column, ""]));
  return standard.flatMap((row) => {
    const group = customByKey.get(key(row));
    const total = group?.reduce((sum, item) => sum + item.count, 0) ?? -1;
    if (group && total === row.count) return group;
    return [{ ...row, ...empty } as DailyRow<K | C>];
  });
}

/** Rows whose date falls in the window (ISO dates, inclusive). */
export function rowsInWindow<R extends { date: string }>(
  rows: readonly R[],
  window: { startDate: string; endDate: string },
): R[] {
  const start = window.startDate.replaceAll("-", "");
  const end = window.endDate.replaceAll("-", "");
  return rows.filter((row) => row.date >= start && row.date <= end);
}

// ---------------------------------------------------------------------------
// Published file
// ---------------------------------------------------------------------------

export interface DailyStoreMeta {
  dataset: string;
  description: string;
  metric: string;
}

/**
 * Rows read back from a published file. Columns are matched by name (a column added later reads
 * as `""`); anything unreadable gives an empty store, which triggers a bootstrap.
 */
export function parseDailyStore<C extends string>(
  raw: unknown,
  columns: readonly C[],
): DailyRow<C>[] {
  const file = raw as { columns?: unknown; rows?: unknown } | null;
  if (!file || !Array.isArray(file.columns) || !Array.isArray(file.rows))
    return [];
  const index = new Map(
    (file.columns as unknown[]).map((name, position) => [
      String(name),
      position,
    ]),
  );
  const dateAt = index.get("date");
  const countAt = index.get("count");
  if (dateAt == null || countAt == null) return [];
  const rows: DailyRow<C>[] = [];
  for (const item of file.rows as unknown[]) {
    if (!Array.isArray(item)) continue;
    const row = {
      date: String(item[dateAt] ?? ""),
      count: Number(item[countAt]),
    } as DailyRow<C>;
    for (const column of columns) {
      const at = index.get(column);
      (row as Record<string, unknown>)[column] =
        at == null ? "" : String(item[at] ?? "");
    }
    rows.push(row);
  }
  return compactDailyRows(rows, columns);
}

/**
 * The published JSON: metadata plus `columns` and one array per row, each row on its own line so
 * the daily commits only diff the re-fetched days.
 */
export function serializeDailyStore<C extends string>(
  meta: DailyStoreMeta,
  columns: readonly C[],
  rows: ReadonlyArray<DailyRow<C>>,
  generatedAt = new Date().toISOString(),
): string {
  const ordered = ["date", ...columns, "count"] as const;
  const header = {
    ...meta,
    version: DAILY_STORE_VERSION,
    first_date: rows[0]?.date ?? null,
    last_date: rows.at(-1)?.date ?? null,
    row_count: rows.length,
    generated_at: generatedAt,
    columns: ordered,
  };
  const head = JSON.stringify(header, null, 2).replace(/\n}$/, "");
  const body = rows
    .map(
      (row) =>
        `    ${JSON.stringify(ordered.map((column) => (row as Record<string, unknown>)[column]))}`,
    )
    .join(",\n");
  return `${head},\n  "rows": [${body ? `\n${body}\n  ` : ""}]\n}\n`;
}
