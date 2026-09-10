import React, { useState } from 'react';
import { Mail, AlertOctagon, Clock, UserX, CheckCircle, ArrowLeft, X, Sparkles, Send, Trash2, ExternalLink } from 'lucide-react';
import { VacantEmailAlert, SchoolSettings } from '../types';
import { motion, AnimatePresence } from 'motion/react';

interface VacantEmailAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  alerts: VacantEmailAlert[];
  onMarkAsRead: (alertId: string) => void;
  onClearAll: () => void;
  onNavigateToSubstitutes: (periodNumber?: number, className?: string) => void;
  onSimulate10MinAlert?: () => void;
  settings: SchoolSettings;
}

export const VacantEmailAlertsModal: React.FC<VacantEmailAlertsModalProps> = ({
  isOpen,
  onClose,
  alerts,
  onMarkAsRead,
  onClearAll,
  onNavigateToSubstitutes,
  onSimulate10MinAlert,
  settings,
}) => {
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedAlert = alerts.find(a => a.id === selectedAlertId) || alerts[0];
  const unreadCount = alerts.filter(a => a.status === 'unread').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-5 animate-fade-in print:hidden">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col h-[85vh] max-h-[750px]"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-900 via-slate-900 to-amber-950 text-white flex items-center justify-between border-b border-rose-800/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/20 text-rose-300 border border-rose-400/30 flex items-center justify-center shrink-0 shadow-xs">
              <Mail className="w-5 h-5 text-rose-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-sm sm:text-base text-white">
                  صندوق بريد التنبيهات العاجلة (Vacant Period 10-Min Alerts)
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 bg-rose-500 text-white font-extrabold text-[10px] rounded-full animate-pulse">
                    {unreadCount} غير مقروء
                  </span>
                )}
              </div>
              <p className="text-[11px] text-rose-200/80">
                إشعارات نظام فورية موجهة للمدير عند مرور 10 دقائق على الحصص الشاغرة دون إسناد بديل
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onSimulate10MinAlert && (
              <button
                onClick={onSimulate10MinAlert}
                className="px-3 py-1.5 bg-rose-500/30 hover:bg-rose-500/40 text-rose-200 rounded-xl text-xs font-bold border border-rose-400/40 flex items-center gap-1.5 transition-colors"
                title="إرسال إشعار إيميل تجريبي للمدير بمرور 10 دقائق"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تجربة تنبيه 10 دقائق</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Split view (List on right/top, Reader on left/bottom) */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden">
          {/* Email List Sidebar */}
          <div className="md:col-span-5 border-l border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 font-bold">
              <span>الرسائل والتنبيهات المستلمة ({alerts.length})</span>
              {alerts.length > 0 && (
                <button
                  onClick={onClearAll}
                  className="text-rose-600 hover:text-rose-700 dark:text-rose-400 text-[11px] flex items-center gap-1 font-semibold"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>مسح السجل</span>
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
              {alerts.length > 0 ? (
                alerts.map(item => {
                  const isSelected = selectedAlert?.id === item.id;
                  const isUnread = item.status === 'unread';

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedAlertId(item.id);
                        if (isUnread) onMarkAsRead(item.id);
                      }}
                      className={`p-3.5 cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-white dark:bg-slate-900 border-r-4 border-rose-600 shadow-xs'
                          : isUnread
                          ? 'bg-rose-50/50 dark:bg-rose-950/20 hover:bg-white dark:hover:bg-slate-900'
                          : 'hover:bg-white dark:hover:bg-slate-900/60 opacity-80'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <span className={`text-[11px] font-bold truncate ${isUnread ? 'text-rose-700 dark:text-rose-400 font-black' : 'text-slate-700 dark:text-slate-300'}`}>
                          {item.sender}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono shrink-0">
                          {item.time}
                        </span>
                      </div>

                      <h4 className={`text-xs leading-snug line-clamp-2 ${isUnread ? 'font-extrabold text-slate-900 dark:text-slate-100' : 'font-medium text-slate-700 dark:text-slate-300'}`}>
                        {item.subject}
                      </h4>

                      <div className="flex items-center gap-2 mt-2 text-[10px] font-mono text-slate-500">
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 font-bold">
                          الحصة {item.periodNumber} ({item.className})
                        </span>
                        <span>مضى 10+ دقيقة</span>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <Mail className="w-8 h-8 mx-auto opacity-30 text-rose-500" />
                  <p className="text-xs">لا توجد إشعارات بريد عاجلة حالياً.</p>
                </div>
              )}
            </div>
          </div>

          {/* Email Reader View */}
          <div className="md:col-span-7 bg-white dark:bg-slate-900 flex flex-col overflow-y-auto p-5 sm:p-6 space-y-5">
            {selectedAlert ? (
              <>
                {/* Email Header */}
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-1 bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 font-black text-[11px] rounded-lg border border-rose-300/40 flex items-center gap-1">
                      <AlertOctagon className="w-3.5 h-3.5 text-rose-600" />
                      <span>تنبيه عاجل - مرور 10 دقائق على الحصة</span>
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      التاريخ: {selectedAlert.date} الساعة {selectedAlert.time}
                    </span>
                  </div>

                  <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 leading-snug">
                    {selectedAlert.subject}
                  </h2>

                  {/* Mail Envelope Details Box */}
                  <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-2xl border border-slate-200 dark:border-slate-700/60 text-xs space-y-1 font-mono">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-400 w-16">من:</span>
                      <span className="font-bold text-rose-700 dark:text-rose-400">{selectedAlert.sender}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-400 w-16">إلى:</span>
                      <span>{selectedAlert.recipient}</span>
                    </div>
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                      <span className="font-bold text-slate-400 w-16">الموضوع:</span>
                      <span className="font-semibold">{selectedAlert.subject}</span>
                    </div>
                  </div>
                </div>

                {/* Main Email Content Card */}
                <div className="space-y-4">
                  <div className="bg-rose-50/60 dark:bg-rose-950/30 p-4 rounded-2xl border border-rose-200/80 dark:border-rose-900/60 space-y-3">
                    <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200 font-extrabold text-xs">
                      <Clock className="w-4 h-4 text-rose-600" />
                      <span>تفاصيل الحصة الشاغرة المتأخرة:</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">رقم الحصة:</span>
                        <span className="font-black text-rose-700 dark:text-rose-300">الحصة {selectedAlert.periodNumber}</span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">الفصل الدراسي:</span>
                        <span className="font-black text-slate-900 dark:text-white">{selectedAlert.className}</span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">المادة:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{selectedAlert.subjectName}</span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">المعلم الغائب/الشاغر:</span>
                        <span className="font-bold text-amber-700 dark:text-amber-400">{selectedAlert.absentTeacherName}</span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">وقت بدء الحصة:</span>
                        <span className="font-bold font-mono text-slate-800 dark:text-slate-200">{selectedAlert.startTime}</span>
                      </div>
                      <div className="bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-rose-100 dark:border-rose-900">
                        <span className="text-[10px] text-slate-400 block font-bold">حالة التكليف:</span>
                        <span className="font-black text-rose-600 dark:text-rose-400">لم يُسند بديل (شاغر)</span>
                      </div>
                    </div>
                  </div>

                  {/* Body Text */}
                  <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/60 whitespace-pre-line">
                    {selectedAlert.body}
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 mt-auto">
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-500" />
                    <span>تنبيه آلي رسمي من منصة إدارة المدارس</span>
                  </div>

                  <button
                    onClick={() => {
                      onClose();
                      onNavigateToSubstitutes(selectedAlert.periodNumber, selectedAlert.className);
                    }}
                    className="px-5 py-2.5 bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-700 hover:to-amber-700 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-md transition-all active:scale-95"
                  >
                    <UserX className="w-4 h-4" />
                    <span>الانتقال لإسناد معلم بديل فوراً</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-400 space-y-2">
                <Mail className="w-12 h-12 opacity-20" />
                <p className="text-xs">اختر إشعاراً من القائمة الجانبية لقراءة تفاصيله.</p>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
