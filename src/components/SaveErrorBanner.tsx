import React from 'react';
import { CloudOff, X } from 'lucide-react';
import { useSaveErrors, clearAllSaveErrors } from '../lib/saveStatus';

/** تنبيه ثابت يظهر عند فشل حفظ أي بيانات في السحابة */
export const SaveErrorBanner: React.FC = () => {
  const errors = useSaveErrors();
  if (errors.length === 0) return null;
  const latest = errors[0];

  return (
    <div
      role="alert"
      dir="rtl"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/80 dark:border-rose-800 shadow-lg p-3.5 flex items-start gap-3"
    >
      <CloudOff className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
      <div className="flex-1 text-xs leading-relaxed text-rose-900 dark:text-rose-100">
        <p className="font-bold text-sm">لم يتم حفظ آخر تعديل في السحابة</p>
        <p className="mt-0.5">{latest.message}</p>
        <p className="mt-0.5 text-rose-700 dark:text-rose-300">التعديل ظاهر على هذا الجهاز فقط حتى ينجح الحفظ. لا تغلق الصفحة قبل التأكد.</p>
      </div>
      <button
        type="button"
        onClick={clearAllSaveErrors}
        className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900"
        aria-label="إخفاء التنبيه"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
