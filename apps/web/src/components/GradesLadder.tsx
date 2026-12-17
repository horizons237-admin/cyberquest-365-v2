import { useEffect, useState } from 'react';
import { useI18n } from '../context/I18nContext';
import * as api from '../api/client';
import type { GradeId, GradeLevel } from '../types';

let cachedGrades: GradeLevel[] | null = null;

interface GradesLadderProps {
  currentId: GradeId;
  totalXp: number;
}

export function GradesLadder({ currentId, totalXp }: GradesLadderProps) {
  const { t, locale } = useI18n();
  const [grades, setGrades] = useState<GradeLevel[] | null>(cachedGrades);

  useEffect(() => {
    if (cachedGrades) return;
    api
      .fetchGrades()
      .then((res) => {
        cachedGrades = res.grades;
        setGrades(res.grades);
      })
      .catch(() => setGrades([]));
  }, []);

  const monthName = (m: number) =>
    new Date(Date.UTC(2027, m - 1, 1)).toLocaleString(locale, { month: 'long', timeZone: 'UTC' });

  const currentIdx = (grades ?? []).findIndex((g) => g.id === currentId);
  const next = grades && currentIdx >= 0 ? grades[currentIdx + 1] : undefined;

  return (
    <section className="rounded-2xl border border-slate-800 bg-cq-panel p-5 sm:p-6">
      <h2 className="mb-4 font-display text-lg font-semibold text-slate-100">{t('profile.grades')}</h2>

      {!grades && <div className="skeleton h-64 rounded-xl" />}

      <ol className="space-y-1">
        {(grades ?? []).map((g) => {
          const reached = totalXp >= g.minXp;
          const isCurrent = g.id === currentId;
          return (
            <li
              key={g.id}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm transition ${
                isCurrent ? 'bg-amber-500/10 ring-1 ring-amber-500/40' : reached ? 'text-slate-200' : 'text-slate-500'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                    isCurrent
                      ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.6)]'
                      : reached
                        ? 'bg-emerald-500'
                        : 'bg-slate-600'
                  }`}
                  aria-hidden
                />
                <span className="min-w-0">
                  <span className={`block truncate ${isCurrent ? 'font-semibold text-amber-100' : ''}`}>
                    {t(g.labelKey)}
                    {isCurrent && (
                      <span className="ml-2 text-[10px] font-normal uppercase tracking-wide text-amber-400/90">
                        · {t('profile.current')}
                      </span>
                    )}
                  </span>
                  <span className="block text-[11px] capitalize text-slate-500">{monthName(g.month)}</span>
                </span>
              </span>
              <span className="ml-3 shrink-0 text-right font-mono text-xs text-slate-500">
                {g.maxXp === null
                  ? `${g.minXp.toLocaleString()}+`
                  : `${g.minXp.toLocaleString()} – ${g.maxXp.toLocaleString()}`}{' '}
                {t('profile.xp')}
              </span>
            </li>
          );
        })}
      </ol>

      {currentId === 'unranked' && (
        <p className="mt-3 text-xs text-amber-400">{t('home.unrankedHint')}</p>
      )}
      {grades && currentId !== 'unranked' && next && (
        <p className="mt-3 text-xs text-slate-500">
          {t('profile.xpToNext', { xp: (next.minXp - totalXp).toLocaleString(), grade: t(next.labelKey) })}
        </p>
      )}
      {grades && grades.length > 0 && !next && (
        <p className="mt-3 text-xs text-amber-400/90">{t('profile.maxGrade')}</p>
      )}
    </section>
  );
}
