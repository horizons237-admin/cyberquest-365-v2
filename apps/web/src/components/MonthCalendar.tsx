import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../context/I18nContext';
import * as api from '../api/client';
import type { Lab } from '../types';
import { LabCard, CATEGORY_BG } from './LabCard';

interface MonthCalendarProps {
  initialMonth: number;
  /** Changes whenever the caller wants the quests reloaded (e.g. after an unlock) */
  refreshKey?: number;
}

export function MonthCalendar({ initialMonth, refreshKey = 0 }: MonthCalendarProps) {
  const { t, locale } = useI18n();
  const [month, setMonth] = useState(initialMonth);
  const [labs, setLabs] = useState<Lab[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLabs((await api.fetchLabs(month, locale)).labs);
    } catch (err) {
      const key = (err as Error & { apiError?: { messageKey: string } })?.apiError?.messageKey;
      setError(t(key ?? 'error.internal'));
      setLabs([]);
    } finally {
      setLoading(false);
    }
  }, [month, locale, t]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const done = labs.filter((l) => l.state === 'completed').length;
  const categories = useMemo(() => [...new Set(labs.map((l) => l.category))], [labs]);
  const monthName = (m: number, style: 'short' | 'long') =>
    new Date(Date.UTC(2027, m - 1, 1)).toLocaleString(locale, { month: style, timeZone: 'UTC' });

  return (
    <section aria-labelledby="your-calendar">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="your-calendar" className="font-display text-xl font-semibold text-slate-100">
            {t('home.yourCalendar')} · <span className="capitalize">{monthName(month, 'long')}</span>
          </h2>
          <p className="text-sm text-slate-400">{t('home.calendarSummary', { done, total: labs.length })}</p>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
          {categories.map((c) => (
            <span key={c} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-sm ${CATEGORY_BG[c] ?? 'bg-slate-500'}`} aria-hidden />
              {t(`category.${c}`)}
            </span>
          ))}
        </div>
      </div>

      <div role="tablist" aria-label={t('nav.calendar')} className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={m === month}
            onClick={() => setMonth(m)}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm capitalize transition ${
              m === month ? 'bg-emerald-600 font-semibold text-white' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
            }`}
          >
            {monthName(m, 'short')}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="mb-4 flex items-center justify-between rounded-xl bg-red-950 px-4 py-3 text-sm text-red-300">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className="rounded px-2 py-1 hover:bg-red-900">
            {t('common.retry')}
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-[150px] rounded-[14px]" />)
          : labs.map((lab) => <LabCard key={lab.id} lab={lab} />)}
      </div>
    </section>
  );
}
