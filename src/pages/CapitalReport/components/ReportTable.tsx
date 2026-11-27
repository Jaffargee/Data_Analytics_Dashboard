import { useMemo, useState, type ReactNode } from 'react';
import { GLOSSARY } from '../glossary';

export interface Column<T> {
      header: string;
      value: (row: T) => string | number | null;
      format?: (row: T) => ReactNode;
      text?: boolean;
}

interface Props<T> {
      title: string;
      note?: string;
      rows: T[];
      columns: Column<T>[];
      rowKey: (row: T) => string | number;
      fileName: string;
      searchText?: (row: T) => string;
      defaultSort?: string;
      /** Column header tooltips. Defaults to the capital report glossary. */
      glossary?: Record<string, string>;
      /** Draw only this many rows (after sorting); search and CSV still cover every row. */
      limit?: number;
}

function toCsv<T>(rows: T[], columns: Column<T>[]) {
      const cell = (v: string | number | null) => {
            let s = v === null ? '' : String(v);
            // Stop spreadsheet apps from running text that looks like a formula.
            if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`;
            return `"${s.replace(/"/g, '""')}"`;
      };
      return [columns.map((c) => cell(c.header)), ...rows.map((r) => columns.map((c) => cell(c.value(r))))]
            .map((line) => line.join(','))
            .join('\n');
}

export function ReportTable<T>({ title, note, rows, columns, rowKey, fileName, searchText, defaultSort, glossary = GLOSSARY, limit }: Props<T>) {
      const [search, setSearch] = useState('');
      const [sort, setSort] = useState<{ header: string; asc: boolean } | null>(
            defaultSort ? { header: defaultSort, asc: false } : null
      );

      const shown = useMemo(() => {
            const term = search.trim().toLowerCase();
            const filtered = term && searchText ? rows.filter((r) => searchText(r).toLowerCase().includes(term)) : rows;
            const column = columns.find((c) => c.header === sort?.header);
            if (!column || !sort) return filtered;
            return [...filtered].sort((a, b) => {
                  const x = column.value(a);
                  const y = column.value(b);
                  // Empty values always go last.
                  if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
                  const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
                  return sort.asc ? order : -order;
            });
      }, [rows, columns, search, searchText, sort]);

      const download = () => {
            const url = URL.createObjectURL(new Blob(['﻿' + toCsv(shown, columns)], { type: 'text/csv;charset=utf-8' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `${fileName}.csv`;
            link.click();
            URL.revokeObjectURL(url);
      };

      return (
            <section className="rounded-2xl border border-bg-border bg-bg-card p-3 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                              <h2 className="font-display font-semibold text-sm text-ink-primary">
                                    {title} <span className="text-ink-faint">({shown.length})</span>
                              </h2>
                              {note && <p className="text-xs text-ink-muted mt-0.5">{note}</p>}
                        </div>
                        <div className="flex gap-2">
                              {searchText && (
                                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" aria-label={`Search ${title}`}
                                          className="rounded-md border border-bg-border bg-bg-panel px-3 py-1.5 text-xs text-ink-primary" />
                              )}
                              <button type="button" onClick={download} className="rounded-md border border-accent-gold/40 px-3 py-1.5 text-xs text-accent-gold hover:bg-accent-gold/10">
                                    Export CSV
                              </button>
                        </div>
                  </div>
                  <div className="overflow-auto max-h-[65vh]">
                        <table className="w-full text-xs whitespace-nowrap">
                              <thead className="sticky top-0 z-10 bg-bg-card">
                                    <tr className="border-b border-bg-border">
                                          {columns.map((c) => (
                                                <th key={c.header} title={glossary[c.header]} className={`py-2 px-2 font-medium uppercase tracking-wider text-ink-muted ${c.text ? 'text-left' : 'text-right'}`}>
                                                      <button type="button" className="uppercase"
                                                            onClick={() => setSort((s) => ({ header: c.header, asc: s?.header === c.header ? !s.asc : !!c.text }))}>
                                                            {c.header}{sort?.header === c.header ? (sort.asc ? ' ▲' : ' ▼') : ''}
                                                      </button>
                                                </th>
                                          ))}
                                    </tr>
                              </thead>
                              <tbody>
                                    {(limit ? shown.slice(0, limit) : shown).map((row) => (
                                          <tr key={rowKey(row)} className="border-b border-bg-border/40 hover:bg-bg-hover">
                                                {columns.map((c) => (
                                                      <td key={c.header} className={`py-2 px-2 text-ink-primary ${c.text ? 'text-left' : 'text-right font-mono'}`}>
                                                            {c.format ? c.format(row) : c.value(row) ?? '–'}
                                                      </td>
                                                ))}
                                          </tr>
                                    ))}
                              </tbody>
                        </table>
                        {!shown.length && <p className="py-6 text-center text-xs text-ink-muted">No rows match.</p>}
                        {!!limit && shown.length > limit && <p className="py-2 text-center text-xs text-ink-muted">Showing the first {limit} of {shown.length}. Search, sort or export the CSV to reach the rest.</p>}
                  </div>
            </section>
      );
}
