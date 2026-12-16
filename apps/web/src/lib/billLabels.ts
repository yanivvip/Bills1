import type { TFunction } from 'i18next';
import type { BillLine } from '@bills/engine';
import { rateToShekels } from './money';

/** Human text of one bill line, e.g. "חשמל · 250 קוט״ש × ₪0.64". */
export function lineLabel(t: TFunction, l: BillLine): string {
  switch (l.type) {
    case 'electricity':
      return `${t('bills.line.electricity')} · ${l.qty} ${t('bills.kwh')} × ₪${rateToShekels(l.rate ?? 0)}`;
    case 'waterA':
      return `${t('bills.line.waterA')} · ${l.qty} ${t('bills.m3')} × ₪${rateToShekels(l.rate ?? 0)}`;
    case 'waterB':
      return `${t('bills.line.waterB')} · ${l.qty} ${t('bills.m3')} × ₪${rateToShekels(l.rate ?? 0)}`;
    case 'sewage':
      return l.qty ? `${t('bills.line.sewage')} · ${l.qty} ${t('bills.m3')} × ₪${rateToShekels(l.rate ?? 0)}` : t('bills.line.sewage');
    case 'charge':
      return l.description ?? t('bills.line.charge');
    default:
      return t(`bills.line.${l.type}`);
  }
}

/** The bill line split as in the renter's design: a title and a small description under it. */
export function lineParts(t: TFunction, l: BillLine): { title: string; sub?: string } {
  switch (l.type) {
    case 'electricity':
      return { title: t('bills.line.electricity'), sub: `${l.qty} ${t('bills.kwh')} × ₪${rateToShekels(l.rate ?? 0)}` };
    case 'waterA':
    case 'waterB':
    case 'sewage':
      return { title: t(`bills.line.${l.type}`), sub: `${l.qty} ${t('bills.m3')} × ₪${rateToShekels(l.rate ?? 0)}` };
    case 'electricityFixed':
    case 'waterFixed':
      return { title: t(`bills.line.${l.type}`), sub: t('bills.yourShare') };
    case 'charge':
      return { title: l.description ?? t('bills.line.charge') };
    default:
      return { title: t(`bills.line.${l.type}`) };
  }
}

/** A sentence that explains where one line of the bill comes from, using the stored meter readings when there are any. */
export function explainLine(t: TFunction, l: BillLine, readings?: { electricity?: { prev: number; cur: number }; water?: { prev: number; cur: number } } | null): string {
  const rate = rateToShekels(l.rate ?? 0);
  switch (l.type) {
    case 'electricity': {
      const r = readings?.electricity;
      return t('bills.explain.electricity', { qty: l.qty, rate, from: r ? `${r.prev} → ${r.cur}` : '' });
    }
    case 'waterA':
      return t('bills.explain.waterA', { qty: l.qty, rate });
    case 'waterB':
      return t('bills.explain.waterB', { qty: l.qty, rate });
    case 'sewage':
      return t('bills.explain.sewage', { qty: l.qty, rate });
    case 'charge':
      return t('bills.explain.charge', { description: l.description ?? '' });
    default:
      return t(`bills.explain.${l.type}`);
  }
}

/** The bill as plain text for WhatsApp. */
export function billMessage(t: TFunction, opts: { property: string; unit: string; month: string; lines: readonly BillLine[]; total: string; money: (a: number) => string; paidOn: string | null; remaining?: string; paidSoFar?: string }): string {
  const rows = opts.lines.map((l) => `• ${lineLabel(t, l)}: ${opts.money(l.amount)}`);
  const head = t('bills.message.head', { property: opts.property, unit: opts.unit, month: opts.month });
  const foot = opts.remaining && opts.paidSoFar ? t('bills.message.partial', { total: opts.total, paid: opts.paidSoFar, remaining: opts.remaining }) : opts.paidOn ? t('bills.message.paid', { total: opts.total, date: opts.paidOn }) : t('bills.message.total', { total: opts.total });
  return [head, ...rows, foot].join('\n');
}

// wa.me wants the number with the country code and no signs: an Israeli 05x number becomes 9725x
export const whatsappNumber = (phone: string | null | undefined) => {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.startsWith('0') ? `972${digits.slice(1)}` : digits;
};
export const whatsappLink = (text: string, phone?: string | null) => `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
