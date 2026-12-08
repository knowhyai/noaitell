import { hasPro } from './pro-access';

export const QUOTA_KEY = 'noaitell:quota:v1';
export const DAILY_LIMIT = 3;
export const WORD_LIMIT = 2000;
type Store = Pick<Storage, 'getItem' | 'setItem'>;
export function dayKey(now = new Date()): string {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].join('-');
}
export function countWords(text: string): number {
  let words = 0;
  for (const segment of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) {
    if (segment.isWordLike) words++;
  }
  return words;
}
export function usedToday(store: Store, now = new Date()): number {
  try {
    const record = JSON.parse(store.getItem(QUOTA_KEY) || 'null');
    return record?.day === dayKey(now) && Number.isInteger(record.used) && record.used >= 0 ? Math.min(record.used, DAILY_LIMIT) : 0;
  } catch { return 0; }
}
export function consumeUse(text: string, store: Store, now = new Date(), file = false): { ok: boolean; message: string } {
  if (!file && !text.trim()) return { ok: false, message: 'Paste some text first.' };
  if (hasPro()) return { ok: true, message: '' };
  if (countWords(text) > WORD_LIMIT) return { ok: false, message: `Free cleaning supports up to ${WORD_LIMIT.toLocaleString('en-US')} words per use.` };
  const used = usedToday(store, now);
  if (used >= DAILY_LIMIT) return { ok: false, message: 'You have used today’s 3 free cleanings. Come back tomorrow.' };
  try { store.setItem(QUOTA_KEY, JSON.stringify({ day: dayKey(now), used: used + 1 })); }
  catch { return { ok: false, message: 'Enable local storage to use the free daily quota.' }; }
  return { ok: true, message: `${DAILY_LIMIT - used - 1} free uses left today.` };
}
export function deviceStore(): Store {
  // The quota contains a date and count only, never source text.
  try { return localStorage; } catch { return { getItem: () => null, setItem: () => { throw new Error('Storage unavailable'); } }; }
}
