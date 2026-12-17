import { ChangeEvent, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { Camera, Pencil } from 'lucide-react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import { GradesLadder } from '../components/GradesLadder';
import { FriendsCard } from '../components/FriendsCard';
import * as api from '../api/client';
import { toSquareAvatar } from '../utils/image';
import type { GradeId } from '../types';

const TOTAL_LABS = 365;
const PSEUDO_RE = /^[a-zA-Z0-9._-]{3,20}$/;

type Feedback = { kind: 'ok' | 'err'; text: string } | null;

function apiErrorKey(error: unknown): string | undefined {
  return (error as Error & { apiError?: { messageKey: string } })?.apiError?.messageKey;
}

function Card({ title, children, danger }: { title?: string; children: ReactNode; danger?: boolean }) {
  return (
    <section
      className={`rounded-2xl border bg-cq-panel p-5 sm:p-6 ${danger ? 'border-red-900/60' : 'border-slate-800'}`}
    >
      {title && (
        <h2 className={`mb-4 font-display text-lg font-semibold ${danger ? 'text-red-300' : 'text-slate-100'}`}>
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

function FeedbackLine({ value }: { value: Feedback }) {
  if (!value) return null;
  return (
    <p
      role={value.kind === 'err' ? 'alert' : 'status'}
      className={`mt-2 text-sm ${value.kind === 'err' ? 'text-red-300' : 'text-emerald-300'}`}
    >
      {value.text}
    </p>
  );
}

const inputCls =
  'min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-slate-100 placeholder:text-slate-600 focus:border-emerald-600 focus:outline-none';
const saveBtnCls =
  'shrink-0 rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-emerald-600 hover:text-emerald-300 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-700 disabled:hover:text-slate-200';

export function ProfilePage() {
  const { user, stats, loading, refreshMe, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  const [pseudo, setPseudo] = useState('');
  const [certName, setCertName] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState<'pseudo' | 'cert' | 'reminders' | 'delete' | null>(null);
  const [pseudoFb, setPseudoFb] = useState<Feedback>(null);
  const [certFb, setCertFb] = useState<Feedback>(null);
  const [remindersFb, setRemindersFb] = useState<Feedback>(null);
  const [deleteFb, setDeleteFb] = useState<Feedback>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarFb, setAvatarFb] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    setPseudo(user.pseudo);
    setCertName(user.certificateName ?? '');
  }, [user]);

  if (loading) {
    return (
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[360px_1fr]">
        <div className="skeleton h-80 rounded-2xl" />
        <div className="skeleton h-96 rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const me = user;
  const totalXp = stats?.totalXp ?? 0;
  const labsDone = stats?.labsCompleted ?? 0;
  const gradeId = (stats?.grade?.id ?? 'novice') as GradeId;
  const avgScore = stats?.avgScore ?? null;
  const initials = me.pseudo.slice(0, 2).toUpperCase();
  const displayName = me.certificateName || me.pseudo;

  async function save(
    field: 'pseudo' | 'cert' | 'reminders',
    data: Parameters<typeof api.updateProfile>[0],
    setFb: (f: Feedback) => void
  ) {
    setFb(null);
    setBusy(field);
    try {
      await api.updateProfile(data);
      await refreshMe();
      setFb({ kind: 'ok', text: t('profile.saved') });
    } catch (error) {
      setFb({ kind: 'err', text: t(apiErrorKey(error) ?? 'error.internal') });
    } finally {
      setBusy(null);
    }
  }

  function onSavePseudo(e: FormEvent) {
    e.preventDefault();
    const next = pseudo.trim();
    if (!PSEUDO_RE.test(next)) {
      setPseudoFb({ kind: 'err', text: t('profile.pseudoHint') });
      return;
    }
    void save('pseudo', { pseudo: next }, setPseudoFb);
  }

  function onSaveCertName(e: FormEvent) {
    e.preventDefault();
    const next = certName.trim();
    if (!next) return;
    void save('cert', { certificateName: next }, setCertFb);
  }

  async function onDelete(e: FormEvent) {
    e.preventDefault();
    if (confirm.trim().toLowerCase() !== me.pseudo.toLowerCase()) return;
    setDeleteFb(null);
    setBusy('delete');
    try {
      await api.deleteAccount(confirm.trim());
      navigate('/', { replace: true });
      await logout().catch(() => {});
    } catch (error) {
      setDeleteFb({ kind: 'err', text: t(apiErrorKey(error) ?? 'error.internal') });
      setBusy(null);
    }
  }

  async function onPickAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarFb(null);
    setAvatarBusy(true);
    try {
      await api.uploadAvatar(await toSquareAvatar(file));
      await refreshMe();
    } catch (error) {
      setAvatarFb(t(apiErrorKey(error) ?? (error as Error).message ?? 'error.internal'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function onRemoveAvatar() {
    setAvatarFb(null);
    setAvatarBusy(true);
    try {
      await api.removeAvatar();
      await refreshMe();
    } catch (error) {
      setAvatarFb(t(apiErrorKey(error) ?? 'error.internal'));
    } finally {
      setAvatarBusy(false);
    }
  }

  const hasUploadedAvatar = !!me.avatarUrl?.startsWith('/api/avatars/');
  const pseudoUnchanged = pseudo.trim() === me.pseudo;
  const certUnchanged = certName.trim() === (me.certificateName ?? '') || !certName.trim();
  const confirmOk = confirm.trim().toLowerCase() === me.pseudo.toLowerCase();

  return (
    <div className="mx-auto grid max-w-5xl items-start gap-6 pb-8 lg:grid-cols-[360px_1fr]">
      {/* Side column: identity + grades */}
      <div className="space-y-6">
        <Card>
          <div className="mb-5 flex items-center gap-4">
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={avatarBusy}
                className="group relative block h-[72px] w-[72px] overflow-hidden rounded-full ring-2 ring-slate-700 transition hover:ring-emerald-500 disabled:opacity-60"
                aria-label={t('profile.changePhoto')}
                title={t('profile.changePhoto')}
              >
                {me.avatarUrl ? (
                  <img src={me.avatarUrl} alt="" width={72} height={72} className="h-full w-full bg-slate-700 object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-violet-700/50 font-display text-2xl font-bold text-violet-100">
                    {initials}
                  </span>
                )}
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100">
                  <Camera className="h-5 w-5" />
                </span>
              </button>
              <span
                className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-cq-panel"
                aria-hidden
              >
                <Pencil className="h-3 w-3" />
              </span>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                className="hidden"
                onChange={onPickAvatar}
              />
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-semibold text-slate-100">{displayName}</h1>
              <p className="truncate text-sm text-slate-400">{me.email}</p>
              <p className="truncate text-sm text-slate-500">@{me.pseudo.toLowerCase()}</p>
              <p className="truncate text-sm text-slate-500">{t('profile.signedInEmail')}</p>
              {hasUploadedAvatar && (
                <button
                  type="button"
                  onClick={onRemoveAvatar}
                  disabled={avatarBusy}
                  className="mt-0.5 text-xs text-slate-500 hover:text-red-300 disabled:opacity-50"
                >
                  {t('profile.removePhoto')}
                </button>
              )}
            </div>
          </div>

          {avatarFb && (
            <p role="alert" className="-mt-3 mb-4 text-sm text-red-300">
              {avatarFb}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-slate-900/90 px-3 py-3">
              <p className="font-mono text-xl font-semibold text-amber-400">{totalXp.toLocaleString()}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('profile.xp')}</p>
            </div>
            <div className="rounded-xl bg-slate-900/90 px-3 py-3">
              <p className="font-mono text-xl font-semibold text-slate-100">
                {labsDone}
                <span className="text-slate-600">/{TOTAL_LABS}</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">{t('profile.labs')}</p>
            </div>
            <div className="rounded-xl bg-slate-900/90 px-3 py-3">
              <p className="font-mono text-xl font-semibold text-slate-100">{avgScore ?? 0}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t('profile.avgScore')}</p>
            </div>
          </div>

          {labsDone === 0 && (
            <p className="mt-4 text-sm text-slate-400">
              {t('profile.emptyProgress')}{' '}
              <Link to="/" className="text-emerald-400 hover:underline">
                {t('nav.calendar')}
              </Link>
            </p>
          )}

          <Link
            to="/certificate"
            className="mt-4 block rounded-xl border border-slate-700 px-4 py-2.5 text-center text-sm font-medium text-slate-200 transition hover:border-emerald-600 hover:text-emerald-300"
          >
            {t('profile.certificate')}
          </Link>
        </Card>

        <GradesLadder currentId={gradeId} totalXp={totalXp} />
      </div>

      {/* Main column: friends + settings + danger zone */}
      <div className="space-y-6">
        <FriendsCard myPseudo={me.pseudo} />

        <Card title={t('profile.settings')}>
          <form onSubmit={onSavePseudo}>
            <label htmlFor="pseudo" className="mb-1.5 block text-sm font-medium text-slate-300">
              {t('profile.pseudo')}
            </label>
            <div className="flex gap-3">
              <input
                id="pseudo"
                value={pseudo}
                onChange={(e) => setPseudo(e.target.value)}
                maxLength={20}
                autoComplete="username"
                className={inputCls}
              />
              <button type="submit" disabled={pseudoUnchanged || busy !== null} className={saveBtnCls}>
                {busy === 'pseudo' ? t('common.loading') : t('profile.save')}
              </button>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">{t('profile.pseudoHint')}</p>
            <FeedbackLine value={pseudoFb} />
          </form>

          <form onSubmit={onSaveCertName} className="mt-5">
            <label htmlFor="certName" className="mb-1.5 block text-sm font-medium text-slate-300">
              {t('profile.certificateName')}
            </label>
            <div className="flex gap-3">
              <input
                id="certName"
                value={certName}
                onChange={(e) => setCertName(e.target.value)}
                maxLength={80}
                placeholder={me.pseudo}
                autoComplete="name"
                className={inputCls}
              />
              <button type="submit" disabled={certUnchanged || busy !== null} className={saveBtnCls}>
                {busy === 'cert' ? t('common.loading') : t('profile.save')}
              </button>
            </div>
            <FeedbackLine value={certFb} />
          </form>

          <label className="mt-5 flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={!!me.emailReminders}
              disabled={busy !== null}
              onChange={(e) => void save('reminders', { emailReminders: e.target.checked }, setRemindersFb)}
              className="mt-1 h-4 w-4 shrink-0 accent-emerald-500"
            />
            <span>
              <strong className="block text-sm font-semibold text-slate-200">{t('profile.emailReminders')}</strong>
              <span className="text-sm text-slate-400">
                {t('profile.emailRemindersHint', { email: me.email })}
              </span>
            </span>
          </label>
          <FeedbackLine value={remindersFb} />
        </Card>

        <Card title={t('profile.deleteTitle')} danger>
          <p className="mb-4 text-sm text-slate-400">{t('profile.deleteHint')}</p>
          <form onSubmit={onDelete}>
            <label htmlFor="confirmDelete" className="mb-1.5 block text-sm font-medium text-slate-300">
              {t('profile.deleteConfirm', { pseudo: me.pseudo })}
            </label>
            <div className="flex gap-3">
              <input
                id="confirmDelete"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="off"
                className={inputCls}
              />
              <button
                type="submit"
                disabled={!confirmOk || busy !== null}
                className="shrink-0 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-red-600"
              >
                {busy === 'delete' ? t('common.loading') : t('profile.deleteButton')}
              </button>
            </div>
            <FeedbackLine value={deleteFb} />
          </form>
        </Card>
      </div>
    </div>
  );
}
