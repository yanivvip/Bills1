import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// The same empty screen everywhere a property is needed first: what to do, and a button to do it.
export default function EmptyProperty() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-3 rounded-[18px] border border-dashed border-line-strong bg-card p-6 text-center">
      <p className="text-muted">{t('landlord.emptyProperty')}</p>
      <Link to="/property/new" className="flex h-12 items-center rounded-xl bg-primary px-6 font-medium text-white">
        {t('landlord.addProperty')}
      </Link>
    </div>
  );
}
