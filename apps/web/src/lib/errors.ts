import type { TFunction } from 'i18next';

// Server messages carry the name of a database rule; the user gets a sentence in Hebrew instead.
export function friendlyError(message: string | undefined | null, t: TFunction): string {
  const m = message ?? '';
  if (!m) return '';
  if (m.includes('landlord_cannot_be_renter')) return t('landlord.landlordCannotBeRenter');
  if (m.includes('organizations_name_check')) return t('errors.orgName');
  if (m.includes('contracts_check')) return t('errors.contractDates');
  if (m.includes('month has paid statements')) return t('bills.reopenHasPayments');
  if (m.includes('duplicate')) return t('errors.duplicate');
  if (/violates|constraint|check|row-level security|permission denied|JWT/i.test(m)) return t('errors.generic');
  return t('errors.generic');
}
