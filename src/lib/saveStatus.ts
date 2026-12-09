import { useSyncExternalStore } from 'react';

/**
 * حالة الحفظ في السحابة.
 * أي فشل في حفظ البيانات يُسجَّل هنا ليظهر للمستخدم كتنبيه واضح،
 * بدلاً من أن يضيع بصمت في الكونسول.
 */

export interface SaveErrorInfo {
  key: string;
  message: string;
  at: number;
}

let errors: Record<string, SaveErrorInfo> = {};
let snapshot: SaveErrorInfo[] = [];
const listeners = new Set<() => void>();

const emit = () => {
  snapshot = Object.values(errors).sort((a, b) => b.at - a.at);
  listeners.forEach(l => l());
};

export const reportSaveError = (key: string, error: unknown) => {
  const raw = error instanceof Error ? error.message : String(error);
  let message = 'تعذّر الحفظ في السحابة. تحقق من الاتصال بالإنترنت ثم أعد المحاولة.';
  if (/permission|insufficient/i.test(raw)) {
    message = 'ليست لديك صلاحية حفظ هذه البيانات.';
  } else if (/exceeds the maximum|too large|maximum allowed size|1048576/i.test(raw)) {
    message = 'حجم البيانات تجاوز الحد المسموح، ولم يتم الحفظ في السحابة. تواصل مع مسؤول النظام.';
  }
  console.warn(`Save error [${key}]:`, error);
  errors = { ...errors, [key]: { key, message, at: Date.now() } };
  emit();
};

export const clearSaveError = (key: string) => {
  if (!errors[key]) return;
  const next = { ...errors };
  delete next[key];
  errors = next;
  emit();
};

export const clearAllSaveErrors = () => {
  errors = {};
  emit();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const getSnapshot = () => snapshot;

export const useSaveErrors = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
