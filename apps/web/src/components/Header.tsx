import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CalendarDays, Trophy, LogOut, User, Award, Zap, Moon, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import type { Locale } from '../i18n';

export function Header() {
  const { user, stats, logout } = useAuth();
  const { t, locale, setLocale, locales } = useI18n();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'
  );

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem('cq-theme', next);
    } catch {
      /* storage unavailable — theme still applies for this session */
    }
    setTheme(next);
  }
  const menuRef = useRef<HTMLDivElement>(null);

  const done = stats?.labsCompleted ?? 0;
  const progress = Math.min(100, (done / 365) * 100);
  const totalXp = stats?.totalXp ?? 0;

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const navItems = [
    { to: '/', label: t('nav.calendar'), icon: CalendarDays },
    { to: '/leaderboard', label: t('nav.leaderboard'), icon: Trophy },
  ];

  const initials = (user?.pseudo ?? user?.email ?? '?')
    .slice(0, 2)
    .toUpperCase();

  const gradeLabel = stats?.grade ? t(stats.grade.labelKey) : '—';

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
      <div className="mx-auto flex h-[68px] max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Link to="/" className="shrink-0 font-display text-xl font-bold tracking-tight text-emerald-400">
          CyberQuest 365
        </Link>

        <nav aria-label={t('nav.main')} className="hidden items-center gap-1 sm:flex">
          {navItems.map(({ to, label }) => (
            <Link
              key={to}
              to={to}
              className={`rounded-lg px-3 py-2 text-[15px] transition-colors ${
                location.pathname === to
                  ? 'font-semibold text-slate-100'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-cq-panel text-slate-200 transition-colors hover:border-slate-700"
            aria-label={t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark')}
            title={t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark')}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <div
            role="group"
            aria-label={t('nav.language')}
            className="flex items-center gap-0.5 rounded-xl border border-slate-800 bg-cq-panel p-1"
          >
            {locales.map((l: Locale) => (
              <button
                key={l}
                onClick={() => setLocale(l)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                  locale === l ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
                aria-pressed={locale === l}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>

          {user ? (
            <>
              <span
                className="hidden h-10 items-center gap-1.5 rounded-xl border border-amber-800 bg-amber-950 px-3 font-mono text-sm text-amber-400 sm:inline-flex"
                title={t('profile.xp')}
              >
                <Zap className="h-4 w-4" />
                {totalXp.toLocaleString()} XP
              </span>

              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-violet-600 text-sm font-bold text-white ring-offset-2 ring-offset-cq-dark transition hover:ring-2 hover:ring-violet-400"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label={t('nav.profile')}
                >
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt="" className="h-full w-full bg-slate-800 object-cover" />
                  ) : (
                    initials
                  )}
                </button>

                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-800 bg-cq-panel shadow-xl"
                  >
                    <div className="border-b border-slate-800 px-4 py-3">
                      <p className="truncate text-sm font-semibold text-slate-100">
                        {user.certificateName || user.pseudo}
                      </p>
                      <p className="truncate text-xs text-slate-400">@{user.pseudo}</p>
                      <p className="mt-1 text-xs text-emerald-400">{gradeLabel}</p>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">{done} / 365</span>
                      </div>
                    </div>
                    <Link
                      to="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-900"
                      role="menuitem"
                    >
                      <User className="h-4 w-4" />
                      {t('nav.profile')}
                    </Link>
                    <Link
                      to="/certificate"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-200 hover:bg-slate-900"
                      role="menuitem"
                    >
                      <Award className="h-4 w-4" />
                      {t('nav.certificate')}
                    </Link>
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 border-t border-slate-800 px-4 py-2.5 text-left text-sm text-rose-300 hover:bg-slate-900"
                      role="menuitem"
                    >
                      <LogOut className="h-4 w-4" />
                      {t('nav.logout')}
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Link
              to="/login"
              className="flex h-10 items-center rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700"
            >
              {t('nav.login')}
            </Link>
          )}
        </div>
      </div>

      {/* Mobile nav */}
      <nav aria-label={t('nav.main')} className="flex gap-1 border-t border-slate-800 px-4 py-1.5 sm:hidden">
        {navItems.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm ${
              location.pathname === to ? 'font-semibold text-slate-100' : 'text-slate-400'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
