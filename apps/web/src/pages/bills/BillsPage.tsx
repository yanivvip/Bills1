import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { formatMoney, parseAgorot } from '../../lib/money';
import { formatDate, monthStart, today } from '../../lib/period';
import MonthNav from '../readings/MonthNav';
import ConfirmDialog from '../../components/ConfirmDialog';
import EmptyProperty from '../../components/EmptyProperty';
import { useProperty } from '../landlord/PropertyContext';
import { card, input, primary } from '../landlord/shared';
import StatementView from './StatementView';
import MonthStrip from './MonthStrip';
import { Charges, SewageEntries } from './ChargesSection';
import { reconcile, type BillLine } from '@bills/engine';
import { useBilling, type PaymentRow, type StatementRow, type SupplierAmounts } from './useBilling';
import DateCaption from '../../components/DateCaption';
import { friendlyError } from '../../lib/errors';

interface Prop {
  id: string;
  name: string;
}
const METHODS = ['bit', 'transfer', 'cash', 'other'] as const;

// Landlord: preview the month's bills, add one-off charges, approve, then track payments.
export default function BillsPage({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation();
  const { properties, propertyId } = useProperty();
  const [period, setPeriod] = useState(monthStart());
  const b = useBilling(propertyId, period);
  const [busy, setBusy] = useState(false);
  // who rents each billed contract, shown under the unit name
  const [renterNames, setRenterNames] = useState<Record<string, string>>({});
  const contractIds = b.statements.map((x) => x.contract_id).join(',');
  useEffect(() => {
    const ids = contractIds ? contractIds.split(',') : [];
    if (ids.length === 0) return setRenterNames({});
    void supabase
      .from('contract_renters')
      .select('contract_id,full_name,email')
      .in('contract_id', ids)
      .then(({ data }) => {
        const map: Record<string, string[]> = {};
        for (const r of (data ?? []) as { contract_id: string; full_name: string | null; email: string }[]) (map[r.contract_id] ??= []).push(r.full_name || r.email);
        setRenterNames(Object.fromEntries(Object.entries(map).map(([k, v]) => [k, v.join(', ')])));
      });
  }, [contractIds]);

  const [asking, setAsking] = useState<'approve' | 'reopen' | null>(null);
  if (!properties) return <p className="p-4">{t('common.loading')}</p>;

  const unitName = (id: string | null) => (id ? b.units.find((u) => u.id === id)?.name ?? '' : t('bills.mainMeters'));
  const money = (a: number) => formatMoney(a, i18n.language);

  const act = async (op: PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true);
    const { error } = await op;
    setBusy(false);
    b.setError(friendlyError(error?.message, t));
    if (!error) await b.reload();
    return !error;
  };

  const approve = async () => {
    setAsking(null);
    if (!b.result || !b.input || !propertyId) return;
    const statements = b.result.bills.map((x) => ({ unit_id: x.unitId, total: x.total, lines: x.lines, readings: x.readings }));
    const snapshot = {
      ...b.input.tariff,
      layout: b.input.layout,
      units: b.input.units.filter((u) => u.billed).map((u) => ({ id: u.id, communityFee: u.communityFee, waterQuota: u.waterQuota, residual: u.residual })),
    };
    await act(supabase.rpc('approve_month', { p_property: propertyId, p_period: period, p_statements: statements, p_tariff: snapshot }));
  };

  const reopen = async () => {
    setAsking(null);
    if (!b.billing) return;
    await act(supabase.rpc('reopen_month', { p_billing: b.billing.id }));
  };

  return (
    <section className="flex flex-col gap-3.5 px-[18px] pb-4 pt-1">
      <h1 className="text-2xl font-semibold">{t('bills.title')}</h1>
      {asking && (
        <ConfirmDialog
          title={t(asking === 'approve' ? 'bills.approve' : 'bills.reopen')}
          confirmLabel={t(asking === 'approve' ? 'bills.approve' : 'bills.reopen')}
          onConfirm={() => void (asking === 'approve' ? approve() : reopen())}
          onCancel={() => setAsking(null)}
        >
          <p>{t(asking === 'approve' ? 'bills.confirmApprove' : 'bills.confirmReopen')}</p>
        </ConfirmDialog>
      )}
      <MonthNav period={period} onChange={setPeriod} />
      {propertyId && <MonthStrip propertyId={propertyId} period={period} onChange={setPeriod} version={b.statements} />}
      {b.error && <p className="text-sm text-danger">{b.error}</p>}

      {properties.length === 0 && <EmptyProperty />}
      {propertyId && !b.loaded && <p>{t('common.loading')}</p>}

      {b.loaded && !b.tariff && (
        <p className="text-warn">
          {t('bills.noTariff')} <Link to={`/properties/${propertyId}`} className="underline">{t('bills.toProperty')}</Link>
        </p>
      )}

      {/* ── approved month ── */}
      {b.loaded && b.billing && (
        <>
          <div className="flex items-baseline justify-between px-1">
            <span className="text-muted">{t('bills.totalToCollect')}</span>
            <span className="text-[26px] font-semibold" dir="ltr">
              {money(b.statements.reduce((sum, s) => sum + s.total_agorot, 0))}
            </span>
          </div>
          <p className="text-sm text-ok">✓ {t('bills.approved')}</p>
          {b.statements.map((s) => (
            <StatementCard key={s.id} s={s} unit={unitName(s.unit_id)} renters={renterNames[s.contract_id] ?? ''} payments={b.payments.filter((p) => p.statement_id === s.id)} busy={busy} act={act} />
          ))}
          <OwnHouseCard own={b.own} />
          <SupplierCard orgId={orgId} propertyId={propertyId!} period={period} supplier={b.supplier} lines={b.statements.map((s) => s.lines)} act={act} busy={busy} />
          <Link to="/reports" className="flex h-12 items-center justify-center gap-2 rounded-xl border border-line-strong bg-white text-[15px] font-medium text-primary-dark">
            {t('bills.downloadYearly')}
          </Link>
          <button className="self-start text-sm text-muted underline" onClick={() => (b.payments.length > 0 ? b.setError(t('bills.reopenHasPayments')) : setAsking('reopen'))}>
            {t('bills.reopen')}
          </button>
        </>
      )}

      {/* ── preview of a month not yet approved ── */}
      {b.loaded && b.tariff && !b.billing && b.result && (
        <>
          {b.result.problems.length > 0 && (
            <div className="rounded-xl bg-warn-soft p-3 text-sm">
              <strong>{t('bills.missingTitle')}</strong>
              <ul className="mt-1 list-disc ps-5">
                {b.result.problems.map((p, i) => (
                  <li key={i}>
                    {unitName(p.unitId)} · {t(`meters.${p.kind}`)} · {t(`bills.problem.${p.reason}`)}
                  </li>
                ))}
              </ul>
              <Link to="/readings" className="mt-2 inline-block underline">{t('nav.readings')}</Link>
            </div>
          )}
          {b.result.bills.map((x) => (
            <div key={x.unitId} className={card}>
              <strong className="text-lg">{unitName(x.unitId)}</strong>
              <StatementView lines={x.lines} total={x.total} />
            </div>
          ))}
          {b.result.bills.length === 0 && b.result.problems.length === 0 && <p className="text-muted">{t('bills.nothingToBill')}</p>}

          <OwnHouseCard own={b.own} />
          <SewageEntries orgId={orgId} propertyId={propertyId!} period={period} b={b} act={act} busy={busy} />
          <Charges orgId={orgId} propertyId={propertyId!} period={period} b={b} unitName={unitName} act={act} busy={busy} money={money} />

          <button
            disabled={busy || b.result.problems.length > 0 || b.result.bills.length === 0}
            onClick={() => setAsking('approve')}
            className={`${primary} disabled:opacity-50`}
          >
            {t('bills.approve')}
          </button>
          {b.result.problems.length > 0 && <p className="text-xs text-muted">{t('bills.approveBlocked')}</p>}
        </>
      )}
    </section>
  );
}

