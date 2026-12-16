import { formatDate } from '../lib/period';

// The chosen date as dd/mm/yyyy, whatever order the browser's own date field uses.
export default function DateCaption({ value }: { value: string }) {
  if (!value) return null;
  return <span className="text-xs text-muted" dir="ltr" style={{ textAlign: 'start' }}>{formatDate(value)}</span>;
}
