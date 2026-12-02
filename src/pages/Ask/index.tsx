import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { TopBar } from '@/components/ui/TopBar';
import { formatDay } from '@/pages/TimeSeries/utils/series';
import { answer } from './engine';
import { useModel } from './hooks';
import { AnswerView } from './components/AnswerView';
import { PRESETS, SearchBox } from './components/SearchBox';

const GROUPS: { title: string; questions: string[] }[] = [
      { title: 'What to do', questions: ['What should I do now?', 'Which products need reordering?', 'Which customers stopped buying?'] },
      { title: 'What happened', questions: ['How did last month go?', 'Why did revenue change in the last 28 days?', 'Best day of the week'] },
      { title: 'What next', questions: ['What will revenue be in the next 30 days?', 'Which products are dead stock?', 'Top 10 customers by profit in the last 90 days'] },
];

export default function Ask() {
      const [params, setParams] = useSearchParams();
      const asked = params.get('q');
      const [text, setText] = useState(asked ?? '');
      const { model, isLoading, error, refetch, fetching } = useModel();

      useEffect(() => { setText(asked ?? ''); }, [asked]);
      const submit = (q: string) => { const t = q.trim(); setText(t); setParams(t ? { q: t } : { q: '' }); window.scrollTo?.({ top: 0 }); };

      const result = useMemo(() => (model && asked !== null ? answer(model, asked) : null), [model, asked]);
      const home = asked === null;

      return (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <TopBar title="Ask" subtitle="Ask a question about any part of the business and get an explained answer." onRefresh={() => refetch()} />
                  <main className={home ? 'mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-8 px-4 pb-24 pt-8' : 'mx-auto w-full max-w-6xl space-y-4 px-4 pb-16 pt-4'}>
                        {home && (
                              <div className="text-center">
                                    <h1 className="font-display text-4xl font-bold text-ink-primary">Ask <span className="text-accent-gold">Tahir General</span></h1>
                                    <p className="mt-2 text-sm text-ink-muted">Sales, stock, customers, prices and forecasts, explained in plain words with the working shown.</p>
                              </div>
                        )}
                        <div className={home ? 'w-full' : 'sticky top-0 z-10 -mx-4 bg-bg-base/95 px-4 py-2 backdrop-blur'}>
                              <SearchBox model={model} value={text} onChange={setText} onSubmit={submit} large={home} autoFocus={home} />
                        </div>

                        {error && (
                              <div role="alert" className="w-full rounded-lg border border-accent-red/40 bg-accent-red/10 p-4 text-sm text-ink-primary">
                                    <p className="font-semibold">The data could not be loaded.</p>
                                    <p className="mt-1 text-ink-secondary">{error.message}</p>
                                    <p className="mt-2 text-xs text-ink-muted">If this mentions permission, the signed-in role may lack access to the analysis function.</p>
                                    <button type="button" onClick={() => refetch()} className="mt-3 rounded-md border border-bg-border px-3 py-1.5 text-xs hover:bg-bg-hover">Try again</button>
                              </div>
                        )}
                        {isLoading && <p role="status" className="text-sm text-ink-muted">Loading your sales, stock and customer history…</p>}

                        {home && !error && (
                              <div className="grid w-full gap-4 sm:grid-cols-3">
                                    {GROUPS.map((g) => (
                                          <section key={g.title} className="rounded-lg border border-bg-border bg-bg-card p-4">
                                                <h2 className="mb-2 text-[11px] uppercase tracking-widest text-ink-muted">{g.title}</h2>
                                                <ul className="space-y-1.5">{g.questions.map((q) => <li key={q}><button type="button" onClick={() => submit(q)} className="text-left text-sm text-ink-secondary hover:text-accent-gold">{q}</button></li>)}</ul>
                                          </section>
                                    ))}
                              </div>
                        )}

                        {result && <AnswerView answer={result} asked={asked ?? ''} onAsk={submit} />}

                        {model && (
                              <p className="flex items-center gap-2 text-xs text-ink-muted">
                                    {fetching && <RefreshCw size={12} className="animate-spin" aria-hidden />}
                                    Data: {model.sales.length.toLocaleString()} sales, {formatDay(model.firstDay)} to {formatDay(model.lastSaleDay)}. Last complete day used: {formatDay(model.asOf)}.
                              </p>
                        )}
                  </main>
            </div>
      );
}
export { PRESETS };
