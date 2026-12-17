import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Lightbulb, RotateCw, Timer, Trophy } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import * as api from '../api/client';
import type { Lab } from '../types';

function apiErrorKey(error: unknown): string | undefined {
  return (error as Error & { apiError?: { messageKey: string } })?.apiError?.messageKey;
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function Section({ title, icon, children }: { title: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-cq-panel p-5 sm:p-6">
      <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-slate-100">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function QuestPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user, refreshMe } = useAuth();
  const { t, locale } = useI18n();
  const now = useNow();

  const [lab, setLab] = useState<Lab | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [flag, setFlag] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [frameKey, setFrameKey] = useState(0);

  const load = useCallback(async () => {
    try {
      setLab((await api.fetchLab(id, locale)).lab);
      setLoadError(null);
    } catch (error) {
      setLoadError(t(apiErrorKey(error) ?? 'error.internal'));
    }
  }, [id, locale, t]);

  useEffect(() => {
    void load();
  }, [load, user?.id]);

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-emerald-400 hover:underline">
          <ArrowLeft className="h-4 w-4" /> {t('quest.back')}
        </Link>
        <p role="alert" className="rounded-2xl border border-slate-800 bg-cq-panel p-6 text-slate-300">
          {loadError}
        </p>
      </div>
    );
  }
  if (!lab) return <div className="skeleton mx-auto h-96 max-w-5xl rounded-2xl" />;

  const ch = lab.challenge ?? null;
  const solved = lab.state === 'completed';
  const sameDayActive = !!ch && !solved && now < new Date(ch.sameDayUntil).getTime();
  const maxScore = ch ? Math.max(0, 100 - ch.hintsUsed * ch.hintPenalty) : 100;
  const bonusPct = Math.round((ch?.sameDayBonus ?? 0) * 100);
  const reachableXp = Math.round(lab.xp * (maxScore / 100) * (sameDayActive ? 1 + (ch?.sameDayBonus ?? 0) : 1));
  const remaining = ch ? Math.max(0, new Date(ch.sameDayUntil).getTime() - now) : 0;
  const timeLeft = `${Math.floor(remaining / 3_600_000)}h${String(Math.floor((remaining % 3_600_000) / 60_000)).padStart(2, '0')}`;
  const dateFmt = (d: string) => new Date(d).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });

  async function onHint() {
    if (!ch || !window.confirm(t('quest.hintConfirm', { penalty: ch.hintPenalty }))) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.revealHint(lab!.id, locale);
      setLab({ ...lab!, challenge: { ...ch, hints: res.hints, hintsUsed: res.hintsUsed } });
    } catch (error) {
      setFeedback({ kind: 'err', text: t(apiErrorKey(error) ?? 'error.internal') });
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!flag.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { submission } = await api.submitLab(lab!.id, flag.trim());
      setFeedback({
        kind: 'ok',
        text: `${t('quest.solved', { score: submission.score, xp: submission.xpEarned })}${submission.sameDay ? ` · ${t('quest.sameDayEarned')}` : ''}`,
      });
      setFlag('');
      await Promise.all([refreshMe(), load()]);
    } catch (error) {
      setFeedback({ kind: 'err', text: t(apiErrorKey(error) ?? 'error.internal') });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-8">
      <Link to="/" className="inline-flex items-center gap-1 text-sm text-emerald-400 hover:underline">
        <ArrowLeft className="h-4 w-4" /> {t('quest.back')}
      </Link>

      <header className="rounded-2xl border border-slate-800 bg-cq-panel p-5 sm:p-6">
        <p className="font-mono text-xs text-slate-400">
          {lab.id} · {t('quest.day', { n: lab.dayOfYear })} · {t(`category.${lab.category}`)} · {t('calendar.difficulty')} {lab.difficulty}/5
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-slate-100 sm:text-3xl">{lab.title}</h1>
        {lab.description && <p className="mt-3 text-slate-300">{lab.description}</p>}
        <div className="mt-4 flex flex-wrap gap-2 text-sm">
          {solved ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-800 bg-emerald-950 px-3 py-1.5 text-emerald-300">
              <Trophy className="h-4 w-4" /> {t('quest.solved', { score: lab.score ?? 0, xp: lab.xpEarned ?? 0 })}
              {lab.sameDay ? ` · ${t('quest.sameDayEarned')}` : ''}
            </span>
          ) : (
            lab.playable && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-800 bg-amber-950 px-3 py-1.5 font-mono text-amber-400">
                {t('quest.upTo', { xp: reachableXp })}
              </span>
            )
          )}
          {sameDayActive && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-1.5 text-slate-300">
              <Timer className="h-4 w-4" /> {t('quest.sameDayActive', { pct: bonusPct, time: timeLeft })}
            </span>
          )}
        </div>
      </header>

      {!lab.playable && (
        <p className="rounded-2xl border border-dashed border-slate-700 bg-cq-panel p-6 text-slate-400">{t('quest.comingSoon')}</p>
      )}

      {lab.theory && (
        <Section title={t('quest.theory')}>
          <div className="whitespace-pre-line text-[15px] leading-relaxed text-slate-300">{lab.theory}</div>
        </Section>
      )}

      {ch && (
        <Section title={t('quest.sandbox')}>
          {ch.sandboxUrl ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-slate-400">{t('quest.sandboxNote')}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFrameKey((k) => k + 1)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-600"
                  >
                    <RotateCw className="h-4 w-4" /> {t('quest.reloadSandbox')}
                  </button>
                  <a
                    href={ch.sandboxUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-200 hover:border-slate-600"
                  >
                    <ExternalLink className="h-4 w-4" /> {t('quest.openNewTab')}
                  </a>
                </div>
              </div>
              <iframe
                key={frameKey}
                src={ch.sandboxUrl}
                title={t('quest.sandbox')}
                sandbox="allow-scripts allow-forms allow-modals"
                referrerPolicy="no-referrer"
                className="h-[520px] w-full rounded-xl border border-slate-800 bg-white"
              />
            </>
          ) : (
            <p className="text-slate-400">
              <Link to="/login" className="text-emerald-400 hover:underline">
                {t('nav.login')}
              </Link>{' '}
              — {t('quest.loginToPlay')}
            </p>
          )}
        </Section>
      )}

      {ch && user && (
        <Section title={t('quest.hints')} icon={<Lightbulb className="h-5 w-5 text-amber-400" />}>
          {ch.hints.length > 0 && (
            <ol className="mb-3 list-decimal space-y-2 pl-5 text-slate-300">
              {ch.hints.map((h, i) => (
                <li key={i}>{h}</li>
              ))}
            </ol>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-slate-400">
              {t('quest.hintsUsed', { used: ch.hintsUsed, total: ch.hintsTotal, score: maxScore })}
            </span>
            {!solved && ch.hintsUsed < ch.hintsTotal && (
              <button
                type="button"
                onClick={onHint}
                disabled={busy}
                className="rounded-lg border border-amber-800 px-3 py-1.5 text-sm text-amber-400 hover:bg-amber-950 disabled:opacity-50"
              >
                {t('quest.revealHint', { penalty: ch.hintPenalty })}
              </button>
            )}
          </div>
        </Section>
      )}

      {lab.playable && user && !solved && (
        <Section title={t('quest.flag')}>
          <form onSubmit={onSubmit} className="flex flex-wrap gap-3">
            <label htmlFor="flag" className="sr-only">
              {t('quest.flag')}
            </label>
            <input
              id="flag"
              value={flag}
              onChange={(e) => setFlag(e.target.value)}
              placeholder="CQ365{…}"
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 font-mono text-slate-100 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !flag.trim()}
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {busy ? t('common.loading') : t('quest.submit')}
            </button>
          </form>
        </Section>
      )}

      {feedback && (
        <p
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-sm ${feedback.kind === 'err' ? 'bg-red-950 text-red-300' : 'bg-emerald-950 text-emerald-300'}`}
        >
          {feedback.text}
        </p>
      )}

      {ch && (
        <Section title={t('quest.solution')}>
          {ch.solution ? (
            <p className="whitespace-pre-line leading-relaxed text-slate-300">{ch.solution}</p>
          ) : (
            <p className="text-sm text-slate-400">{t('quest.solutionLocked', { date: dateFmt(ch.sameDayUntil) })}</p>
          )}
        </Section>
      )}
    </div>
  );
}
