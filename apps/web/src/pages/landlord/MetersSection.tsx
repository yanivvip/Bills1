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
  contract_path?: string | null;
  contract_name?: string | null;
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
    let res: { data: unknown; error: unknown } = await supabase.from('meters').select('id,kind,name,unit_id,meter_number,owner,contract_path,contract_name').eq('property_id', propertyId).order('created_at');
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

  // the supply contract: a PDF or a picture, kept privately next to the meter
  const [uploading, setUploading] = useState(false);
  const uploadContract = async (m: Meter, file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setError(t('meters.fileTooBig'));
    setUploading(true);
    setError('');
    const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-80) || 'contract';
    const path = `${orgId}/${m.id}/${Date.now()}-${safe}`;
    const up = await supabase.storage.from('meter-docs').upload(path, file, { contentType: file.type });
    if (up.error) {
      setUploading(false);
      return setError(t('meters.fileFailed'));
    }
    const { error: err } = await supabase.from('meters').update({ contract_path: path, contract_name: file.name.slice(0, 200) }).eq('id', m.id);
    if (!err && m.contract_path) await supabase.storage.from('meter-docs').remove([m.contract_path]);
    setUploading(false);
    if (err) return setError(t('meters.fileFailed'));
    flashSaved();
    await load();
  };
  const openContract = async (m: Meter) => {
    if (!m.contract_path) return;
    const { data } = await supabase.storage.from('meter-docs').createSignedUrl(m.contract_path, 300);
    if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
    else setError(t('meters.fileFailed'));
  };
  const removeContract = async (m: Meter) => {
    if (!m.contract_path) return;
    await supabase.storage.from('meter-docs').remove([m.contract_path]);
    await supabase.from('meters').update({ contract_path: null, contract_name: null }).eq('id', m.id);
    await load();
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
        <div key={m.id} data-testid="meter-row" className="flex flex-col gap-2 rounded-xl border border-line bg-card px-3 py-2">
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
          {m.contract_path && (
            <p className="flex items-center gap-3 text-sm">
              <button type="button" className="text-primary-dark underline" onClick={() => void openContract(m)}>📎 {m.contract_name || t('meters.contractFile')}</button>
              <button type="button" className="text-danger" onClick={() => void removeContract(m)}>{t('landlord.remove')}</button>
            </p>
          )}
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
              <label className="flex w-full flex-col gap-1 text-sm text-ink-2">
                {m.contract_path ? t('meters.replaceContract') : t('meters.addContract')}
                <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => { void uploadContract(m, e.target.files?.[0]); e.target.value = ''; }} className="text-sm" />
                <span className="text-xs text-muted">{t('meters.contractHint')}</span>
              </label>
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