// The landlord's own house is not billed; its cost is shown for information, as in the design.
function OwnHouseCard({ own }: { own: { total: number; lines: BillLine[] } | null }) {
  const { t } = useTranslation();
  if (!own || own.total <= 0) return null;
  return (
    <div className="flex flex-col gap-2 rounded-[18px] border border-line bg-[#fbfaf7] p-4">
      <div>
        <h2 className="text-[17px] font-semibold">{t('bills.ownHouse')}</h2>
        <div className="mt-0.5 text-[13px] text-muted">{t('bills.ownHouseHint')}</div>
      </div>
      <StatementView lines={own.lines} total={own.total} />
    </div>
  );
}

function StatementCard({ s, unit, renters, payments, busy, act }: { s: StatementRow; unit: string; renters: string; payments: PaymentRow[]; busy: boolean; act: (op: PromiseLike<{ error: { message: string } | null }>) => Promise<boolean> }) {
  const { t, i18n } = useTranslation();
  const remaining = s.total_agorot - s.paid_agorot;
  const [date, setDate] = useState(today());
  const [method, setMethod] = useState<(typeof METHODS)[number]>('bit');
  const [amount, setAmount] = useState('');
  const [paying, setPaying] = useState(false);
  const typed = amount.trim() === '' ? remaining : parseAgorot(amount);
  const valid = typed !== null && typed > 0 && typed <= remaining && !!date;
  const money = (a: number) => formatMoney(a, i18n.language);
  const full = remaining <= 0;
  // a paid bill is folded to its total; the details open on request
  const [open, setOpen] = useState(!full);
  const [removing, setRemoving] = useState<PaymentRow | null>(null);
  const shown = open || !full;
  return (
    <div className={card}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <strong className="text-[17px] font-semibold">{unit}</strong>
          {renters && <div className="mt-0.5 text-[13px] text-muted">{renters}</div>}
        </div>
        {full ? (
          <span className="inline-flex h-[26px] items-center rounded-full bg-primary-soft px-2.5 text-[13px] font-medium text-primary-dark">
            ✓ {t('bills.paid')}
            {s.paid_on ? ` ${s.paid_on.slice(8, 10)}.${s.paid_on.slice(5, 7)}` : ''}
          </span>
        ) : s.paid_agorot > 0 ? (
          <span className="inline-flex h-[26px] items-center rounded-full bg-info-soft px-2.5 text-[13px] font-medium text-info">{t('bills.partlyPaid')}</span>
        ) : (
          <span className="inline-flex h-[26px] items-center rounded-full bg-warn-soft px-2.5 text-[13px] font-medium text-warn">{t('bills.unpaid')}</span>
        )}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[30px] font-semibold" dir="ltr">
          {money(s.total_agorot)}
        </span>
        {full && (
          <button type="button" aria-expanded={shown} onClick={() => setOpen(!open)} className="flex h-10 items-center gap-1 px-3 text-[15px] font-medium text-primary-dark">
            {t('bills.details')}
          </button>
        )}
      </div>
      {removing && (
        <ConfirmDialog
          danger
          title={t('bills.removePaymentTitle')}
          confirmLabel={t('bills.removePayment')}
          busy={busy}
          onConfirm={() => {
            const id = removing.id;
            setRemoving(null);
            void act(supabase.rpc('delete_payment', { p_payment: id }));
          }}
          onCancel={() => setRemoving(null)}
        >
          <p>{t('bills.removePaymentBody', { amount: money(removing.amount_agorot), date: formatDate(removing.paid_on) })}</p>
        </ConfirmDialog>
      )}
      {shown && <StatementView lines={s.lines} total={s.total_agorot} />}
      {shown && full && s.paid_on && (
        <p className="text-sm text-ink-2">
          {t('bills.paidOn', { date: formatDate(s.paid_on) })} · {t(`bills.method.${s.paid_method}`)}
        </p>
      )}
      {shown && payments.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-ink-2">
          {payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2">
              <span>
                <span dir="ltr">{money(p.amount_agorot)}</span> · {formatDate(p.paid_on)} · {t(`bills.method.${p.method}`)}
              </span>
              <button disabled={busy} className="text-muted underline" onClick={() => setRemoving(p)}>
                {t('bills.removePayment')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && s.renter_paid_notice_at && (
        <p className="rounded-lg bg-info-soft px-3 py-2 text-sm text-info">{t('bills.renterSaysPaid', { date: s.renter_paid_notice_at.slice(0, 10) })}</p>
      )}
      {!full && s.paid_agorot > 0 && <p className="text-sm text-warn">{t('bills.remaining', { amount: money(remaining) })}</p>}
      <div className="flex gap-2.5">
        <Link to={`/bill/${s.id}/send`} className="flex h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary text-[15px] font-medium text-white">
          {t('bills.sendToRenter')}
        </Link>
        {!full && (
          <button type="button" aria-expanded={paying} onClick={() => setPaying(!paying)} className="flex h-12 flex-1 items-center justify-center rounded-xl border border-line-strong bg-white text-[15px] font-medium text-primary-dark">
            {t('bills.markPaidAction')}
          </button>
        )}
      </div>
      {!full && paying && (
        <div className="flex flex-wrap items-center gap-2">
          <input type="text" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={`${t('bills.paymentAmount')} (${money(remaining)})`} className={`${input} w-40`} aria-label={t('bills.paymentAmount')} />
          <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={input} aria-label={t('bills.paymentDate')} /><DateCaption value={date} />
          <select value={method} onChange={(e) => setMethod(e.target.value as (typeof METHODS)[number])} className={input} aria-label={t('bills.paymentMethod')}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {t(`bills.method.${m}`)}
              </option>
            ))}
          </select>
          {typed !== null && typed > remaining && <p role="alert" className="basis-full text-sm text-danger">{t('bills.amountTooHigh', { amount: money(remaining) })}</p>}
          {typed === null && <p role="alert" className="basis-full text-sm text-danger">{t('errors.positive')}</p>}
          <button
            disabled={busy || !valid}
            className={`${primary} disabled:opacity-50`}
            onClick={() => {
              const paying = typed;
              setAmount(''); // clear at once so a second click cannot pay the same amount again
              void act(supabase.rpc('add_payment', { p_statement: s.id, p_amount: paying, p_paid_on: date, p_method: method }));
            }}
          >
            {t('bills.markPaid')}
          </button>
        </div>
      )}
    </div>
  );
}

