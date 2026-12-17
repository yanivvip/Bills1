import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import LegalLinks from '../components/LegalLinks';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';

// text-base (16px) keeps iOS Safari from zooming into the field on focus.
const inputClass =
  'h-[52px] w-full rounded-xl border border-line-strong bg-white px-4 text-base outline-none placeholder:text-faint focus:border-primary focus:ring-2 focus:ring-primary/40';

// every screen has its own address (/login opening, /signin, /signup, /join); the key resets the form when the address changes
export default function LoginPage() {
  const { pathname } = useLocation();
  return <LoginScreens key={pathname} />;
}

function LoginScreens() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { session } = useAuth();
  // Invitation links look like /login?mode=signup&email=renter@example.com
  const [params] = useSearchParams();
  const { pathname, state } = useLocation();
  const linkInvite = params.get('mode') === 'signup';
  const direct = pathname === '/signup' ? 'landlord' : pathname === '/join' ? 'renter' : pathname === '/signin' ? 'signIn' : null;
  // the opening screen comes first, unless the address or an invitation link already says who the visitor is
  const step: 'intro' | 'form' = linkInvite || direct ? 'form' : 'intro';
  const asRenter = direct === 'renter';
  const mode: 'signIn' | 'signUp' = direct === 'signIn' ? 'signIn' : linkInvite || direct ? 'signUp' : 'signIn';
  const invited = mode === 'signUp' && (linkInvite || asRenter);
  const [email, setEmail] = useState(params.get('email') ?? (state as { email?: string } | null)?.email ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    // our own checks, in Hebrew, instead of the browser's balloons
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('auth.badEmail'));
    if (!password) return setError(t('auth.needPassword'));
    if (mode === 'signUp' && password.length < 8) return setError(t('auth.passwordHint'));
    setBusy(true);
    setError(null);
    setInfo(null);
    const { error: err, data } =
      mode === 'signIn'
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });
    setBusy(false);
    if (err) setError(mode === 'signIn' ? t('auth.error') : /already|registered/i.test(err.message) ? t('auth.alreadyRegistered') : t('errors.generic'));
    else if (mode === 'signUp' && !data.session) setInfo(t('auth.checkEmail'));
  };

  const forgot = async () => {
    setError(null);
    setInfo(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(t('auth.badEmail'));
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset` });
    setBusy(false);
    if (err) {
      // a missing account is not reported (same answer either way); a failure to send is
      return setError(err.status === 429 || /rate.?limit/i.test(err.message) ? t('auth.resetLimit') : t('auth.resetFailed'));
    }
    setInfo(t('auth.resetSent'));
  };

  // Already signed in (or just signed in): go to the app.
  if (session) return <Navigate to="/" replace />;

  const signIn = mode === 'signIn';
  const open = (m: 'signIn' | 'signUp', renter = false) => navigate(m === 'signIn' ? '/signin' : renter ? '/join' : '/signup', { state: { email } });

  if (step === 'intro')
    return (
      <div className="min-h-dvh bg-page">
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col gap-7 px-6 pb-8 pt-14">
          <h1 className="self-start">
            <img src="/brand/logo.svg" alt={t('app.name')} width={180} height={64} />
          </h1>
          <div className="flex flex-1 flex-col justify-center gap-7">
            <div className="flex h-[220px] items-end justify-center overflow-hidden rounded-[28px] bg-primary-soft pb-7" aria-hidden="true">
              <svg width="200" height="150" viewBox="0 0 200 150" fill="none">
                <path d="M30 70 100 18l70 52v72H30z" fill="#fff" stroke="#0E6B5E" strokeWidth="3" strokeLinejoin="round" />
                <rect x="84" y="96" width="32" height="46" rx="4" fill="#0E6B5E" />
                <rect x="44" y="84" width="28" height="24" rx="4" fill="#E4F0EC" stroke="#0E6B5E" strokeWidth="2" />
                <rect x="128" y="84" width="28" height="24" rx="4" fill="#E4F0EC" stroke="#0E6B5E" strokeWidth="2" />
                <circle cx="168" cy="36" r="18" fill="#fff" stroke="#B7791F" strokeWidth="3" />
                <path d="M170 26l-7 11h6l-2 9 8-12h-6z" fill="#B7791F" />
                <circle cx="30" cy="40" r="16" fill="#fff" stroke="#2B6CB0" strokeWidth="3" />
                <path d="M30 30s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z" fill="#2B6CB0" />
              </svg>
            </div>
            <div>
              <p className="mb-2.5 text-[28px] font-semibold leading-tight">{t('auth.hero')}</p>
              <p className="text-base leading-relaxed text-muted">{t('auth.heroSub')}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => open('signUp')} className="h-14 rounded-2xl bg-primary text-[17px] font-medium text-white">
              {t('auth.introLandlord')}
            </button>
            <button type="button" onClick={() => open('signUp', true)} className="h-14 rounded-2xl border border-line-strong bg-white text-[17px] font-medium text-primary-dark">
              {t('auth.introInvited')}
            </button>
            <p className="mt-2 text-center text-[15px] text-muted">
              {t('auth.introRegistered')}{' '}
              <button type="button" onClick={() => open('signIn')} className="font-medium text-primary">
                {t('auth.introSignIn')}
              </button>
            </p>
          </div>
        </main>
      </div>
    );

  return (
    <div className="relative min-h-dvh overflow-hidden bg-page">
      <main className="relative mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5 py-10">
        <header className="flex flex-col gap-5">
          {!linkInvite && (
            <button type="button" onClick={() => navigate('/login')} className="-mb-2 flex h-11 items-center gap-1 self-start text-[15px] text-ink-2">
              <span className="inline-block rtl:rotate-180" aria-hidden="true">←</span> {t('common.back')}
            </button>
          )}
          <h1 className="self-start">
            <img src="/brand/logo.svg" alt={t('app.name')} width={180} height={64} />
          </h1>
          <div className="relative hidden h-[190px] items-end justify-center overflow-hidden rounded-[28px] bg-primary-soft pb-6 min-[600px]:flex" aria-hidden="true">
            <svg width="190" height="140" viewBox="0 0 200 150" fill="none">
              <path d="M30 70 100 18l70 52v72H30z" fill="#fff" stroke="#0E6B5E" strokeWidth="3" strokeLinejoin="round" />
              <rect x="84" y="96" width="32" height="46" rx="4" fill="#0E6B5E" />
              <rect x="44" y="84" width="28" height="24" rx="4" fill="#E4F0EC" stroke="#0E6B5E" strokeWidth="2" />
              <rect x="128" y="84" width="28" height="24" rx="4" fill="#E4F0EC" stroke="#0E6B5E" strokeWidth="2" />
              <circle cx="168" cy="36" r="18" fill="#fff" stroke="#B7791F" strokeWidth="3" />
              <path d="M170 26l-7 11h6l-2 9 8-12h-6z" fill="#B7791F" />
              <circle cx="30" cy="40" r="16" fill="#fff" stroke="#2B6CB0" strokeWidth="3" />
              <path d="M30 30s7 7 7 12a7 7 0 0 1-14 0c0-5 7-12 7-12z" fill="#2B6CB0" />
            </svg>
          </div>
          <p className="text-[28px] font-semibold leading-tight">{t('auth.hero')}</p>
        </header>

        <form onSubmit={submit} noValidate className="flex flex-col gap-4 rounded-[22px] border border-line bg-card p-5">
          <div>
            <h2 className="text-xl font-semibold">{invited ? t('auth.invitedTitle') : signIn ? t('auth.welcomeBack') : t('auth.createTitle')}</h2>
            <p className="mt-1 text-sm text-muted">{invited ? (email ? t('auth.invitedHint') : t('auth.invitedNoLinkHint')) : signIn ? t('auth.signInHint') : t('auth.signUpHint')}</p>
          </div>

          <label className="flex flex-col gap-1.5 text-sm text-ink-2">
            {t('auth.email')}
            <input
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              placeholder="name@example.com"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
          </label>
          <div className="flex flex-col gap-1.5 text-sm text-ink-2">
            <label htmlFor="password">{t('auth.password')}</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                aria-describedby={signIn ? undefined : 'password-hint'}
                dir="ltr"
                value={password}
                autoComplete={signIn ? 'current-password' : 'new-password'}
                onChange={(e) => setPassword(e.target.value)}
                className={`${inputClass} ltr:pr-16 rtl:pl-16`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 -translate-y-1/2 px-3 text-xs text-muted ltr:right-0 rtl:left-0"
              >
                {showPassword ? t('auth.hide') : t('auth.show')}
              </button>
            </div>
            {!signIn && <span id="password-hint" className="text-sm text-muted">{t('auth.passwordHint')}</span>}
            {signIn && (
              <button type="button" onClick={() => void forgot()} disabled={busy} className="self-start py-1 text-sm font-medium text-primary">
                {t('auth.forgot')}
              </button>
            )}
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-danger-soft p-3 text-sm text-danger">
              {error}
            </p>
          )}
          {info && <p className="rounded-lg bg-ok-soft p-3 text-sm text-ok">{info}</p>}

          <button
            disabled={busy}
            className="h-14 rounded-2xl bg-primary text-[17px] font-medium text-white active:scale-[0.99] disabled:opacity-60"
          >
            {busy ? t('common.loading') : signIn ? t('auth.signIn') : t('auth.signUp')}
          </button>
          {!signIn && (
            <p className="text-center text-sm text-muted">
              {t('auth.termsNote')}{' '}
              <Link to="/terms" className="font-medium text-primary underline">{t('auth.termsLink')}</Link>
              {' · '}
              <Link to="/privacy" className="font-medium text-primary underline">{t('auth.privacyLink')}</Link>
            </p>
          )}
        </form>

        <button type="button" className="h-14 rounded-2xl border border-line-strong bg-white text-[17px] font-medium text-primary-dark" onClick={() => open(signIn ? 'signUp' : 'signIn', asRenter)}>
          {signIn ? t('auth.toSignUp') : t('auth.toSignIn')}
        </button>
        <LegalLinks />
      </main>
    </div>
  );
}
