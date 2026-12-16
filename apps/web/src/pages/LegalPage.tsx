import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TERMS_FOOTER, TERMS_SECTIONS } from '../legal/terms';
import { TERMS_FOOTER_EN, TERMS_SECTIONS_EN } from '../legal/termsEn';
import { PRIVACY_FOOTER_EN, PRIVACY_FOOTER_HE, PRIVACY_SECTIONS_EN, PRIVACY_SECTIONS_HE } from '../legal/privacy';

type Doc = 'terms' | 'privacy';
const TITLES = { terms: { he: 'תנאי שימוש והבהרה משפטית', en: 'Terms of use and legal disclaimer' }, privacy: { he: 'מדיניות פרטיות', en: 'Privacy policy' } };

// The terms and the privacy policy, readable without signing in, in Hebrew and in English.
export default function LegalPage({ doc }: { doc: Doc }) {
  const [lang, setLang] = useState<'he' | 'en'>('he');
  const navigate = useNavigate();
  const sections = doc === 'terms' ? (lang === 'he' ? TERMS_SECTIONS : TERMS_SECTIONS_EN) : lang === 'he' ? PRIVACY_SECTIONS_HE : PRIVACY_SECTIONS_EN;
  const footer = doc === 'terms' ? (lang === 'he' ? TERMS_FOOTER : TERMS_FOOTER_EN) : lang === 'he' ? PRIVACY_FOOTER_HE : PRIVACY_FOOTER_EN;
  const other = doc === 'terms' ? 'privacy' : 'terms';
  const back = lang === 'he' ? 'חזרה' : 'Back';
  const tab = (l: 'he' | 'en', label: string) => (
    <button type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`h-9 rounded-lg px-3 text-sm font-medium ${lang === l ? 'bg-primary text-white' : 'bg-field text-ink-2'}`}>
      {label}
    </button>
  );
  return (
    <div className="min-h-dvh bg-page">
      <main dir={lang === 'he' ? 'rtl' : 'ltr'} lang={lang} className="mx-auto flex max-w-2xl flex-col gap-4 px-5 py-8">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/login'))} className="h-10 rounded-xl px-2 text-sm text-muted">
            {lang === 'he' ? '→' : '←'} {back}
          </button>
          <div className="flex gap-2">
            {tab('he', 'עברית')}
            {tab('en', 'English')}
          </div>
        </div>
        <h1 className="text-[26px] font-semibold">{TITLES[doc][lang]}</h1>
        <p className="rounded-xl bg-warn-soft p-3 text-sm text-warn">{lang === 'he' ? 'טיוטה – הנוסח טרם נבדק על ידי עורך דין.' : 'Draft – this text has not yet been reviewed by a lawyer.'}</p>
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="font-semibold">{s.title}</h2>
            <p className="mt-1 text-[15px] leading-relaxed text-ink-2">{s.body}</p>
          </section>
        ))}
        <p className="text-xs text-muted">{footer}</p>
        <Link to={`/${other}`} className="font-medium text-primary">
          {TITLES[other][lang]}
        </Link>
      </main>
    </div>
  );
}
