import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// A confirmation in the app's own style (instead of the browser's confirm box): says what will happen, with a way back.
export default function ConfirmDialog({ title, children, confirmLabel, danger, busy, onConfirm, onCancel }: { title: string; children?: ReactNode; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-[22px] bg-card p-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children && <div className="flex flex-col gap-3 text-sm text-ink-2">{children}</div>}
        <div className="mt-1 flex gap-2">
          <button type="button" disabled={busy} onClick={onConfirm} className={`h-12 flex-1 rounded-xl font-semibold text-white disabled:opacity-60 ${danger ? 'bg-danger' : 'bg-primary'}`}>
            {confirmLabel}
          </button>
          <button type="button" onClick={onCancel} className="h-12 flex-1 rounded-xl border border-line-strong bg-white font-medium text-ink-2">
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </div>
  );
}