function SupplierCard({ orgId, propertyId, period, supplier, lines, act, busy }: { orgId: string; propertyId: string; period: string; supplier: SupplierAmounts; lines: StatementRow['lines'][]; act: (op: PromiseLike<{ error: { message: string } | null }>) => Promise<boolean>; busy: boolean }) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState({ electricity: '', water: '' });
  useEffect(() => {
    setText({ electricity: supplier.electricity != null ? String(supplier.electricity / 100) : '', water: supplier.water != null ? String(supplier.water / 100) : '' });
  }, [supplier.electricity, supplier.water, period]);
  const r = reconcile(lines, supplier);
  const money = (a: number) => formatMoney(a, i18n.language);
  const save = async (kind: 'electricity' | 'water') => {
    const a = parseAgorot(text[kind]);
    if (a === null || a < 0) return;
    await act(supabase.from('supplier_bills').upsert({ org_id: orgId, property_id: propertyId, period, kind, amount_agorot: a, updated_at: new Date().toISOString() }, { onConflict: 'property_id,period,kind' }));
  };
  return (
    <div className={card}>
      <h2 className="text-[17px] font-semibold">{t('bills.supplierTitle')}</h2>
      <p className="text-xs text-muted">{t('bills.supplierHint')}</p>
      {(['electricity', 'water'] as const).map((k) => (
        <div key={k} className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-sm">{t(`meters.${k}`)}</span>
            <input type="text" inputMode="decimal" dir="ltr" value={text[k]} onChange={(e) => setText({ ...text, [k]: e.target.value })} placeholder={t('bills.supplierAmount')} className={`${input} w-32`} aria-label={`${t('bills.supplierAmount')} ${t(`meters.${k}`)}`} />
            <button disabled={busy || parseAgorot(text[k]) === null} className="rounded-lg bg-field px-3 py-2 text-sm font-semibold disabled:opacity-50" onClick={() => void save(k)}>
              {t('common.save')}
            </button>
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-sm text-ink-2">
            <span>{t('bills.collectedFromRenters', { amount: money(r[k].collected) })}</span>
            {r[k].difference !== null && (
              <span className={r[k].difference > 0 ? 'text-warn' : 'text-ok'}>
                {r[k].difference > 0 ? t('bills.landlordCovered', { amount: money(r[k].difference) }) : r[k].difference < 0 ? t('bills.collectedExtra', { amount: money(-r[k].difference) }) : t('bills.balanced')}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
