import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Check, Copy, X } from 'lucide-react';
import { useI18n } from '../context/I18nContext';
import * as api from '../api/client';
import type { FriendUser, FriendsResponse } from '../types';

function apiErrorKey(error: unknown): string | undefined {
  return (error as Error & { apiError?: { messageKey: string } })?.apiError?.messageKey;
}

function Avatar({ user }: { user: Pick<FriendUser, 'pseudo' | 'avatarUrl'> }) {
  return user.avatarUrl ? (
    <img src={user.avatarUrl} alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-full bg-slate-800" />
  ) : (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
      {user.pseudo.slice(0, 2).toUpperCase()}
    </span>
  );
}

const iconBtn =
  'flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 text-slate-400 transition hover:text-slate-100 disabled:opacity-40';

export function FriendsCard({ myPseudo }: { myPseudo: string }) {
  const { t } = useI18n();
  const [data, setData] = useState<FriendsResponse | null>(null);
  const [pseudo, setPseudo] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const inviteLink = `${window.location.origin}/add/${encodeURIComponent(myPseudo)}`;

  const load = useCallback(async () => {
    try {
      setData(await api.fetchFriends());
    } catch {
      setData({ friends: [], incoming: [], outgoing: [] });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>, okText?: string) {
    setBusy(true);
    setFeedback(null);
    try {
      await action();
      if (okText) setFeedback({ kind: 'ok', text: okText });
      await load();
    } catch (error) {
      setFeedback({ kind: 'err', text: t(apiErrorKey(error) ?? 'error.internal') });
    } finally {
      setBusy(false);
    }
  }

  function onInvite(e: FormEvent) {
    e.preventDefault();
    const target = pseudo.trim();
    if (!target) return;
    void run(async () => {
      const res = await api.inviteFriend(target);
      setPseudo('');
      setFeedback({
        kind: 'ok',
        text: t(res.status === 'accepted' ? 'friends.nowFriends' : 'friends.requestSent', { pseudo: res.user.pseudo }),
      });
    });
  }

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFeedback({ kind: 'err', text: inviteLink });
    }
  }

  const empty = data && !data.friends.length && !data.incoming.length && !data.outgoing.length;

  return (
    <section className="rounded-2xl border border-slate-800 bg-cq-panel p-5 sm:p-6">
      <h2 className="mb-4 font-display text-lg font-semibold text-slate-100">{t('friends.title')}</h2>

      <form onSubmit={onInvite} className="flex gap-3">
        <label htmlFor="friendPseudo" className="sr-only">
          {t('friends.placeholder')}
        </label>
        <input
          id="friendPseudo"
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          placeholder={t('friends.placeholder')}
          maxLength={32}
          autoComplete="off"
          className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-slate-100 placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!pseudo.trim() || busy}
          className="shrink-0 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t('friends.invite')}
        </button>
      </form>

      <div className="mt-3 flex items-center gap-3 rounded-xl bg-slate-900 px-4 py-3">
        <code className="min-w-0 flex-1 truncate font-mono text-sm text-slate-300">{inviteLink}</code>
        <button
          type="button"
          onClick={onCopy}
          className="flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-700 bg-cq-panel px-3 py-1.5 text-sm font-medium text-slate-200 transition hover:border-emerald-600"
        >
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
          {copied ? t('friends.copied') : t('friends.copyLink')}
        </button>
      </div>

      {feedback && (
        <p
          role={feedback.kind === 'err' ? 'alert' : 'status'}
          className={`mt-3 text-sm ${feedback.kind === 'err' ? 'text-red-300' : 'text-emerald-300'}`}
        >
          {feedback.text}
        </p>
      )}

      {!data && <div className="skeleton mt-4 h-10 rounded-xl" />}
      {empty && <p className="mt-4 text-sm text-slate-400">{t('friends.empty')}</p>}

      {data && data.incoming.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-slate-300">{t('friends.incoming')}</h3>
          <ul className="space-y-2">
            {data.incoming.map((u) => (
              <li key={u.friendshipId} className="flex items-center gap-3 rounded-xl border border-slate-800 px-3 py-2">
                <Avatar user={u} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">@{u.pseudo}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api.acceptFriend(u.friendshipId))}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {t('friends.accept')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api.removeFriend(u.friendshipId))}
                  className={iconBtn}
                  aria-label={t('friends.decline')}
                  title={t('friends.decline')}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data && data.friends.length > 0 && (
        <ul className="mt-5 space-y-2">
          {data.friends.map((f) => (
            <li key={f.friendshipId} className="flex items-center gap-3 rounded-xl border border-slate-800 px-3 py-2">
              <Avatar user={f} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-200">@{f.pseudo}</span>
              <span className="font-mono text-xs text-amber-400">{f.totalXp.toLocaleString()} XP</span>
              <span className="w-16 text-right font-mono text-xs text-slate-500">
                {t('friends.labs', { n: f.labsCompleted })}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.removeFriend(f.friendshipId))}
                className={iconBtn}
                aria-label={t('friends.remove', { pseudo: f.pseudo })}
                title={t('friends.remove', { pseudo: f.pseudo })}
              >
                <X className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {data && data.outgoing.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold text-slate-300">{t('friends.outgoing')}</h3>
          <ul className="space-y-2">
            {data.outgoing.map((u) => (
              <li key={u.friendshipId} className="flex items-center gap-3 rounded-xl border border-dashed border-slate-700 px-3 py-2">
                <Avatar user={u} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-400">@{u.pseudo}</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(() => api.removeFriend(u.friendshipId))}
                  className="text-xs text-slate-400 hover:text-red-300 disabled:opacity-50"
                >
                  {t('friends.cancel')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
