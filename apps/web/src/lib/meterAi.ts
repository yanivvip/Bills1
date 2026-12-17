import { supabase } from './supabase';

const toDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/**
 * Asks the server to read the number off a photo of a meter. It is only a suggestion for the person to check:
 * null when it could not be read, or when the service is not there or its free allowance is used up.
 */
export async function readMeterFromPhoto(photo: Blob, kind: 'electricity' | 'water'): Promise<number | null> {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch('/api/read-meter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ image: await toDataUrl(photo), kind }),
    });
    if (!res.ok) return null;
    const out = (await res.json()) as { value?: number | null };
    return typeof out.value === 'number' && out.value >= 0 ? out.value : null;
  } catch {
    return null;
  }
}
