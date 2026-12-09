import React, { useState } from 'react';
import { X, Trash2, RotateCcw } from 'lucide-react';
import { STATUS_LABELS, formatMinutes, to12h } from '../utils/helpers';
import type { TrashItem } from '../hooks/useAttendanceStore';
import { TRASH_RETENTION_DAYS } from '../hooks/useAttendanceStore';

interface TrashModalProps {
  items: TrashItem[];
  onClose: () => void;
  onRestore: (ids: string[]) => void;
  onDeletePermanently: (ids: string[]) => void;
}

const formatDeletedAt = (iso: string) => {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('ar-SA-u-ca-gregory-nu-latn', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** سلة محذوفات سجلات الحضور والتأخير */
export const TrashModal: React.FC<TrashModalProps> = ({ items, onClose, onRestore, onDeletePermanently }) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmRestoreAll, setConfirmRestoreAll] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" dir="rtl" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              سلة المحذوفات ({items.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              سجلات الحضور والتأخير المحذوفة تبقى هنا {TRASH_RETENTION_DAYS} يوماً ويمكن استرجاعها، ثم تُحذف تلقائياً.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-2">
          {items.length === 0 && (
            <p className="text-sm text-center text-slate-500 py-8">السلة فارغة.</p>
          )}
          {items.map(item => {
            const r = item.record;
            const st = STATUS_LABELS[r.status];
            return (
              <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{r.employeeName}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-mono">{r.date}</span>
                      <span className={`inline-block px-2 py-0.5 rounded-md border font-bold ${st?.bg || ''} ${st?.text || ''} ${st?.border || ''}`}>
                        {st?.label || r.status}
                      </span>
                      {r.arrivalTime && <span>حضور {to12h(r.arrivalTime)}</span>}
                      {(r.delayMinutes || 0) > 0 && <span>تأخير {formatMinutes(r.delayMinutes)}</span>}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      حُذف {formatDeletedAt(item.deletedAt)}
                      {item.deletedBy ? ` · بواسطة ${item.deletedBy}` : ''}
                      {' · '}يُحذف نهائياً بعد {item.daysLeft} يوم
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRestore([item.id])}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      استرجاع
                    </button>
                    {confirmDeleteId === item.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onDeletePermanently([item.id]);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700"
                        >
                          تأكيد الحذف النهائي
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-700"
                        >
                          إلغاء
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-rose-300 text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                      >
                        حذف نهائي
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {items.length > 1 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
            {confirmRestoreAll ? (
              <>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">استرجاع {items.length} سجل؟</span>
                <button type="button" onClick={() => setConfirmRestoreAll(false)} className="px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700">
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRestore(items.map(i => i.id));
                    setConfirmRestoreAll(false);
                  }}
                  className="px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800"
                >
                  تأكيد الاسترجاع
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmRestoreAll(true)}
                className="px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1"
              >
                <RotateCcw className="w-4 h-4" />
                استرجاع الكل
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
