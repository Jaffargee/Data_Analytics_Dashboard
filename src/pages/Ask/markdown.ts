import { formatValue } from '@/pages/TimeSeries/utils/format';
import type { Answer, Cell } from './engine/types';

const cell = (kind: string, v: Cell) => (v === null ? '—' : typeof v === 'number' ? formatValue(v, kind === 'text' ? 'count' : (kind as 'money' | 'count' | 'percent')) : String(v).replace(/\|/g, '/'));

/** The full answer as plain text, for saving or pasting into a message. */
export function toMarkdown(a: Answer, asked: string): string {
      const out: string[] = [`# ${a.title}`, '', `_Question: ${asked || 'Business briefing'}_`, '', `**${a.headline}**`, ''];
      if (a.understood.length) out.push('How this was read:', ...a.understood.map((u) => `- ${u}`), '');
      for (const b of a.blocks) {
            if (b.type === 'kpis') out.push(b.items.map((k) => `${k.label}: ${k.value}`).join(' · '), '');
            else if (b.type === 'text') out.push(...(b.heading ? [`## ${b.heading}`] : []), ...b.body.map((t) => `- ${t}`), '');
            else if (b.type === 'table') {
                  out.push(...(b.heading ? [`## ${b.heading}`] : []), `| ${b.columns.map((c) => c.label).join(' | ')} |`, `| ${b.columns.map(() => '---').join(' | ')} |`,
                        ...b.rows.map((r) => `| ${r.map((v, i) => cell(b.columns[i].kind, v)).join(' | ')} |`), ...(b.note ? ['', `_${b.note}_`] : []), '');
            } else if (b.type === 'chart') out.push(`## ${b.heading}`, `(chart: ${b.chart.series.map((s) => s.name).join(', ')} across ${b.chart.labels.length} points)`, '');
            else if (b.type === 'findings') out.push(`## ${b.heading}`, ...b.items.flatMap((f, i) => [`${i + 1}. **[${f.severity}] ${f.title}**`, `   - Evidence: ${f.evidence}`, `   - Why it matters: ${f.why}`, `   - Do this: ${f.action}`]), '');
      }
      if (a.method.length) out.push('## How this was worked out', ...a.method.map((m) => `- ${m}`), '');
      if (a.caveats.length) out.push('## Read with care', ...a.caveats.map((m) => `- ${m}`), '');
      return out.join('\n');
}
