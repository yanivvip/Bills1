import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { BoltIcon, CameraIcon, DropIcon } from '../../components/NavIcons';
import { readMeterFromPhoto } from '../../lib/meterAi';
import { compressImage, meterPhotoPath, meterPhotoUrl, uploadMeterPhoto } from '../../lib/photo';
import { defaultReadDate, monthLabel, today } from '../../lib/period';
import type { MeterRow, ReadingRow } from './useMonthlyReadings';
import DateCaption from '../../components/DateCaption';


// One meter for one month: enter/replace the cumulative reading, see last month and the consumption.
export default function ReadingInput({
  meter,
  current,
  previous,
  period,
  onSave,
}: {
  meter: MeterRow;
  current?: ReadingRow;
  previous?: ReadingRow;
  period: string;
  onSave: (value: number, readOn: string, photoPath?: string) => Promise<boolean>;
}) {
  const { t, i18n } = useTranslation();
  const unitOf = (kind: MeterRow['kind']) => (kind === 'electricity' ? t('bills.kwh') : t('bills.m3'));
  const [text, setText] = useState(current ? String(current.value) : '');
  const [date, setDate] = useState(current?.read_on ?? defaultReadDate(period));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  // a reading below the previous one is only saved when the landlord confirms it (a replaced or reset meter)
  const [confirmLower, setConfirmLower] = useState(false);
  // the picture of the meter, kept next to the reading as evidence
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState('');
  const [viewing, setViewing] = useState<string | null>(null);
  // what the AI read from the photo: a suggestion only, checked by the person
  const [ai, setAi] = useState<{ state: 'reading' | 'done' | 'none'; value?: number } | null>(null);

  // Follow the saved value when the month changes or data reloads.
  useEffect(() => {
    setText(current ? String(current.value) : '');
    setDate(current?.read_on ?? defaultReadDate(period));
    setState('idle');
    setConfirmLower(false);
    setPhoto(null);
    setPreview(null);
    setPhotoError('');
    setAi(null);
  }, [current?.id, current?.value, current?.read_on, period]);

  const entered = text.trim() === '' ? null : Number(text);
  const valid = entered !== null && Number.isFinite(entered) && entered >= 0;
  const lower = valid && previous !== undefined && entered < previous.value;
  const used = current && previous ? current.value - previous.value : null;
  const locked = current?.status === 'approved';
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today();
  const dirty = !current || (valid && (entered !== current.value || date !== current.read_on || photo !== null));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || !validDate || (lower && !confirmLower)) return;
    setState('saving');
    let path: string | undefined;
    if (photo) {
      path = meterPhotoPath(meter.org_id, meter.id, period);
      const err = await uploadMeterPhoto(path, photo);
      if (err) {
        setPhotoError(err);
        setState('failed');
        return;
      }
    }
    const ok = await onSave(entered, date, path);
    if (ok) {
      setPhoto(null);
      setPreview(null);
    }
    setState(ok ? 'saved' : 'failed');
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setPhotoError('');
    try {
      const small = await compressImage(file);
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
      setState('idle');
      if (!locked) {
        setAi({ state: 'reading' });
        const value = await readMeterFromPhoto(small, meter.kind);
        if (value === null) setAi({ state: 'none' });
        else {
          setAi({ state: 'done', value });
          // an empty field is filled in; one the person already typed is only compared (below)
          setText((cur) => (cur.trim() === '' ? String(value) : cur));
        }
      }
    } catch {
      setPhotoError(t('readings.photoFailed'));
    }
  };

  const view = async () => {
    if (!current?.photo_path) return;
    setViewing(await meterPhotoUrl(current.photo_path));
  };

  const isWater = meter.kind === 'water';
  return (
    <form onSubmit={submit} className="flex flex-col gap-3.5 rounded-[18px] border border-line bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2.5">
          <span className={`flex h-[34px] w-[34px] flex-none items-center justify-center rounded-[10px] ${isWater ? 'bg-info-soft text-info' : 'bg-warn-soft text-warn'}`}>{isWater ? <DropIcon /> : <BoltIcon />}</span>
          <strong className="text-[17px] font-semibold">{meter.name}</strong>
        </span>
        {current ? (
          <span className="inline-flex h-[26px] items-center rounded-full bg-primary-soft px-2.5 text-[13px] font-medium text-primary-dark">✓ {t('readings.submitted')}</span>
        ) : (
          <span className="inline-flex h-[26px] items-center rounded-full bg-warn-soft px-2.5 text-[13px] font-medium text-warn">{t('readings.missing')}</span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="mb-1.5 text-[13px] text-muted">{previous ? t('readings.last') : t('readings.noPrevious')}</div>
          <div dir="ltr" className="flex h-[52px] items-center rounded-xl bg-page px-3.5 text-xl text-ink-2">
            {previous ? previous.value : '—'}
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[13px] text-muted">{t('readings.value')} ({unitOf(meter.kind)})</span>
          <input
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            dir="ltr"
            value={text}
            disabled={locked}
            onChange={(e) => {
              setText(e.target.value);
              setConfirmLower(false);
              setState('idle');
            }}
            placeholder="—"
            aria-label={`${t('readings.value')} (${unitOf(meter.kind)})`}
            className="h-[52px] w-full rounded-xl border border-line-strong bg-white px-3.5 text-xl font-medium outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
          />
        </label>
      </div>
      {used !== null && (
        <div className="flex items-center justify-between rounded-[10px] bg-[#f1f8f6] px-3 py-2.5 text-[15px]">
          <span className="text-muted">{t('readings.used')}</span>
          <span dir="ltr" className="font-medium">
            {Math.round(used * 1000) / 1000} {unitOf(meter.kind)}
          </span>
        </div>
      )}
      {!locked && (
        <div className="flex items-center gap-3">
          <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-soft text-[15px] font-medium text-primary-dark">
            <CameraIcon />
            {t('readings.photo')}
            <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t('readings.photo')} onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          {preview && <img src={preview} alt={t('readings.photoTaken')} className="h-11 w-11 rounded-lg object-cover" />}
          {!preview && current?.photo_path && (
            <button type="button" onClick={() => void view()} className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[15px] font-medium text-primary-dark">
              {t('readings.viewPhoto')}
            </button>
          )}
        </div>
      )}
      {locked && current?.photo_path && (
        <button type="button" onClick={() => void view()} className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[15px] font-medium text-primary-dark">
          {t('readings.viewPhoto')}
        </button>
      )}
      {photoError && <p className="text-xs text-danger">{photoError}</p>}
      {ai?.state === 'reading' && <p className="text-sm text-muted" role="status">{t('readings.aiReading')}</p>}
      {ai?.state === 'none' && <p className="text-sm text-muted">{t('readings.aiNone')}</p>}
      {ai?.state === 'done' && ai.value !== undefined && (
        entered === ai.value ? (
          <p className="rounded-lg bg-primary-soft px-3 py-2 text-sm text-primary-dark" role="status">{t('readings.aiFilled', { value: ai.value })}</p>
        ) : (
          <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm text-warn" role="status">{t('readings.aiDiffers', { value: ai.value })}</p>
        )
      )}
      {viewing && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/80 p-4" role="dialog" aria-modal="true" aria-label={t('readings.viewPhoto')}>
          <img src={viewing} alt={meter.name} className="max-h-[80dvh] max-w-full rounded-xl" />
          <button type="button" onClick={() => setViewing(null)} className="h-12 rounded-xl bg-white px-8 font-medium">
            {t('common.close')}
          </button>
        </div>
      )}
      <div className="flex items-end gap-3">
        <label className="flex flex-1 flex-col gap-1 text-[13px] text-muted">
          {t('readings.date')}
          <input
            type="date"
            value={date}
            max={today()}
            disabled={locked}
            onChange={(e) => {
              setDate(e.target.value);
              setState('idle');
            }}
            className="h-11 rounded-xl border border-line-strong bg-white px-3 text-[15px] text-ink outline-none focus:ring-2 focus:ring-primary disabled:opacity-60"
          />
          <DateCaption value={date} />
        </label>
        <button disabled={!valid || !validDate || !dirty || state === 'saving' || locked || (lower && !confirmLower)} className="h-11 rounded-xl bg-primary px-6 font-semibold text-white disabled:opacity-50">
          {state === 'saving' ? '…' : t('common.save')}
        </button>
      </div>
      {lower && (
        <label className="flex items-start gap-2 rounded-xl bg-warn-soft p-3 text-sm text-warn">
          <input type="checkbox" checked={confirmLower} onChange={(e) => setConfirmLower(e.target.checked)} className="mt-1 h-4 w-4" />
          <span>{t('readings.lowerWarning')}</span>
        </label>
      )}
      {state === 'saved' && (
        <p className="text-xs text-ok">
          ✓ {t('readings.saved', { month: monthLabel(period, i18n.language) })}
        </p>
      )}
      {state === 'failed' && <p className="text-xs text-danger">{t('readings.failed')}</p>}
      {locked && <p className="text-xs text-muted">{t('readings.locked')}</p>}
    </form>
  );
}
