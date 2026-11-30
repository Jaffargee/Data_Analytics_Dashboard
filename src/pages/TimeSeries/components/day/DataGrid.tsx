import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Download, Search } from 'lucide-react';
import { downloadCsv } from '../../utils/download';
import { formatValue } from '../../utils/format';
import type { MetricKind } from '../../utils/series';

export interface Column<T> {
      header: string;
      /** Used for sorting, search and CSV. */
      value: (row: T) => string | number | null;
      kind?: MetricKind;
      render?: (row: T) => ReactNode;
      wrap?: boolean;
}

/** Sortable, searchable table with CSV export. */
export function DataGrid<T>({ rows, columns, rowKey, fileName, searchLabel, empty = 'Nothing to show.' }: {
      rows: T[];
      columns: Column<T>[];
      rowKey: (row: T) => string | number;
      fileName: string;
      searchLabel: string;
      empty?: string;
}) {
      const [query, setQuery] = useState('');
      const [sort, setSort] = useState<{ index: number; desc: boolean } | null>(null);

      const shown = useMemo(() => {
            const needle = query.trim().toLowerCase();
            const found = needle
                  ? rows.filter((row) => columns.some((c) => String(c.value(row) ?? '').toLowerCase().includes(needle)))
                  : rows;
            if (!sort) return found;
            const get = columns[sort.index].value;
            return [...found].sort((a, b) => {
                  const x = get(a);
                  const y = get(b);
                  const order = x === null ? -1 : y === null ? 1
                        : typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
                  return sort.desc ? -order : order;
            });
      }, [rows, columns, query, sort]);

      const exportRows = () => downloadCsv(fileName, [columns.map((c) => c.header), ...shown.map((row) => columns.map((c) => c.value(row)))]);

      return (
            <div className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="relative">
                              <span className="sr-only">{searchLabel}</span>
                              <Search size={13} className="absolute left-2.5 top-2.5 text-ink-muted" aria-hidden="true" />
                              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchLabel}
                                    className="w-64 max-w-full rounded-md border border-bg-border bg-bg-panel py-1.5 pl-8 pr-3 text-xs text-ink-primary" />
                        </label>
                        <div className="flex items-center gap-3 text-xs text-ink-muted">
                              <span>{shown.length} of {rows.length} rows</span>
                              <button type="button" onClick={exportRows} disabled={!shown.length}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-bg-border px-3 py-1.5 text-ink-secondary hover:bg-bg-hover disabled:opacity-40">
                                    <Download size={13} /> CSV
                              </button>
                        </div>
                  </div>
                  <div className="max-h-[32rem] overflow-auto">
                        <table className="w-full text-xs">
                              <thead className="sticky top-0 z-10 bg-bg-card text-ink-muted">
                                    <tr>
                                          {columns.map((column, index) => (
                                                <th key={column.header} className={`px-3 py-2 font-medium ${column.kind ? 'text-right' : 'text-left'}`}
                                                      aria-sort={sort?.index === index ? (sort.desc ? 'descending' : 'ascending') : undefined}>
                                                      <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap hover:text-ink-primary"
                                                            onClick={() => setSort((s) => ({ index, desc: s?.index === index ? !s.desc : Boolean(column.kind) }))}>
                                                            {column.header}
                                                            {sort?.index === index && (sort.desc ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
                                                      </button>
                                                </th>
                                          ))}
                                    </tr>
                              </thead>
                              <tbody className="text-ink-secondary">
                                    {shown.map((row) => (
                                          <tr key={rowKey(row)} className="border-t border-bg-border align-top hover:bg-bg-hover">
                                                {columns.map((column) => {
                                                      const value = column.value(row);
                                                      return (
                                                            <td key={column.header}
                                                                  className={`px-3 py-2 ${column.kind ? 'whitespace-nowrap text-right font-mono' : column.wrap ? 'min-w-48' : 'whitespace-nowrap'}`}>
                                                                  {column.render ? column.render(row)
                                                                        : column.kind ? formatValue(value as number | null, column.kind) : value ?? '—'}
                                                            </td>
                                                      );
                                                })}
                                          </tr>
                                    ))}
                              </tbody>
                        </table>
                        {!shown.length && <p className="py-8 text-center text-sm text-ink-muted">{empty}</p>}
                  </div>
            </div>
      );
}

export function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
      return (
            <div className="min-w-0 rounded-lg border border-bg-border bg-bg-card p-3">
                  <p className="text-[10px] uppercase tracking-widest text-ink-muted">{label}</p>
                  <p className="mt-1 break-words font-mono text-base text-ink-primary">{value}</p>
                  {hint && <p className="mt-0.5 text-[11px] text-ink-muted">{hint}</p>}
            </div>
      );
}

export const Tiles = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;

export function Badge({ children }: { children: ReactNode }) {
      return <span className="ml-1.5 whitespace-nowrap rounded-full border border-accent-gold/30 bg-accent-gold/10 px-1.5 text-[10px] text-accent-gold">{children}</span>;
}
