import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

// Small footer row: the terms and the privacy policy, reachable from every main screen and from the login page.
export default function LegalLinks({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <p className={`flex justify-center gap-3 py-2 text-xs text-muted print:hidden ${className}`}>
      <Link to="/terms" className="underline">{t('auth.termsLink')}</Link>
      <span aria-hidden="true">·</span>
      <Link to="/privacy" className="underline">{t('auth.privacyLink')}</Link>
    </p>
  );
}
