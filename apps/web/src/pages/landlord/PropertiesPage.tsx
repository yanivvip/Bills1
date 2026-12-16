import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { BoltIcon, ChevronIcon, DropIcon, LinesIcon, PlusIcon } from '../../components/NavIcons';
import { useWriter } from './shared';
import EmptyProperty from '../../components/EmptyProperty';
import { useProperty } from './PropertyContext';
import { useOrgSettings } from './useOrgSettings';
import Switch from '../../components/Switch';
import { formatMoney, rateToShekels } from '../../lib/money';
import { formatDate } from '../../lib/period';

interface Tariff {
  property_id: string;
  electricity_rate: number;
  electricity_fixed: number;
  water_rate_a: number;
  water_rate_b: number;
  water_fixed: number;
  sewage_rate: number;
  property_tax_every: number;
  updated_at: string | null;
}
interface UnitRow {
  id: string;
  name: string;
  property_tax_agorot: number | null;
  community_fee_agorot: number | null;
  is_residual: boolean;
  contracts: { id: string; status: string; end_date: string | null; contract_renters: { email: string; full_name: string | null; user_id: string | null; invited_at: string | null }[] }[];
}
interface PropertyRow {
  id: string;
  name: string;
  address: string | null;
  units: UnitRow[];
}

const chevron = (
  <span className="text-muted">
    <ChevronIcon />
  </span>
);
const rowCls = 'flex min-h-[58px] w-full items-center gap-3 border-t border-line-soft bg-card px-4 py-2.5 text-start first:border-t-0';
const group = 'overflow-hidden rounded-[18px] border border-line bg-card';
const Title = ({ children, end }: { children: ReactNode; end?: ReactNode }) => (
  <div className="mx-1 mb-2 mt-1.5 flex items-center justify-between text-sm font-medium text-muted">
    <span>{children}</span>
    {end && <span className="font-normal">{end}</span>}
  </div>
);
const Square = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[10px] ${tone}`}>{children}</span>;

// The "Property" tab, as one settings list for the property chosen in the header: units and renters, tariffs,
// extra charges and the general items.
export default function PropertiesPage({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation();
  const [orgName, setOrgName] = useState('');
  const [tariffs, setTariffs] = useState<Record<string, Tariff>>({});
  const [rows, setRows] = useState<PropertyRow[] | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const { propertyId, reload: reloadProperties } = useProperty();
  const { settings, save: saveSettings } = useOrgSettings(orgId);
  const [badField, setBadField] = useState<string | null>(null);
  const [savedField, setSavedField] = useState<string | null>(null);

  const load = async () => {
    const [{ data: org }, { data: props }, { data: tar }] = await Promise.all([
      supabase.from('organizations').select('name').eq('id', orgId).single(),
      supabase.from('properties').select('id,name,address,units(id,name,is_residual,property_tax_agorot,community_fee_agorot,contracts(id,status,end_date,contract_renters(email,full_name,user_id,invited_at)))').eq('org_id', orgId).order('created_at'),
      supabase.from('tariffs').select('property_id,electricity_rate,electricity_fixed,water_rate_a,water_rate_b,water_fixed,sewage_rate,property_tax_every,updated_at'),
    ]);
    setTariffs(Object.fromEntries(((tar ?? []) as Tariff[]).map((x) => [x.property_id, x])));
    setOrgName(org?.name ?? '');
    setRows((props as unknown as PropertyRow[]) ?? []);
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const { error, run } = useWriter(async () => {
    await load();
    await reloadProperties();
  });

  if (!rows) return <p className="p-4">{t('common.loading')}</p>;
  const p = rows.find((x) => x.id === propertyId) ?? rows[0];
  const tariff = p ? tariffs[p.id] : undefined;
  const sum = (pick: (u: UnitRow) => number | null) => (p ? p.units.reduce((s, u) => s + Number(pick(u) ?? 0), 0) : 0);
  const taxTotal = sum((u) => u.property_tax_agorot);
  const feeTotal = sum((u) => u.community_fee_agorot);

  return (
    <section className="flex flex-col gap-3.5 px-[18px] pb-4 pt-1">
      {error && <p className="text-sm text-danger">{error}</p>}
      {!p && <EmptyProperty />}
      {!p && (
        <div>
          <h1 className="text-2xl font-semibold">{orgName}</h1>
        </div>
      )}

      {p && (
        <>
          <div>
            <h1 className="text-2xl font-semibold">{p.name}</h1>
            <div className="mt-0.5 text-sm text-muted">{[p.address, t('landlord.unitsCount', { count: p.units.length })].filter(Boolean).join(' · ')}</div>
          </div>

          <div>
            <Title>{t('landlord.unitsAndRenters')}</Title>
            <div className={group}>
              {p.units.map((u) => {
                const active = u.contracts.find((c) => c.status === 'active');
                const renters = active?.contract_renters ?? [];
                const connected = renters.some((r) => r.user_id);
                return (
                  <Link key={u.id} to={`/units/${u.id}`} className={rowCls}>
                    <span className="flex-1">
                      <span className="block">{u.name}</span>
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {renters.length > 0 ? renters.map((r) => r.full_name || r.email).join(', ') : u.is_residual ? t('landlord.ownerHome') : t('landlord.vacant')}
                        {active?.end_date ? ` · ${t('renterHome.contractUntil', { date: formatDate(active.end_date) })}` : ''}
                      </span>
                    </span>
                    {renters.length > 0 &&
                      (connected ? (
                        <span className="inline-flex h-[26px] items-center rounded-full bg-primary-soft px-2.5 text-[13px] font-medium text-primary-dark">{t('landlord.connected')}</span>
                      ) : (
                        <span className="inline-flex h-[26px] items-center rounded-full bg-warn-soft px-2.5 text-[13px] font-medium text-warn">{renters.some((r) => r.invited_at) ? t('landlord.inviteSent') : t('landlord.notInvited')}</span>
                      ))}
                    {chevron}
                  </Link>
                );
              })}
              <Link to={`/properties/${p.id}`} className={rowCls}>
                <span className="text-primary-dark">
                  <PlusIcon />
                </span>
                <span className="flex-1 text-primary-dark">{t('landlord.addUnit')}</span>
              </Link>
            </div>
          </div>

          {tariff && (
            <div>
              <Title end={tariff.updated_at ? `${t('landlord.updatedOn')} ${new Date(tariff.updated_at).toLocaleDateString(i18n.language)}` : undefined}>{t('landlord.tariffs')}</Title>
              <div className={group}>
                {(
                  [
                    ['electricity', <BoltIcon />, 'bg-[#fdf3e1] text-[#9a5b00]', Number(tariff.electricity_fixed), `₪${rateToShekels(Number(tariff.electricity_rate))} ${t('landlord.perKwh')}`],
                    ['water', <DropIcon />, 'bg-[#e6f0fa] text-[#2b6cb0]', Number(tariff.water_fixed), `₪${rateToShekels(Number(tariff.water_rate_a))} · ₪${rateToShekels(Number(tariff.water_rate_b))}`],
                    ['sewage', <LinesIcon />, 'bg-[#e6f0fa] text-[#2b6cb0]', 0, `₪${rateToShekels(Number(tariff.sewage_rate))} ${t('landlord.perM3')}`],
                  ] as const
                ).map(([kind, icon, tone, fixed, value]) => (
                  <Link key={kind} to={`/properties/${p.id}`} className={rowCls}>
                    <Square tone={tone}>{icon}</Square>
                    <span className="flex-1">
                      {t(kind === 'sewage' ? 'tariff.sewageShort' : `meters.${kind}`)}
                      <span className="mt-0.5 block text-[13px] text-muted">
                        {fixed > 0 ? t('landlord.fixedPerMonth', { amount: formatMoney(fixed) }) : kind === 'sewage' ? t('landlord.byWater') : ''}
                      </span>
                    </span>
                    <span className="text-[15px] text-ink-2">{value}</span>
                    {chevron}
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div>
            <Title>{t('landlord.extraCharges')}</Title>
            <div className={group}>
              {taxTotal > 0 && (
                <Link to={`/properties/${p.id}`} className={rowCls}>
                  <span className="flex-1">
                    {t('landlord.propertyTax')}
                    <span className="mt-0.5 block text-[13px] text-muted">{tariff?.property_tax_every === 2 ? t('landlord.bimonthly') : t('landlord.monthly')} · {t('landlord.allUnits')}</span>
                  </span>
                  <span className="text-[15px] text-ink-2">{formatMoney(taxTotal)}</span>
                  {chevron}
                </Link>
              )}
              {feeTotal > 0 && (
                <Link to={`/properties/${p.id}`} className={rowCls}>
                  <span className="flex-1">
                    {t('landlord.communityFee')}
                    <span className="mt-0.5 block text-[13px] text-muted">{t('landlord.monthly')} · {t('landlord.allUnits')}</span>
                  </span>
                  <span className="text-[15px] text-ink-2">{formatMoney(feeTotal)}</span>
                  {chevron}
                </Link>
              )}
              <Link to="/bills" className={rowCls}>
                <span className="text-primary-dark">
                  <PlusIcon />
                </span>
                <span className="flex-1 text-primary-dark">
                  {t('landlord.addCharge')}
                  <span className="mt-0.5 block text-[13px] font-normal text-muted">{t('landlord.addChargeHint')}</span>
                </span>
              </Link>
            </div>
          </div>
        </>
      )}

      {settings && (
        <div>
          <Title>{t('landlord.alertsTitle')}</Title>
          <div className={group}>
            {(
              [
                ['remind_monthly', t('settings.remindTitle'), t('settings.remindSub', { day: settings.remind_day }), 'remind_day', settings.remind_day, 1, 28, t('settings.dayUnit')],
                ['usage_alert', t('settings.usageTitle'), t('settings.usageSub', { pct: settings.usage_threshold_pct }), 'usage_threshold_pct', settings.usage_threshold_pct, 5, 500, '%'],
                ['contract_alert', t('settings.contractTitle'), t('settings.contractSub', { days: settings.contract_alert_days }), 'contract_alert_days', settings.contract_alert_days, 1, 365, t('settings.daysUnit')],
              ] as const
            ).map(([flag, title, sub, field, value, min, max, unit]) => (
              <div key={flag} className="border-t border-line-soft px-4 py-2.5 first:border-t-0">
                <div className="flex min-h-[46px] items-center gap-3">
                  <span className="flex-1">
                    {title}
                    <span className="mt-0.5 block text-[13px] text-muted">{sub}</span>
                  </span>
                  <Switch checked={settings[flag]} onChange={(v) => void saveSettings({ [flag]: v })} label={title} />
                </div>
                {settings[flag] && (
                  <label className="mt-1 flex items-center gap-2 text-[13px] text-muted">
                    {t('settings.change')}
                    <input type="number" min={min} max={max} value={value} dir="ltr" aria-label={`${title} – ${unit}`} onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= min && n <= max) { setBadField(null); void saveSettings({ [field]: n }).then(() => { setSavedField(String(field)); window.setTimeout(() => setSavedField(null), 2000); }); } else setBadField(String(field)); }} className="h-10 w-20 rounded-xl border border-line-strong bg-white px-3 text-base text-ink" />
                    {unit}
                    {badField === field && <span role="alert" className="text-danger">{t('settings.range', { min, max })}</span>}
                    {savedField === field && <span className="text-ok">✓ {t('common.saved')}</span>}
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <Title>{t('landlord.general')}</Title>
        <div className={group}>
          {p && (
            <Link to={`/properties/${p.id}`} className={rowCls}>
              <span className="flex-1">{t('landlord.tariffsAndMeters')}</span>
              {chevron}
            </Link>
          )}
          {settings && (
            <label className={`${rowCls} flex-col items-stretch`}>
              <span>
                {t('settings.paymentTitle')}
                <span className="mt-0.5 block text-[13px] text-muted">{t('settings.paymentSub')}</span>
              </span>
              <textarea rows={2} maxLength={500} defaultValue={settings.payment_details} onBlur={(e) => { if (e.target.value !== settings.payment_details) void saveSettings({ payment_details: e.target.value.trim() }); }} placeholder={t('settings.paymentPlaceholder')} className="rounded-xl border border-line-strong bg-white px-3 py-2 text-base" />
            </label>
          )}
          {settings && (
            <label className={rowCls}>
              <span className="flex-1">
                {t('settings.retentionTitle')}
                <span className="mt-0.5 block text-[13px] text-muted">{t('settings.retentionSub')}</span>
              </span>
              <select aria-label={t('settings.retentionTitle')} value={settings.photo_retention_months} onChange={(e) => void saveSettings({ photo_retention_months: Number(e.target.value) })} className="h-10 rounded-xl border border-line-strong bg-white px-2 text-[15px]">
                {[3, 6, 12, 24, 0].map((m) => (
                  <option key={m} value={m}>
                    {m === 0 ? t('settings.forever') : t('settings.months', { count: m })}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Link to="/reports" className={rowCls}>
            <span className="flex-1">
              {t('nav.reports')}
              <span className="mt-0.5 block text-[13px] text-muted">{t('landlordHome.reportsHint')}</span>
            </span>
            {chevron}
          </Link>
          <Link to="/property/new" className={rowCls}>
            <span className="text-primary-dark">
              <PlusIcon />
            </span>
            <span className="flex-1 text-primary-dark">{t('onboarding.start')}</span>
          </Link>
          <button type="button" onClick={() => void supabase.auth.signOut()} className={rowCls}>
            <span className="flex-1 text-start">{t('auth.signOut')}</span>
          </button>
        </div>
      </div>

    </section>
  );
}
