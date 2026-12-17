import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, FlaskConical, ShieldCheck, Terminal, BookOpen, Flag } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { useCountdown, splitDuration, pad2 } from '../hooks/useCountdown';
import { MonthCalendar } from '../components/MonthCalendar';
import { CATEGORY_TEXT } from '../components/LabCard';
import * as api from '../api/client';
import type { Friend, LeaderboardEntry, TodayResponse } from '../types';

const card = 'rounded-2xl border border-slate-800 bg-cq-panel';

function Countdown({ target, onDone }: { target: string; onDone?: () => void }) {
  const left = useCountdown(target);
  useEffect(() => {
    if (left === 0) onDone?.();
  }, [left, onDone]);
  const { days, hours, minutes, seconds } = splitDuration(left);
  const hms = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
  return (
    <strong className="block font-mono text-4xl font-semibold tracking-tight text-slate-100" aria-live="off">
      {days > 0 ? `${days}d ${hms}` : hms}
    </strong>
  );
}

function CountdownBox({ label, target, note, onDone }: { label: string; target: string; note: string; onDone?: () => void }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 text-left">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-slate-400">{label}</p>
      <Countdown target={target} onDone={onDone} />
      <p className="mt-2 text-xs text-slate-400">{note}</p>
    </div>
  );
}

function TestPhaseCard({ resetAt }: { resetAt: string }) {
  const { t, locale } = useI18n();
  const when = new Date(resetAt).toLocaleString(locale, { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' });
  return (
    <div className="rounded-2xl border border-amber-800 bg-amber-950 p-5">
      <p className="mb-1 flex items-center gap-2 font-display font-semibold text-amber-400">
        <FlaskConical className="h-5 w-5" /> {t('home.testTitle')}
      </p>
      <p className="text-sm text-slate-300">{t('home.testText', { date: `${when} UTC` })}</p>
    </div>
  );
}

function useToday() {
  const { locale } = useI18n();
  const { user } = useAuth();
  const [data, setData] = useState<TodayResponse | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    api
      .fetchToday(locale)
      .then(setData)
      .catch(() => setData(null));
  }, [locale, user?.id, tick]);
  return { data, reload, tick };
}

/* ----------------------------- Logged-out landing ----------------------------- */

