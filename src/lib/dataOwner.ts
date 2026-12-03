import { useSyncExternalStore } from 'react';

/**
 * صاحب البيانات (Data Owner)
 * كل حساب يعمل على بيانات "صاحب البيانات" الخاص به:
 * - المدير الرئيسي والمسؤول المستقل: بياناته الخاصة (معرّفه نفسه).
 * - أي مستخدم يضيفه مدير/مسؤول (غير مستقل): بيانات الحساب الذي أضافه.
 */

const PRIMARY_ADMIN_EMAIL = 'ibra.alobidi@gmail.com';

let currentOwnerId: string | null = null;
const listeners = new Set<() => void>();

export const setDataOwnerId = (id: string | null) => {
  if (id === currentOwnerId) return;
  currentOwnerId = id;
  listeners.forEach(l => l());
};

export const getDataOwnerId = () => currentOwnerId;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useDataOwnerId = () => useSyncExternalStore(subscribe, getDataOwnerId, getDataOwnerId);

/** هل الحساب صاحب بيانات مستقلة؟ (نفس منطق قواعد Firestore) */
export const isSelfOwnedAccount = (data: any, email?: string | null): boolean => {
  if (!data) return true;
  if ((email || data.email || '').toLowerCase() === PRIMARY_ADMIN_EMAIL) return true;
  if (data.isPrimaryAdmin === true) return true;
  if (!data.createdBy) return true;
  return data.role === 'admin' && (data.isIndependentAdmin ?? true) === true;
};

/** معرّف صاحب البيانات لحساب معيّن */
export const resolveDataOwnerId = (uid: string, data: any, email?: string | null): string => {
  if (isSelfOwnedAccount(data, email)) return uid;
  return data.parentOwnerId || data.createdBy || uid;
};
