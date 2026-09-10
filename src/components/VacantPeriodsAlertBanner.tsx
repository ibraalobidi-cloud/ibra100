import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, ArrowLeft, CheckCircle2, UserX, Clock, ChevronDown, ChevronUp, Sparkles, X, Mail } from 'lucide-react';
import { UncoveredPeriodAlert } from '../utils/vacantAlerts';
import { DAY_LABELS } from '../utils/helpers';

interface VacantPeriodsAlertBannerProps {
  alerts: UncoveredPeriodAlert[];
  onNavigateToSubstitutes: (alert?: UncoveredPeriodAlert) => void;
  dateStr: string;
  onOpenEmailAlertsModal?: () => void;
}

export const VacantPeriodsAlertBanner: React.FC<VacantPeriodsAlertBannerProps> = ({
  alerts,
  onNavigateToSubstitutes,
  dateStr,
  onOpenEmailAlertsModal,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isDismissed, setIsDismissed] = useState(false);

  if (alerts.length === 0 || isDismissed) return null;

  const highSeverityCount = alerts.filter(a => a.severity === 'high').length;

  return (
    <div className="bg-gradient-to-r from-amber-600 via-rose-600 to-amber-700 dark:from-amber-700 dark:via-rose-800 dark:to-amber-800 text-white rounded-2xl shadow-lg border border-rose-400/30 overflow-hidden transition-all duration-300 print:hidden">
      {/* Main Alert Strip */}
      <div className="p-3.5 px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0 animate-pulse">
            <AlertTriangle className="w-5 h-5 text-amber-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-xs sm:text-sm tracking-tight flex items-center gap-1.5">
                ⚡ تنبيه حرج: يوجد ({alerts.length}) حصة بدون معلم مكلف حالياً!
              </span>
              {highSeverityCount > 0 && (
                <span className="px-2 py-0.5 bg-rose-950/80 text-rose-200 text-[10px] font-bold rounded-md border border-rose-400/40">
                  {highSeverityCount} غياب بدون بديل
                </span>
              )}
            </div>
            <p className="text-[11px] text-amber-100 font-medium mt-0.5">
              تطلب الإدارة سرعة إسناد حصص الانتظار لضمان انتظام العملية التعليمية لليوم ({dateStr}).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenEmailAlertsModal && (
            <button
              onClick={onOpenEmailAlertsModal}
              className="px-3 py-2 bg-rose-950/70 hover:bg-rose-900 text-rose-100 rounded-xl text-xs font-bold flex items-center gap-1.5 border border-rose-400/30 shrink-0 transition-colors"
              title="عرض بريد التنبيهات العاجلة للمدير عند تأخر إسناد بديل 10 دقائق"
            >
              <Mail className="w-4 h-4 text-rose-300" />
              <span>تنبيهات الإيميل (10 دقائق)</span>
            </button>
          )}

          <button
            onClick={() => onNavigateToSubstitutes(alerts[0])}
            className="px-4 py-2 bg-white text-rose-700 hover:bg-rose-50 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-md transition-all shrink-0 active:scale-95"
            id="quick-assign-substitute-btn"
          >
            <UserX className="w-4 h-4 text-rose-600" />
            <span>تكليف بديل فوراً</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={() => setIsExpanded(prev => !prev)}
            className="p-2 hover:bg-white/20 rounded-xl transition-colors text-white flex items-center gap-1 text-xs font-bold"
            title="عرض جميع الحصص الشاغرة"
          >
            <span>{isExpanded ? 'طَي التفاصيل' : 'عرض التفاصيل'}</span>
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setIsDismissed(true)}
            className="p-1.5 hover:bg-white/20 rounded-lg text-amber-200 hover:text-white transition-colors"
            title="إغلاق التنبيه مؤقتاً"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Expanded Details List */}
      {isExpanded && (
        <div className="bg-rose-950/40 backdrop-blur-sm border-t border-white/10 p-4 space-y-2">
          <div className="text-xs font-bold text-amber-200 mb-2 flex items-center justify-between">
            <span>قائمة الحصص الشاغرة المحتاجة لتغطية عاجلة:</span>
            <span>اليوم: {DAY_LABELS[alerts[0]?.day || 'Sunday']}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {alerts.map((item) => (
              <div
                key={item.id}
                className="bg-white/90 dark:bg-slate-900/90 text-slate-900 dark:text-slate-100 p-3 rounded-xl border border-rose-200/50 shadow-xs flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <span className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 rounded font-black">
                      الحصة {item.periodNumber}
                    </span>
                    <span className="text-slate-900 dark:text-white font-black">{item.className}</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                    المادة: <strong className="text-slate-800 dark:text-slate-200">{item.subject}</strong>
                  </p>
                  {item.reason === 'absent_teacher' ? (
                    <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                      <UserX className="w-3 h-3" />
                      <span>المعلم الغائب: {item.absentTeacherName}</span>
                    </p>
                  ) : (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold">
                      حصة شاغرة غير مسندة لمعلم
                    </p>
                  )}
                </div>

                <button
                  onClick={() => onNavigateToSubstitutes(item)}
                  className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg shrink-0 transition-colors shadow-2xs"
                >
                  تكليف
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
