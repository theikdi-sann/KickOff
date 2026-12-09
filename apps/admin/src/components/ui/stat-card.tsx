import type { ReactNode } from 'react';
import { cn } from './cn';

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'accent',
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'accent' | 'neutral' | 'info' | 'warning';
  className?: string;
}) {
  const iconTone = {
    accent: 'bg-pitch/10 text-pitch',
    neutral: 'bg-slate-100 text-slate-600',
    info: 'bg-sky-50 text-sky-600',
    warning: 'bg-amber-50 text-amber-600',
  }[tone];

  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">{value}</p>
        </div>
        {icon ? (
          <span className={cn('flex h-9 w-9 items-center justify-center rounded-xl', iconTone)}>
            {icon}
          </span>
        ) : null}
      </div>
      {hint ? (
        <div className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">{hint}</div>
      ) : null}
    </div>
  );
}