function Landing({ data, reload }: { data: TodayResponse | null; reload: () => void }) {
  const { t } = useI18n();
  const season = data?.season;
  const year = season ? new Date(season.start).getUTCFullYear() : 2027;
  const quarters = [
    { label: t('home.q1Label'), title: t('home.q1Title'), text: t('home.q1Text'), cls: CATEGORY_TEXT.WEB },
    { label: t('home.q2Label'), title: t('home.q2Title'), text: t('home.q2Text'), cls: CATEGORY_TEXT.IA_LLM },
    { label: t('home.q3Label'), title: t('home.q3Title'), text: t('home.q3Text'), cls: CATEGORY_TEXT.CLOUD },
    { label: t('home.q4Label'), title: t('home.q4Title'), text: t('home.q4Text'), cls: CATEGORY_TEXT.AGENTS },
  ];
  const steps = [
    { icon: BookOpen, title: t('home.step1Title'), text: t('home.step1Text') },
    { icon: Terminal, title: t('home.step2Title'), text: t('home.step2Text') },
    { icon: Flag, title: t('home.step3Title'), text: t('home.step3Text') },
  ];

  return (
    <div className="space-y-16 pb-8">
      <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <span className="mb-5 inline-block rounded-full border border-emerald-800 bg-emerald-950 px-3 py-1 font-mono text-xs text-emerald-400">
            {t('home.seasonBadge', { year })}
          </span>
          <h1 className="mb-5 font-display text-4xl font-bold leading-[1.05] tracking-tight text-slate-100 sm:text-6xl">
            {t('home.heroTitle')}
          </h1>
          <p className="mb-7 max-w-xl text-lg leading-relaxed text-slate-300">{t('home.heroText')}</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/register" className="rounded-xl bg-emerald-600 px-6 py-3 font-bold text-white hover:bg-emerald-700">
              {t('home.ctaRegister')}
            </Link>
            <Link to="/login" className="rounded-xl border border-slate-700 bg-cq-panel px-6 py-3 font-semibold text-slate-100 hover:border-slate-600">
              {t('nav.login')}
            </Link>
            <span className="text-sm text-slate-400">{t('home.ctaNote')}</span>
          </div>
        </div>

        <div className={`${card} space-y-5 p-6`}>
          {data?.next && (
            <CountdownBox
              label={season?.testPhase && !data.today ? t('home.seasonStartsIn') : t('home.nextQuestIn')}
              target={data.next.unlockAt}
              note={t('home.opensAtUtc')}
              onDone={reload}
            />
          )}
          <MiniGrid testPhase={!!season?.testPhase} />
        </div>
      </section>

      {season?.testPhase && <TestPhaseCard resetAt={season.resetAt} />}

      <section>
        <h2 className="mb-6 font-display text-3xl font-bold text-slate-100">{t('home.monthsTitle')}</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {quarters.map((q) => (
            <div key={q.label} className={`${card} p-6`}>
              <p className={`mb-2 text-xs font-bold uppercase tracking-wide ${q.cls}`}>{q.label}</p>
              <h3 className="mb-2 font-display text-lg font-semibold text-slate-100">{q.title}</h3>
              <p className="text-sm leading-relaxed text-slate-400">{q.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-6 font-display text-3xl font-bold text-slate-100">{t('home.howTitle')}</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {steps.map(({ icon: Icon, title, text }, i) => (
            <div key={title} className={`${card} p-6`}>
              <Icon className="mb-3 h-6 w-6 text-emerald-400" />
              <h3 className="mb-2 font-display text-lg font-semibold text-slate-100">
                {i + 1}. {title}
              </h3>
              <p className="text-sm leading-relaxed text-slate-400">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={`${card} flex flex-wrap items-center justify-between gap-4 p-7`}>
        <div className="flex items-center gap-4">
          <ShieldCheck className="h-10 w-10 text-emerald-400" />
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-100">{t('home.gradesTitle')}</h2>
            <p className="text-sm text-slate-400">{t('home.gradesText')}</p>
          </div>
        </div>
        <Link to="/register" className="rounded-xl bg-emerald-600 px-6 py-3 font-bold text-white hover:bg-emerald-700">
          {t('home.ctaRegister')}
        </Link>
      </section>
    </div>
  );
}

/** Small day grid like geek-advent's hero: open days green, upcoming days grey. */
function MiniGrid({ testPhase }: { testPhase: boolean }) {
  const { locale } = useI18n();
  const month = testPhase ? 1 : new Date().getUTCMonth() + 1;
  const [days, setDays] = useState<{ n: number; open: boolean }[]>([]);
  useEffect(() => {
    api
      .fetchLabs(month, locale)
      .then((r) => setDays(r.labs.map((l) => ({ n: l.dayOfMonth, open: l.state !== 'locked' }))))
      .catch(() => setDays([]));
  }, [month, locale]);
  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((d) => (
        <span
          key={d.n}
          className={`flex aspect-square items-center justify-center rounded-lg border font-mono text-sm ${
            d.open ? 'border-emerald-700 bg-emerald-950 text-emerald-400' : 'border-slate-800 bg-slate-900 text-slate-500'
          }`}
        >
          {pad2(d.n)}
        </span>
      ))}
    </div>
  );
}

/* ----------------------------- Logged-in dashboard ----------------------------- */

function TodayHero({ data, reload }: { data: TodayResponse; reload: () => void }) {
  const { t } = useI18n();
  const q = data.today;
  const sameDay = !!q?.isToday && q.state !== 'completed';
  const bonusXp = q ? Math.round(q.xp * (sameDay ? 1.2 : 1)) : 0;

  return (
    <section className={`${card} grid gap-6 rounded-[20px] p-6 sm:p-7 md:grid-cols-[1fr_auto] md:items-center`}>
      <div>
        {q ? (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              {q.isToday && (
                <span className="rounded-full border border-emerald-800 bg-emerald-950 px-2.5 py-1 font-mono text-emerald-400">
                  {t('home.unlockedAt')}
                </span>
              )}
              <span className="text-slate-400">
                {t('home.dayOf', { n: q.dayOfYear })} · {t(`category.${q.category}`)}
              </span>
            </div>
            <h1 className="mb-3 font-display text-3xl font-bold leading-tight text-slate-100 sm:text-[40px]">
              {t('quest.day', { n: q.dayOfYear })} · {q.title}
            </h1>
            <p className="mb-5 max-w-xl text-slate-300">{q.isToday ? t('home.todayText') : q.description}</p>
            <div className="flex flex-wrap items-center gap-3">
              <Link to={`/quest/${q.id}`} className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-700">
                {q.state === 'completed' ? t('home.review') : t('home.startQuest')} →
              </Link>
              {q.playable && q.state !== 'completed' && (
                <span className="text-sm text-slate-400">
                  {t('home.upTo')} <span className="font-mono text-amber-400">+{bonusXp} XP</span>
                  {sameDay ? ` · ${t('home.bonusActive')}` : ''}
                </span>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 className="mb-3 font-display text-3xl font-bold text-slate-100 sm:text-[40px]">{t('home.preSeasonTitle')}</h1>
            <p className="text-slate-300">{t('home.preSeasonText')}</p>
          </>
        )}
      </div>
      {data.next && (
        <CountdownBox
          label={q ? t('home.nextQuestIn') : t('home.seasonStartsIn')}
          target={data.next.unlockAt}
          note={t('home.opensAtUtc')}
          onDone={reload}
        />
      )}
    </section>
  );
}

function GradeCard() {
  const { t } = useI18n();
  const { stats } = useAuth();
  if (!stats) return <div className={`${card} skeleton h-60`} />;
  const missing = stats.xpToNextGrade;
  const min = stats.grade.minXp ?? 0;
  const pct = stats.grade.id === 'unranked' ? 0 : missing === null ? 100 : Math.min(100, ((stats.totalXp - min) / Math.max(1, stats.totalXp - min + missing)) * 100);
  return (
    <div className={`${card} p-5`}>
      <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-slate-400">{t('calendar.yourGrade')}</p>
      <div className="mb-3 flex items-baseline justify-between">
        <span className="font-display text-2xl font-bold text-slate-100">{t(stats.grade.labelKey)}</span>
        <span className="font-mono text-sm text-amber-400">{stats.totalXp.toLocaleString()} XP</span>
      </div>
      <div className="mb-2 h-2 overflow-hidden rounded-full bg-slate-900" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>
      <p className="mb-4 text-sm text-slate-400">
        {stats.grade.id === 'unranked' ? t('home.unrankedHint') : missing === null ? t('profile.maxGrade') : t('calendar.xpMissing', { xp: missing.toLocaleString() })}
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl bg-slate-900 px-3 py-3">
          <p className="font-mono text-lg font-semibold text-slate-100">{stats.labsCompleted}/365</p>
          <p className="text-xs text-slate-400">{t('profile.labs')}</p>
        </div>
        <div className="rounded-xl bg-slate-900 px-3 py-3">
          <p className="font-mono text-lg font-semibold text-slate-100">{stats.avgScore ?? 0}</p>
          <p className="text-xs text-slate-400">{t('profile.avgScore')}</p>
        </div>
      </div>
    </div>
  );
}

type Row = { key: string; pseudo: string; avatarUrl: string | null; xp: number; me: boolean };

function MiniLeaderboard({ refreshKey }: { refreshKey: number }) {
  const { t } = useI18n();
  const { user, stats } = useAuth();
  const [scope, setScope] = useState<'friends' | 'global'>('friends');
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    setRows(null);
    if (scope === 'friends') {
      api
        .fetchFriends()
        .then((r) => {
          const me: Row = { key: 'me', pseudo: user?.pseudo ?? '', avatarUrl: user?.avatarUrl ?? null, xp: stats?.totalXp ?? 0, me: true };
          const others = r.friends.map((f: Friend) => ({ key: f.id, pseudo: f.pseudo, avatarUrl: f.avatarUrl, xp: f.totalXp, me: false }));
          setRows([me, ...others].sort((a, b) => b.xp - a.xp));
        })
        .catch(() => setRows([]));
    } else {
      api
        .fetchLeaderboard({ scope: 'all', limit: 5 })
        .then((r) =>
          setRows(r.entries.map((e: LeaderboardEntry) => ({ key: e.userId, pseudo: e.pseudo, avatarUrl: e.avatarUrl, xp: e.xp, me: e.isCurrentUser })))
        )
        .catch(() => setRows([]));
    }
  }, [scope, user?.pseudo, user?.avatarUrl, stats?.totalXp, refreshKey]);

  return (
    <div className={`${card} p-5`}>
      <h2 className="mb-3 font-display text-lg font-semibold text-slate-100">{t('home.leaderboardTitle')}</h2>
      <div role="tablist" className="mb-3 grid grid-cols-2 rounded-xl border border-slate-800 p-1 text-sm">
        {(['friends', 'global'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            type="button"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={`rounded-lg py-1.5 ${scope === s ? 'bg-slate-900 font-semibold text-slate-100' : 'text-slate-400'}`}
          >
            {t(s === 'friends' ? 'home.friends' : 'home.global')}
          </button>
        ))}
      </div>
      {!rows ? (
        <div className="skeleton h-24 rounded-xl" />
      ) : (
        <ol className="space-y-1.5">
          {rows.map((r, i) => (
            <li key={r.key} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${r.me ? 'bg-slate-900' : ''}`}>
              <span className="w-4 font-mono text-xs text-slate-500">{i + 1}</span>
              {r.avatarUrl ? (
                <img src={r.avatarUrl} alt="" className="h-7 w-7 rounded-full bg-slate-800 object-cover" />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-violet-600 text-xs font-bold text-white">
                  {r.pseudo.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className={`min-w-0 flex-1 truncate text-sm ${r.me ? 'font-semibold text-emerald-400' : 'text-slate-200'}`}>{r.pseudo}</span>
              <span className="font-mono text-xs text-amber-400">{r.xp.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
      <Link to="/leaderboard" className="mt-3 inline-block text-sm text-emerald-400 hover:underline">
        {t('home.fullLeaderboard')}
      </Link>
    </div>
  );
}

function Dashboard({ data, reload, tick }: { data: TodayResponse | null; reload: () => void; tick: number }) {
  const { t } = useI18n();
  const initialMonth = data?.season.testPhase ? 1 : new Date().getUTCMonth() + 1;
  const year = data ? new Date(data.season.start).getUTCFullYear() : 2027;
  return (
    <div className="grid items-start gap-7 pb-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-8">
        {data ? <TodayHero data={data} reload={reload} /> : <div className={`${card} skeleton h-72`} />}
        {data && <MonthCalendar key={initialMonth} initialMonth={initialMonth} refreshKey={tick} />}
      </div>
      <aside className="space-y-5">
        {data?.season.testPhase && <TestPhaseCard resetAt={data.season.resetAt} />}
        <GradeCard />
        <MiniLeaderboard refreshKey={tick} />
        <div className="rounded-2xl border border-amber-800 bg-cq-panel p-5">
          <Award className="mb-2 h-6 w-6 text-amber-400" />
          <h2 className="mb-1 font-display text-lg font-semibold text-slate-100">{t('home.certTitle', { year })}</h2>
          <p className="mb-2 text-sm text-slate-400">{t('home.certText')}</p>
          <Link to="/legal/rules" className="text-sm text-emerald-400 hover:underline">
            {t('home.readRules')}
          </Link>
        </div>
      </aside>
    </div>
  );
}

export function HomePage() {
  const { user, loading } = useAuth();
  const { data, reload, tick } = useToday();
  if (loading) return <div className="skeleton h-96 rounded-2xl" />;
  return user ? <Dashboard data={data} reload={reload} tick={tick} /> : <Landing data={data} reload={reload} />;
}
