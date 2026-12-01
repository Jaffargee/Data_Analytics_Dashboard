function save(fileName: string, text: string, type = 'text/csv') {
      const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
}

/** Quote every text cell, and stop spreadsheet apps reading POS text as a formula. */
export function csvCell(value: string | number | null): string {
      if (value === null) return '';
      if (typeof value === 'number') return String(Math.round(value * 100) / 100);
      const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
}

export const downloadCsv = (fileName: string, rows: (string | number | null)[][]) =>
      save(fileName, rows.map((r) => r.map(csvCell).join(',')).join('\n'));

export const downloadText = save;
