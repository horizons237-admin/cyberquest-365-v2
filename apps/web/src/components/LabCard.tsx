import { Link } from 'react-router-dom';
import { CheckCircle2, Lock } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import type { Lab } from '../types';

const DAY_MS = 24 * 60 * 60 * 1000;

export const CATEGORY_TEXT: Record<string, string> = {
  WEB: 'text-emerald-400',
  IA_LLM: 'text-blue-400',
  AGENTS: 'text-violet-400',
  CICD: 'text-orange-400',
  CLOUD: 'text-cyan-400',
  CRYPTO_RESEAU: 'text-amber-400',
  AUTRES: 'text-rose-400',
};

export const CATEGORY_BG: Record<string, string> = {
  WEB: 'bg-emerald-400',
  IA_LLM: 'bg-blue-400',
  AGENTS: 'bg-violet-400',
  CICD: 'bg-orange-400',
  CLOUD: 'bg-cyan-400',
  CRYPTO_RESEAU: 'bg-amber-400',
  AUTRES: 'bg-rose-400',
};

function Difficulty({ lab, muted }: { lab: Lab; muted: boolean }) {
  const { t } = useI18n();
  return (
    <span className="flex gap-0.5" role="img" aria-label={`${t('calendar.difficulty')} ${lab.difficulty}/5`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <span
          key={i}
          className={`h-2.5 w-1 rounded-sm ${i < lab.difficulty ? (muted ? 'bg-slate-600' : CATEGORY_BG[lab.category] ?? 'bg-slate-400') : 'bg-slate-800'}`}
        />
      ))}
    </span>
  );
}

/** Calendar tile in the geek-advent style: a link for open quests, a dashed placeholder for locked ones. */
export function LabCard({ lab }: { lab: Lab }) {
  const { t, locale } = useI18n();
  const isLocked = lab.state === 'locked';
  const isDone = lab.state === 'completed';
  const unlockMs = new Date(lab.unlockAt).getTime();
  const isToday = !isLocked && Date.now() - unlockMs < DAY_MS;
  const opens = new Date(lab.unlockAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

  const body = (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-xs text-slate-500">{lab.id}</span>
        {isLocked ? (
          <Lock className="h-3.5 w-3.5 text-slate-500" aria-label={t('calendar.locked')} />
        ) : isToday ? (
          <span className="rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">{t('home.today')}</span>
        ) : null}
      </div>
      {isLocked && <span className="text-[11px] text-slate-500">{t('home.comingUp')}</span>}
      <h3 className={`mb-2 line-clamp-3 text-[15px] font-semibold leading-snug ${isLocked ? 'text-slate-400' : 'text-slate-100'}`}>{lab.title}</h3>
      <div className="mb-3 flex items-center gap-2">
        <span className={`text-[10px] font-bold uppercase tracking-wide ${isLocked ? 'text-slate-500' : CATEGORY_TEXT[lab.category] ?? 'text-slate-400'}`}>
          {t(`category.${lab.category}`)}
        </span>
        <Difficulty lab={lab} muted={isLocked} />
      </div>
      <div className="mt-auto font-mono text-[11px]">
        {isLocked ? (
          <span className="text-slate-500">{t('home.opensOn', { date: opens })} UTC</span>
        ) : isDone ? (
          <span className="inline-flex items-center gap-1 text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> {lab.score}/{lab.maxScore} · +{lab.xpEarned} XP
          </span>
        ) : !lab.playable ? (
          <span className="text-slate-500">{t('quest.comingSoonShort')}</span>
        ) : (
          <span className={isToday ? 'font-bold text-emerald-400' : 'text-slate-400'}>{isToday ? t('home.start') : t('home.catchUp')} →</span>
        )}
      </div>
    </>
  );

  const base = 'flex h-full min-h-[150px] flex-col rounded-[14px] border p-3.5 transition';
  if (isLocked) {
    return <div className={`${base} border-dashed border-slate-700 bg-slate-900`}>{body}</div>;
  }
  return (
    <Link
      to={`/quest/${lab.id}`}
      aria-label={`${lab.id} — ${lab.title}`}
      className={`${base} bg-cq-panel hover:border-emerald-600 ${isToday ? 'border-emerald-600 ring-1 ring-emerald-600' : isDone ? 'border-emerald-800' : 'border-slate-800'}`}
    >
      {body}
    </Link>
  );
}
