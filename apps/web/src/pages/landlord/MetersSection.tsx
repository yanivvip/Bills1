import { flashSaved } from '../../lib/savedToast';
import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { card, input, primary } from './shared';
import ConfirmDialog from '../../components/ConfirmDialog';

interface Meter {
  id: string;
  kind: 'electricity' | 'water';
  name: string;
  unit_id: string | null;
  meter_number?: string | null;
  owner?: string | null;
}

const OWNERS = ['utility', 'landlord', 'renter', 'other'] as const;

// All meters of a property: main (building) meters and the sub-meter of each unit. Meters are managed only here.
export default function MetersSection({ orgId, propertyId, units }: { orgId: string; propertyId: string; units: { id: string; name: string }[] }) {
  const { t } = useTranslation();
  const [meters, setMeters] = useState<Meter[] | null>(null);
  const [kind, setKind] = useState<Meter['kind']>('electricity');
  const [where, setWhere] = useState(''); // '' = the whole property, else a unit id
  const [name, setName] = useState('');
  const [number, setNumber] = useState('');
  const [owner, setOwner] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ number: '', owner: '' });
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState<Meter | null>(null);

  const load = async () => {
    let res: { data: unknown; error: unknown } = await supabase.from('meters').select('id,kind,name,unit_id,meter_number,owner').eq('property_id', propertyId).order('created_at');
    // before the meter-details columns exist the list still loads
    if (res.error) res = await supabase.from('meters').select('id,kind,name,unit_id').eq('property_id', propertyId).order('created_at');
    setMeters((res.data as Meter[]) ?? []);
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from('meters').insert({
      org_id: orgId,
      property_id: propertyId,
      unit_id: where || null,
      kind,
      name: name.trim() || t(`meters.default.${kind}`),
      ...(number.trim() ? { meter_number: number.trim() } : {}),
      ...(owner ? { owner } : {}),
    });
    setError(error?.message ?? '');
    if (!error) {
      setName('');
      setNumber('');
      setOwner('');
      await load();
    }
  };

  const saveDetails = async (m: Meter) => {
    const { error } = await supabase.from('meters').update({ meter_number: draft.number.trim() || null, owner: draft.owner || null }).eq('id', m.id);
    setError(error ? t('errors.generic') : '');
    if (!error) {
      setEditing(null);
      flashSaved();
      await load();
    }
  };

  const remove = async (m: Meter) => {
    setRemoving(null);
    const { error } = await supabase.from('meters').delete().eq('id', m.id);
    setError(error ? t('meters.removeFailed') : '');
    if (!error) await load();
  };

  const unitName = (id: string | null) => (id ? units.find((u) => u.id === id)?.name ?? '' : t('meters.building'));

  return (
    <div className="flex flex-col gap-2">
      {removing && (
        <ConfirmDialog title={t('landlord.remove')} confirmLabel={t('landlord.remove')} danger onConfirm={() => void remove(removing)} onCancel={() => setRemoving(null)}>
          <p>{t('meters.confirmRemove', { name: removing.name })}</p>
        </ConfirmDialog>
      )}
      <h2 className="text-xl font-semibold text-ink-2">{t('meters.title')}</h2>
      {error && <p className="text-sm text-danger">{error}</p>}
      {meters && meters.length === 0 && <p className="text-sm text-muted">{t('meters.none')}</p>}
      {meters?.map((m) => (
        <div key={m.id} className="flex flex-col gap-2 rounded-xl border border-line bg-card px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <span>
              {m.kind === 'electricity' ? '⚡' : '💧'} {m.name}
              <span className="ms-2 text-sm text-muted">· {unitName(m.unit_id)}</span>
            </span>
            <span className="flex gap-3">
              <button type="button" className="text-sm text-primary-dark" onClick={() => { setEditing(editing === m.id ? null : m.id); setDraft({ number: m.meter_number ?? '', owner: m.owner ?? '' }); }}>
                {t('meters.details')}
              </button>
              <button className="text-sm text-danger" onClick={() => setRemoving(m)}>
                {t('landlord.remove')}
              </button>
            </span>
          </div>
          {(m.meter_number || m.owner) && editing !== m.id && (
            <p className="text-sm text-muted">
              {m.meter_number && <span>{t('meters.numberShort')} <bdi>{m.meter_number}</bdi></span>}
              {m.meter_number && m.owner && ' · '}
              {m.owner && <span>{t(`meters.owner.${m.owner}`)}</span>}
            </p>
          )}
          {editing === m.id && (
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label={t('meters.number')} dir="ltr" value={draft.number} maxLength={40} onChange={(e) => setDraft({ ...draft, number: e.target.value })} placeholder={t('meters.number')} className={`${input} min-w-0 flex-1`} />
              <select aria-label={t('meters.ownerLabel')} value={draft.owner} onChange={(e) => setDraft({ ...draft, owner: e.target.value })} className={input}>
                <option value="">{t('meters.ownerLabel')}</option>
                {OWNERS.map((o) => <option key={o} value={o}>{t(`meters.owner.${o}`)}</option>)}
              </select>
              <button type="button" className={primary} onClick={() => void saveDetails(m)}>{t('common.save')}</button>
            </div>
          )}
        </div>
      ))}
      <form onSubmit={add} className={`${card} flex-row flex-wrap items-center`}>
        <select aria-label={t('meters.whereLabel')} value={where} onChange={(e) => setWhere(e.target.value)} className={input}>
          <option value="">{t('meters.building')}</option>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </select>
        <select aria-label={t('meters.kindLabel')} value={kind} onChange={(e) => setKind(e.target.value as Meter['kind'])} className={input}>
          <option value="electricity">{t('meters.electricity')}</option>
          <option value="water">{t('meters.water')}</option>
        </select>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('meters.namePlaceholder')} className={`${input} min-w-0 flex-1`} />
        <input aria-label={t('meters.number')} dir="ltr" value={number} maxLength={40} onChange={(e) => setNumber(e.target.value)} placeholder={t('meters.number')} className={`${input} min-w-0 flex-1`} />
        <select aria-label={t('meters.ownerLabel')} value={owner} onChange={(e) => setOwner(e.target.value)} className={input}>
          <option value="">{t('meters.ownerLabel')}</option>
          {OWNERS.map((o) => <option key={o} value={o}>{t(`meters.owner.${o}`)}</option>)}
        </select>
        <button className={primary}>{t('meters.add')}</button>
      </form>
    </div>
  );
}
