import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../context/I18nContext';
import * as api from '../api/client';

/** Landing page for invite links: /add/:pseudo */
export function AddFriendPage() {
  const { pseudo = '' } = useParams<{ pseudo: string }>();
  const { user, loading } = useAuth();
  const { t } = useI18n();
  const [result, setResult] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (loading || !user || sent.current) return;
    sent.current = true;
    api
      .inviteFriend(pseudo)
      .then((res) =>
        setResult({
          kind: 'ok',
          text: t(res.status === 'accepted' ? 'friends.nowFriends' : 'friends.requestSent', { pseudo: res.user.pseudo }),
        })
      )
      .catch((error: Error & { apiError?: { messageKey: string } }) =>
        setResult({ kind: 'err', text: t(error.apiError?.messageKey ?? 'error.internal') })
      );
  }, [loading, user, pseudo, t]);

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-cq-panel p-6 text-center">
      <h1 className="mb-3 font-display text-xl font-semibold text-slate-100">{t('friends.addTitle', { pseudo })}</h1>
      {loading || (user && !result) ? (
        <div className="skeleton mx-auto h-5 w-48 rounded" />
      ) : !user ? (
        <>
          <p className="mb-4 text-sm text-slate-400">{t('friends.loginToAdd', { pseudo })}</p>
          <Link to="/login" className="inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-700">
            {t('nav.login')}
          </Link>
        </>
      ) : (
        <>
          <p role={result?.kind === 'err' ? 'alert' : 'status'} className={`mb-4 text-sm ${result?.kind === 'err' ? 'text-red-300' : 'text-emerald-300'}`}>
            {result?.text}
          </p>
          <Link to="/profile" className="text-sm text-emerald-400 hover:underline">
            {t('friends.backToProfile')}
          </Link>
        </>
      )}
    </section>
  );
}
