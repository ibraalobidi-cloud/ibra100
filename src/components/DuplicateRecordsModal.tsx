import React, { useState } from 'react';
import { X, Copy, Check, Merge } from 'lucide-react';
import { MorningAttendanceRecord } from '../types';
import { STATUS_LABELS, formatMinutes } from '../utils/helpers';
import { mergeDuplicateGroup } from '../utils/attendanceMerge';

interface DuplicateRecordsModalProps {
  groups: MorningAttendanceRecord[][];
  onClose: () => void;
  /** اعتماد سجل واحد للمجموعة وإزالة بقية سجلاتها */
  onResolve: (resolutions: { kept: MorningAttendanceRecord; removeIds: string[] }[]) => void;
}

const describe = (r: MorningAttendanceRecord) => {
  const parts = [`حضور ${r.arrivalTime || '-'}`];
  if (r.departureTime) parts.push(`انصراف ${r.departureTime}`);
  if ((r.delayMinutes || 0) > 0) parts.push(`تأخير ${formatMinutes(r.delayMinutes)}`);
  return parts.join(' · ');
};

export const DuplicateRecordsModal: React.FC<DuplicateRecordsModalProps> = ({ groups, onClose, onResolve }) => {
  const [confirmAll, setConfirmAll] = useState(false);

  const resolveGroupWith = (group: MorningAttendanceRecord[], kept: MorningAttendanceRecord) => {
    onResolve([{ kept, removeIds: group.filter(r => r.id !== kept.id).map(r => r.id) }]);
  };

  const mergeAll = () => {
    onResolve(
      groups.map(g => {
        const kept = mergeDuplicateGroup(g);
        return { kept, removeIds: g.filter(r => r.id !== kept.id).map(r => r.id) };
      })
    );
    setConfirmAll(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3" dir="rtl" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-800"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Copy className="w-5 h-5 text-amber-600" />
              مراجعة السجلات المكررة ({groups.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              موظفون لديهم أكثر من سجل حضور (أو أكثر من سجل عدم انصراف) في نفس اليوم.
              اختر السجل الصحيح لكل حالة، أو استخدم الدمج التلقائي: يُحتفظ بالتأخير أو الغياب،
              ويُضاف إليه وقت الانصراف التلقائي دون أن يلغيه. وجود سجل تأخير وسجل عدم انصراف لنفس اليوم ليس تكراراً.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-4 space-y-3">
          {groups.length === 0 && (
            <p className="text-sm text-center text-slate-500 py-6">لا توجد سجلات مكررة.</p>
          )}
          {groups.map(group => {
            const suggested = mergeDuplicateGroup(group);
            return (
              <div key={`${group[0].date}|${group[0].employeeId}|${group[0].id}`} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{group[0].employeeName}</p>
                  <span className="text-xs font-mono text-slate-500">{group[0].date}</span>
                </div>
                <div className="space-y-1.5">
                  {group.map(r => {
                    const st = STATUS_LABELS[r.status];
                    return (
                      <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 px-2.5 py-2">
                        <div className="min-w-0 text-xs">
                          <span className={`inline-block px-2 py-0.5 rounded-md border font-bold ${st?.bg || ''} ${st?.text || ''} ${st?.border || ''}`}>
                            {st?.label || r.status}
                          </span>
                          <span className="mr-2 text-slate-600 dark:text-slate-300">{describe(r)}</span>
                          {r.reasonDetails && <p className="mt-1 text-[11px] text-slate-500 truncate">{r.reasonDetails}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => resolveGroupWith(group, r)}
                          className="shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-900"
                        >
                          اعتماد هذا فقط
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>
                    نتيجة الدمج: <strong>{STATUS_LABELS[suggested.status]?.label || suggested.status}</strong> · {describe(suggested)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onResolve([{ kept: suggested, removeIds: group.filter(r => r.id !== suggested.id).map(r => r.id) }])}
                    className="px-2.5 py-1.5 rounded-lg font-bold text-white bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1"
                  >
                    <Merge className="w-3.5 h-3.5" />
                    دمج
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {groups.length > 0 && (
          <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2">
            {confirmAll ? (
              <>
                <span className="text-xs text-slate-700 dark:text-slate-300 font-bold">دمج {groups.length} حالة دفعة واحدة؟</span>
                <button type="button" onClick={() => setConfirmAll(false)} className="px-3 py-2 rounded-lg text-xs font-bold border border-slate-300 dark:border-slate-700">
                  إلغاء
                </button>
                <button type="button" onClick={mergeAll} className="px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1">
                  <Check className="w-4 h-4" />
                  تأكيد الدمج
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmAll(true)} className="px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 flex items-center gap-1">
                <Merge className="w-4 h-4" />
                دمج الكل تلقائياً
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
