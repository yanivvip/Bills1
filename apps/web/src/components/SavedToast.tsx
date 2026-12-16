import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SAVED_EVENT } from '../lib/savedToast';

export default function SavedToast() {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    const on = () => {
      setShown(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShown(false), 1800);
    };
    window.addEventListener(SAVED_EVENT, on);
    return () => {
      window.removeEventListener(SAVED_EVENT, on);
      window.clearTimeout(timer);
    };
  }, []);
  if (!shown) return null;
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex justify-center print:hidden">
      <span className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white shadow-lg">✓ {t('common.saved')}</span>
    </div>
  );
}
