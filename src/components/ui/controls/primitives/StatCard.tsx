import { cn } from '@/lib/utils';
import { accentMap } from "./constants";
import { StatCardProps } from "./types";

export default function StatCard({
      label,
      value,
      sub,
      icon,
      trend,
      accent = 'gold',
      tone,
      delay = 0,
}: StatCardProps) {
      const selectedAccent = tone ?? accent;
      const accentKey = selectedAccent === 'gold' || selectedAccent === 'teal' || selectedAccent === 'red' || selectedAccent === 'purple'
            ? selectedAccent
            : 'gold';
      const a = accentMap[accentKey];
      return (
            <div className={cn('rounded-2xl border p-4 flex flex-col gap-2 animate-fade-up opacity-0-init transition-all duration-300 card-glow', 'bg-bg-card', a.border)}
                  style={{
                        animationDelay: `${delay}ms`,
                        animationFillMode: 'forwards',
                  }}
            >
                  <div className="flex items-center justify-between">
                        <span className="font-body text-xs uppercase tracking-widest text-ink-muted">
                              {label}
                        </span>
                        {trend !== undefined && (
                              <span className={cn('px-4 rounded-full font-medium text-xm flex items-center justify-center border', a.bg, a.text, a.border)}>{trend > 0 ? '+' : trend < 0 ? '−' : ''}{Math.abs(trend).toFixed(1)}%</span>
                        )}
                  </div>
                  <div>
                        <span className={cn('font-display text-2xl font-bold', a.text)}>{value}</span>
                        {sub && (
                              <p className="text-ink-muted text-xs mt-1 font-body">{sub}</p>
                        )}
                  </div>
            </div>
      );
}
