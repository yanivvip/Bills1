import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useTranslation } from 'react-i18next';
import { useRole } from '../auth/RoleProvider';
import { supabase } from '../lib/supabase';
import { friendlyError } from '../lib/errors';
import LandlordHome from './landlord/LandlordHome';
import RenterView from './RenterView';

// Root page: what you see depends on your role (landlord, renter, or brand-new user).
export default function HomePage() {
  const { t } = useTranslation();
  const { role, reload } = useRole();
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState(((session?.user.user_metadata?.full_name as string | undefined) ?? session?.user.email?.split('@')[0] ?? '').trim());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) return setError(t('errors.orgName'));
    setBusy(true);
    const { error } = await supabase.rpc('create_organization', { p_name: name.trim() });
    if (error) {
      setBusy(false);
      return setError(friendlyError(error.message, t));
    }
    await reload();
    // straight on to registering the first property
    navigate('/property/new');
  };

  if (!role) return <p className="p-4">{t('common.loading')}</p>;
  if (role.kind === 'landlord') return <LandlordHome orgId={role.orgId} />;
  if (role.kind === 'renter') return <RenterView />;

  return (
    <section className="flex flex-col gap-4 p-4">
      <h2 className="text-xl font-semibold">{t('home.welcome')}</h2>
      <p className="text-sm text-muted">{t('home.whatIsOrg')}</p>
      <form onSubmit={create} noValidate className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-4">
        <p className="text-muted">{t('home.noOrg')}</p>
        <input
          aria-label={t('home.orgName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('home.orgName')}
          className="rounded-lg bg-field px-3 py-2 outline-none focus:ring-2 focus:ring-primary"
        />
        <button disabled={busy} className="h-12 rounded-xl bg-primary font-semibold text-white disabled:opacity-60">{busy ? t('common.loading') : t('home.createOrg')}</button>
        {error && <p className="text-sm text-danger">{error}</p>}
      </form>
    </section>
  );
}
