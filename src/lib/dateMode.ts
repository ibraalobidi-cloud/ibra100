import { useSyncExternalStore } from 'react';

/** طريقة عرض التاريخ في النظام: هجري وميلادي معاً، أو هجري فقط، أو ميلادي فقط.
 *  الإعداد محفوظ في المتصفح فقط ولا يغيّر أي بيانات مخزنة. */
export type DateMode = 'both' | 'hijri' | 'gregorian';

const STORAGE_KEY = 'school_date_mode';

export const DATE_MODE_LABELS: Record<DateMode, string> = {
  both: 'هجري وميلادي',
  hijri: 'هجري',
  gregorian: 'ميلادي',
};

const readStored = (): DateMode => {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'hijri' || v === 'gregorian' ? v : 'both';
  } catch {
    return 'both';
  }
};

let current: DateMode = readStored();
const listeners = new Set<() => void>();

export const getDateMode = (): DateMode => current;

export const setDateMode = (mode: DateMode) => {
  if (mode === current) return;
  current = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // ignore
  }
  listeners.forEach(l => l());
};

/** التبديل الدوري: هجري وميلادي ← هجري ← ميلادي ← هجري وميلادي */
export const cycleDateMode = () => {
  const order: DateMode[] = ['both', 'hijri', 'gregorian'];
  setDateMode(order[(order.indexOf(current) + 1) % order.length]);
};

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const useDateMode = (): DateMode => useSyncExternalStore(subscribe, getDateMode, getDateMode);
