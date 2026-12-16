import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { monthStart } from '../../lib/period';
import { useProperty } from '../landlord/PropertyContext';
import { loadOrgSettings } from '../landlord/useOrgSettings';
import { purgeOldMeterPhotos } from '../../lib/photo';
import MonthNav from './MonthNav';
import ReadingInput from './ReadingInput';
import FixedChargesCard from './FixedChargesCard';
import { CameraIcon } from '../../components/NavIcons';
import EmptyProperty from '../../components/EmptyProperty';
import { useMonthlyReadings, type MeterRow } from './useMonthlyReadings';

interface Group {
  key: string;
  title: string;
  meters: MeterRow[];
}

// Landlord: every meter for the month, grouped by property -> (main meters, then each unit).
export default function ReadingsPage() {
  const { t } = useTranslation();
  const [period, setPeriod] = useState(monthStart());
  const [group, setGroup] = useState('');
  const { meters: all, error, save, current, previous, reload } = useMonthlyReadings(period);
  const { propertyId } = useProperty();
  const meters = all && (propertyId ? all.filter((m) => m.property_id === propertyId) : all);

  // pictures older than the chosen retention are removed (once a day)
  const orgId = all?.[0]?.org_id;
  const meterIds = (all ?? []).map((m) => m.id).join(',');
  useEffect(() => {
    if (!orgId || !meterIds) return;
    void loadOrgSettings().then((s) => purgeOldMeterPhotos(orgId, meterIds.split(','), s.photo_retention_months).then((n) => { if (n > 0) void reload(); }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, meterIds]);

  if (!meters) return <p className="p-4">{t('common.loading')}</p>;

  const groups: Group[] = [];
  for (const m of meters) {
    const key = `${m.property_id}:${m.unit_id ?? 'main'}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      const property = m.properties?.name ?? '';
      g = { key, title: m.unit_id ? `${property} · ${m.units?.name ?? ''}` : `${property} · ${t('meters.main')}`, meters: [] };
      groups.push(g);
    }
    g.meters.push(m);
  }
  groups.sort((a, b) => a.title.localeCompare(b.title));

  const done = meters.filter((m) => current(m.id)).length;

  const shown = groups.find((g) => g.key === group) ?? groups.find((g) => g.meters.some((m) => !current(m.id))) ?? groups[0];
  // the tab stays where the landlord is working: it only moves when asked to
  if (!group && shown && groups.length > 1) setGroup(shown.key);
  const idx = shown ? groups.findIndex((g) => g.key === shown.key) : -1;
  const allDone = meters.length > 0 && done === meters.length;

  return (
    <section className="flex flex-col gap-3.5 px-[18px] pb-4 pt-1">
      <h1 className="text-2xl font-semibold">{t('readings.title')}</h1>
      <MonthNav period={period} onChange={setPeriod} />
      {meters.length > 0 && (
        <p className={`text-sm ${done === meters.length ? 'text-ok' : 'text-warn'}`}>
          {t('readings.progress', { done, total: meters.length })}
        </p>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
      {propertyId && period >= monthStart() && <FixedChargesCard propertyId={propertyId} period={period} />}

      {meters.length === 0 && (all?.length ?? 0) === 0 && <EmptyProperty />}
      {meters.length === 0 && (all?.length ?? 0) > 0 && <p className="text-muted">{t('readings.noMeters')}</p>}

      {groups.length > 1 && (
        <div className="flex gap-1 rounded-xl bg-track p-1" role="tablist">
          {groups.map((g) => {
            const complete = g.meters.every((m) => current(m.id));
            const on = g.key === shown?.key;
            return (
              <button key={g.key} role="tab" aria-selected={on} onClick={() => setGroup(g.key)} className={`h-10 flex-1 rounded-[9px] px-1 text-sm ${on ? 'bg-white font-semibold text-primary-dark shadow-sm' : 'text-ink-2'}`}>
                {g.title.split(' · ').slice(1).join(' · ') || g.title}
                {complete ? ' ✓' : ''}
              </button>
            );
          })}
        </div>
      )}

      {shown && (
        <div key={shown.key} className="flex flex-col gap-3.5">
          {groups.length === 1 && <h2 className="text-sm font-semibold text-muted">{shown.title}</h2>}
          {shown.meters.map((m) => (
            <ReadingInput key={m.id} meter={m} period={period} current={current(m.id)} previous={previous(m.id)} onSave={(v, d, p) => save(m, v, d, p)} />
          ))}
        </div>
      )}
      <p className="flex items-center gap-3 rounded-2xl bg-primary-soft p-3.5 text-[15px] leading-snug text-primary-dark">
        <CameraIcon />
        {t('readings.photoHint')}
      </p>
      {allDone && <p className="rounded-2xl bg-ok-soft p-3.5 text-center text-[15px] font-medium text-ok">{t('readings.allDone')}</p>}
      {shown && groups.length > 1 && idx < groups.length - 1 && (
        <button type="button" onClick={() => setGroup(groups[idx + 1]!.key)} className="h-14 rounded-2xl bg-primary text-[17px] font-medium text-white">
          {t('readings.nextUnit')}
        </button>
      )}
    </section>
  );
}
