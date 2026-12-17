import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';

// The page the "forgot password" e-mail opens: the link signs the person in, and here they choose a new password.
export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const { session, loading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) return setError(t('auth.passwordHint'));
    setBusy(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) {
      const code = (err as { code?: string }).code ?? '';
      if (code === 'same_password' || /different from the old/i.test(err.message)) return setError(t('auth.samePassword'));
      if (code === 'weak_password' || /password should|weak|pwned/i.test(err.message)) return setError(t('auth.weakPassword'));
      if (/session|not authenticated|jwt/i.test(err.message)) return setError(t('auth.resetExpired'));
      return setError(`${t('errors.generic')} (${err.message})`);
    }
    navigate('/', { replace: true });
  };

  if (loading) return null;
  return (
    <div className="min-h-dvh bg-page">
      <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
        <img src="/brand/logo.svg" alt={t('app.name')} width={180} height={64} className="self-start" />
        {session ? (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-[22px] border border-line bg-card p-5">
            <h1 className="text-xl font-semibold">{t('auth.resetTitle')}</h1>
            <div className="flex flex-col gap-1.5 text-sm text-ink-2">
              <label htmlFor="new-password">{t('auth.password')}</label>
              <input id="new-password" type="password" dir="ltr" autoComplete="new-password" aria-describedby="new-password-hint" value={password} onChange={(e) => setPassword(e.target.value)} className="h-[52px] w-full rounded-xl border border-line-strong bg-white px-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/40" />
              <span id="new-password-hint" className="text-sm text-muted">{t('auth.passwordHint')}</span>
            </div>
            {error && <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">{error}</p>}
            <button disabled={busy} className="h-14 rounded-2xl bg-primary text-[17px] font-medium text-white disabled:opacity-60">
              {busy ? t('common.loading') : t('auth.resetSave')}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-4 rounded-[22px] border border-line bg-card p-5">
            <p className="text-sm text-ink-2">{t('auth.resetNoLink')}</p>
            <Link to="/signin" className="font-medium text-primary">{t('auth.signIn')}</Link>
          </div>
        )}
      </main>
    </div>
  );
}
