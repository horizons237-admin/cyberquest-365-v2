import { Link, Outlet } from 'react-router-dom';
import { Header } from './Header';
import { useI18n } from '../context/I18nContext';

export function Layout() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <Outlet />
      </main>
      <footer className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2 px-4 py-8 text-sm text-slate-400 sm:px-6">
        <span>© {new Date().getFullYear()} CyberQuest 365</span>
        <Link to="/legal/privacy" className="hover:text-slate-100">
          {t('footer.privacy')}
        </Link>
        <Link to="/legal/terms" className="hover:text-slate-100">
          {t('footer.terms')}
        </Link>
        <Link to="/legal/rules" className="hover:text-slate-100">
          {t('footer.rules')}
        </Link>
      </footer>
    </div>
  );
}
