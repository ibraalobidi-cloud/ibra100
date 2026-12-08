import React, { useState } from 'react';
import { Printer, Download, X, FileText, CheckCircle2, ShieldCheck, Sparkles, ExternalLink, Loader2 } from 'lucide-react';
import { SchoolSettings } from '../types';
import { triggerPrint, downloadPdf } from '../utils/printService';

interface PrintPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  settings: SchoolSettings;
  orientation?: 'portrait' | 'landscape';
  children: React.ReactNode;
}

import { getDualDateStringWithDay } from '../utils/helpers';

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  settings,
  orientation = 'landscape',
  children,
}) => {
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  // حجم الخط والمسافات في التقرير (يُطبَّق على المعاينة والطباعة وملف PDF، ويُحفظ لهذا الجهاز)
  const FONT_SCALES = [
    { value: 0.8, label: 'صغير جداً' },
    { value: 0.88, label: 'صغير' },
    { value: 0.94, label: 'متوسط' },
    { value: 1, label: 'كبير' },
  ];
  const [fontScale, setFontScale] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('school_report_font_scale'));
      if (FONT_SCALES.some(f => f.value === saved)) return saved;
    } catch {
      // ignore
    }
    return 1;
  });
  const changeFontScale = (value: number) => {
    setFontScale(value);
    try {
      localStorage.setItem('school_report_font_scale', String(value));
    } catch {
      // ignore
    }
  };

  if (!isOpen) return null;

  const todayStr = getDualDateStringWithDay(new Date());

  const handlePrintClick = () => {
    setIsPrinting(true);
    setFeedbackMessage(null);
    const previewEl = document.getElementById('printable-modal-content');

    try {
      triggerPrint({
        title,
        subtitle,
        schoolSettings: settings,
        orientation: orientation as 'portrait' | 'landscape',
        elementId: 'printable-modal-content',
        skipHeaderFooter: true,
        htmlContent: previewEl ? previewEl.innerHTML : undefined,
        fontScale,
      });
      setFeedbackMessage('تم إرسال أمر الطباعة بنجاح');
    } catch (err) {
      console.error('Print trigger error:', err);
    } finally {
      setTimeout(() => setIsPrinting(false), 1200);
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloading(true);
    setFeedbackMessage(null);
    const previewEl = document.getElementById('printable-modal-content');

    try {
      await downloadPdf({
        title,
        subtitle,
        schoolSettings: settings,
        orientation: orientation as 'portrait' | 'landscape',
        elementId: 'printable-modal-content',
        htmlContent: previewEl ? previewEl.innerHTML : undefined,
        fontScale,
      });
      setFeedbackMessage('تم إنشاء وتحميل ملف PDF بنجاح!');
    } catch (err) {
      console.error('Download PDF error:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in print:p-0 print:bg-white print:static">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden print:shadow-none print:border-none print:max-w-none print:max-h-none print:w-full">
        {/* Modal Top Action Bar */}
        <div className="p-4 bg-gradient-to-l from-emerald-800 to-emerald-950 text-white flex items-center justify-between gap-4 shrink-0 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-sm">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm">{title} - معاينة الطباعة الرسمية</h3>
              <p className="text-[11px] text-slate-300">جاهز للطباعة المباشرة والتصدير بصيغة PDF</p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handlePrintClick}
              disabled={isPrinting}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-sm transition-all disabled:opacity-75 cursor-pointer"
              id="confirm-print-btn"
              title="طباعة التقرير"
            >
              {isPrinting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              <span>{isPrinting ? 'جاري تجهيز الطباعة...' : 'طباعة / حفظ كـ PDF'}</span>
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={isDownloading}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center gap-2 shadow-sm transition-all disabled:opacity-75 cursor-pointer"
              id="download-pdf-btn"
              title="تحميل ملف PDF مباشرة"
            >
              {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>{isDownloading ? 'جاري التحميل...' : 'تحميل PDF مباشر'}</span>
            </button>

            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-colors border border-slate-700"
              title="فتح في نافذة مستقلة للطباعة بدون قيود المعاينة"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">نافذة مستقلة</span>
            </a>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
              title="إغلاق المعاينة"
              id="close-print-modal-btn"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Font size control */}
        <div className="px-4 py-2 bg-slate-800 border-t border-slate-700 flex items-center gap-1.5 print:hidden" role="group" aria-label="حجم خط التقرير">
          <span className="text-[11px] font-bold text-slate-300 whitespace-nowrap">حجم الخط والمسافات:</span>
          {FONT_SCALES.map(f => (
            <button
              key={f.value}
              type="button"
              onClick={() => changeFontScale(f.value)}
              aria-pressed={fontScale === f.value}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                fontScale === f.value
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Feedback Alert if present */}
        {feedbackMessage && (
          <div className="px-4 py-2 bg-emerald-500/10 border-b border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2 print:hidden">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{feedbackMessage}</span>
          </div>
        )}

        {/* Scrollable Printable Document Paper */}
        <div className="p-6 md:p-8 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex-1 flex items-start justify-center print:p-0 print:bg-white">
          <div
            id="printable-modal-content"
            className={`bg-white text-slate-900 p-8 rounded-2xl border border-slate-200/80 shadow-md w-full h-fit shrink-0 ${
              orientation === 'landscape' ? 'max-w-4xl' : 'max-w-2xl'
            } print:shadow-none print:border-none print:p-0 print:max-w-none`}
            style={fontScale !== 1 ? { zoom: fontScale } : undefined}
          >
            {/* Official Arabic School Header */}
            <div className="border-b-2 border-emerald-600 pb-4 mb-6 flex items-center justify-between text-xs">
              <div className="space-y-1 font-bold text-slate-700">
                <p>المملكة العربية السعودية</p>
                <p>وزارة التعليم</p>
                <p className="text-emerald-800 font-extrabold text-sm">{settings.schoolName}</p>
              </div>

              <div className="text-center space-y-1">
                {settings.logoUrl && (
                  <img src={settings.logoUrl} alt={settings.schoolName} className="h-16 w-auto mx-auto mb-2 object-contain rounded" referrerPolicy="no-referrer" />
                )}
                <h1 className="text-xl font-black text-slate-900 tracking-tight">{title}</h1>
                {subtitle && <p className="text-xs font-semibold text-slate-600">{subtitle}</p>}
              </div>

              <div className="space-y-1 font-bold text-slate-700 text-left dir-ltr">
                <p>العام الدراسي: {settings.academicYear}</p>
                <p>التاريخ: {todayStr}</p>
              </div>
            </div>

            {/* Document Dynamic Content */}
            <div className="min-h-[300px] text-slate-800 text-xs">
              {children}
            </div>

            {/* Official Footer & Signature Block */}
            <div className="mt-10 pt-6 border-t border-dashed border-slate-300 flex justify-between text-center text-xs font-bold text-slate-700">
              <div className="space-y-4 px-12 text-center">
                <p className="text-slate-700 font-bold">مُعد التقرير</p>
                <div className="border-b border-slate-300 border-dashed w-36 mx-auto"></div>
                <p className="text-slate-900 font-extrabold text-sm">{settings.reportPreparerName || 'مُعد التقرير'}</p>
              </div>
              <div className="space-y-4 px-12 text-center">
                <p className="text-slate-700 font-bold">اعتماد مدير المدرسة</p>
                <div className="border-b border-slate-300 border-dashed w-36 mx-auto"></div>
                <p className="text-slate-900 font-extrabold text-sm">{settings.principalName || 'مدير المدرسة'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

