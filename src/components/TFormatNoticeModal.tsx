import React, { useState } from 'react';
import { 
  X, 
  MessageSquare, 
  Copy, 
  Check, 
  Smartphone, 
  Share2, 
  Send, 
  Sparkles,
  Printer,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Clock,
  User,
  BookOpen
} from 'lucide-react';
import { Employee, SubstituteAssignment, SchoolSettings } from '../types';
import { generateTFormatTextMessage } from '../utils/smartSubstitutionService';
import { DAYS_MAP } from '../utils/helpers';
import { triggerPrint } from '../utils/printService';

export interface TNoticeItem {
  assignment: Omit<SubstituteAssignment, 'id' | 'createdAt'> & { id?: string };
  substituteTeacher?: Employee;
  absentTeacher?: Employee;
  customTMessage?: string;
}

interface TFormatNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  notices: TNoticeItem[];
  settings: SchoolSettings;
  title?: string;
}

export const TFormatNoticeModal: React.FC<TFormatNoticeModalProps> = ({
  isOpen,
  onClose,
  notices,
  settings,
  title = 'إشعار المعلم البديل فوراً (رسالة T النصية)'
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  if (!isOpen || notices.length === 0) return null;

  const currentNotice = notices[Math.min(currentIndex, notices.length - 1)];
  const { assignment, substituteTeacher } = currentNotice;

  const dayAr = DAYS_MAP[assignment.day]?.ar || assignment.day;
  const tMessageText = currentNotice.customTMessage || generateTFormatTextMessage({
    periodNumber: assignment.periodNumber,
    className: assignment.className,
    absentTeacherName: assignment.absentTeacherName,
    substituteTeacherName: assignment.substituteTeacherName,
    subject: assignment.subject,
    date: assignment.date,
    dayAr,
    schoolName: settings.schoolName,
    absenceReason: assignment.absenceReason,
  });

  const handleCopy = (index: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2500);
  };

  const handleSendSMS = () => {
    const phone = substituteTeacher?.phone ? substituteTeacher.phone.replace(/\D/g, '') : '';
    if (!phone) {
      alert('لا يوجد رقم هاتف مسجل لهذا المعلم البديل. يمكنك نسخ الرسالة وإرسالها يدوياً.');
      return;
    }
    window.location.href = `sms:${phone}?body=${encodeURIComponent(tMessageText)}`;
  };

  const handleSendWhatsApp = () => {
    const phone = substituteTeacher?.phone ? substituteTeacher.phone.replace(/\D/g, '') : '';
    if (!phone) {
      alert('لا يوجد رقم هاتف مسجل لهذا المعلم البديل. يمكنك نسخ نص الرسالة.');
      return;
    }
    const cleanPhone = phone.startsWith('0') ? '966' + phone.substring(1) : phone;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(tMessageText)}`, '_blank');
  };

  const handlePrintTSlip = () => {
    const printHtml = `
      <div style="font-family: Arial, sans-serif; direction: rtl; padding: 25px; border: 3px double #0f172a; border-radius: 14px; max-width: 500px; margin: 0 auto; background: #fff;">
        <div style="text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 15px;">
          <h2 style="margin: 0; font-size: 16px; color: #047857;">${settings.schoolName || 'الإدارة المدرسية'}</h2>
          <h3 style="margin: 4px 0; font-size: 14px; color: #1e293b;">إشعار تكليف بحصة انتظار (بطاقة T)</h3>
          <p style="margin: 0; font-size: 11px; color: #64748b;">التاريخ: ${assignment.date} | اليوم: ${dayAr}</p>
        </div>

        <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; margin-bottom: 16px;">
          <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px; font-weight: bold; color: #475569; width: 35%;">المعلم المكلف (البديل):</td>
              <td style="padding: 6px; font-weight: bold; color: #047857; font-size: 13px;">${assignment.substituteTeacherName}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px; font-weight: bold; color: #475569;">بدلاً من المعلم الغائب:</td>
              <td style="padding: 6px; font-weight: bold; color: #e11d48;">${assignment.absentTeacherName}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px; font-weight: bold; color: #475569;">رقم الحصة:</td>
              <td style="padding: 6px; font-weight: bold; color: #0f172a;">الحصة (${assignment.periodNumber})</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px; font-weight: bold; color: #475569;">الفصل / الصف:</td>
              <td style="padding: 6px; font-weight: bold; color: #0f172a;">${assignment.className}</td>
            </tr>
            <tr style="border-bottom: 1px solid #e2e8f0;">
              <td style="padding: 6px; font-weight: bold; color: #475569;">المادة:</td>
              <td style="padding: 6px; color: #0f172a;">${assignment.subject}</td>
            </tr>
            <tr>
              <td style="padding: 6px; font-weight: bold; color: #475569;">سبب التغطية:</td>
              <td style="padding: 6px; color: #64748b;">${assignment.absenceReason || 'غياب معلم'}</td>
            </tr>
          </table>
        </div>

        <div style="font-size: 10px; color: #64748b; text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 10px;">
          يُرجى سرعة التوجه للفصل لضبط البيئة الصفية والتعليمية. شاكرين حسن تعاونكم.
        </div>
      </div>
    `;

    triggerPrint({
      title: 'إشعار تكليف بحصة انتظار (نموذج T)',
      subtitle: `المعلم البديل: ${assignment.substituteTeacherName}`,
      schoolSettings: settings,
      orientation: 'portrait',
      htmlContent: printHtml,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        dir="rtl"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-900 via-slate-900 to-indigo-950 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 font-black">
              T
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base flex items-center gap-1.5 text-white">
                <span>{title}</span>
                <span className="px-2 py-0.5 bg-emerald-500/30 text-emerald-200 text-[10px] rounded-full font-bold">
                  فور اعتماد البديل
                </span>
              </h3>
              <p className="text-[11px] text-slate-300">
                رسالة نصية معتمدة على شكل حرف T تحتوي الحصة، الفصل، والمعلم الغائب
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Multi-notice navigation if batch */}
        {notices.length > 1 && (
          <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>
                إشعار {currentIndex + 1} من أصل {notices.length} تكليفات
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs disabled:opacity-40 flex items-center gap-1 text-slate-800 dark:text-slate-200"
              >
                <ChevronRight className="w-3.5 h-3.5" />
                <span>السابق</span>
              </button>
              <button
                onClick={() => setCurrentIndex(prev => Math.min(notices.length - 1, prev + 1))}
                disabled={currentIndex === notices.length - 1}
                className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-lg text-xs disabled:opacity-40 flex items-center gap-1 text-slate-800 dark:text-slate-200"
              >
                <span>التالي</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Key Info Badges */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-2.5">
              <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold block mb-0.5">رقم الحصة</span>
              <span className="text-sm font-extrabold text-emerald-900 dark:text-emerald-100">
                الحصة {assignment.periodNumber}
              </span>
            </div>
            <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 rounded-xl p-2.5">
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300 font-bold block mb-0.5">الفصل الدراسي</span>
              <span className="text-sm font-extrabold text-indigo-900 dark:text-indigo-100">
                {assignment.className}
              </span>
            </div>
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl p-2.5">
              <span className="text-[10px] text-rose-700 dark:text-rose-300 font-bold block mb-0.5">المعلم الغائب</span>
              <span className="text-xs font-extrabold text-rose-900 dark:text-rose-100 truncate block">
                {assignment.absentTeacherName}
              </span>
            </div>
          </div>

          {/* Teacher Details Strip */}
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center shrink-0">
                {assignment.substituteTeacherName.charAt(0)}
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-white">
                  المعلم المكلف: {assignment.substituteTeacherName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  المادة: {assignment.subject} • الجوال: {substituteTeacher?.phone || 'غير مسجل'}
                </p>
              </div>
            </div>
            <div className="text-left">
              <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-md">
                تم الاعتماد ✅
              </span>
            </div>
          </div>

          {/* Visual T-Format Text Display */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <span className="w-4 h-4 bg-emerald-600 text-white rounded text-[10px] font-bold flex items-center justify-center">T</span>
                <span>النص النهائي للرسالة (شكل حرف T المعتمد):</span>
              </span>
              <button
                onClick={() => handleCopy(currentIndex, tMessageText)}
                className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 text-xs font-bold flex items-center gap-1 transition-colors"
              >
                {copiedIndex === currentIndex ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>تم النسخ!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الرسالة</span>
                  </>
                )}
              </button>
            </div>

            <div className="relative">
              <pre className="p-3.5 bg-slate-900 text-emerald-300 rounded-xl font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre border border-slate-800 shadow-inner select-all">
                {tMessageText}
              </pre>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrintTSlip}
              className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
              title="طباعة بطاقة إشعار T"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة بطاقة T</span>
            </button>
            <button
              onClick={() => handleCopy(currentIndex, tMessageText)}
              className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              {copiedIndex === currentIndex ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>نسخ</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleSendWhatsApp}
              className="px-4 py-2 bg-[#25D366] hover:bg-[#1ebd57] text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              title="إرسال عبر تطبيق واتساب"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>إرسال واتساب</span>
            </button>
            <button
              onClick={handleSendSMS}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
              title="إرسال رسالة نصية SMS"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>إرسال SMS فوراً</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
