import React from 'react';
import { 
  Download, Smartphone, Monitor, Share, PlusSquare, 
  CheckCircle2, X, Sparkles, ExternalLink, Shield
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  if (!isOpen) return null;

  const handleDirectInstall = async () => {
    if (isInstallable) {
      const success = await install();
      if (success) {
        onClose();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in" dir="rtl">
      <div 
        className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-lg border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with gradient banner */}
        <div className="relative p-6 bg-gradient-to-br from-emerald-600 to-teal-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md border border-white/20 p-2.5 flex items-center justify-center shrink-0 shadow-inner">
              <img src="/pwa-192x192.png" alt="شعار المدرسة" className="w-full h-full object-contain drop-shadow" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/30 text-emerald-100 text-[11px] font-bold mb-1 border border-emerald-400/20">
                <Sparkles className="w-3 h-3 text-emerald-300" />
                <span>تطبيق الويب التقدمي (PWA)</span>
              </div>
              <h2 className="text-lg font-black tracking-tight">تثبيت نظام المدرسة على جهازك</h2>
              <p className="text-xs text-emerald-100">وصول سريع وفوري من الشاشة الرئيسية كأي تطبيق أصلي</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Status banner if already installed */}
          {isInstalled && (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex items-center gap-3 text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-black">التطبيق مثبت بالفعل على جهازك!</p>
                <p className="text-[11px] opacity-80 mt-0.5">أنت تستخدم التطبيق الآن في وضع الشاشة الكاملة المستقل.</p>
              </div>
            </div>
          )}

          {/* Quick Install Action (Chrome / Edge / Android native prompt) */}
          {isInstallable && (
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border border-emerald-300 dark:border-emerald-800 text-center space-y-3">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                متصفحك يدعم التثبيت المباشر بنقرة واحدة!
              </div>
              <button
                onClick={handleDirectInstall}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-sm shadow-lg shadow-emerald-600/25 transition-all transform active:scale-98 cursor-pointer"
              >
                <Download className="w-5 h-5" />
                <span>تثبيت التطبيق الآن</span>
              </button>
            </div>
          )}

          {/* Device Specific Guides */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <span>خطوات التثبيت بحسب جهازك:</span>
            </h3>

            {/* iOS Safari Guide */}
            <div className={`p-4 rounded-2xl border transition-all ${
              isIOS 
                ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-700 shadow-sm' 
                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
            }`}>
              <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white mb-2.5">
                <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>أجهزة آبل (iPhone / iPad) عبر متصفح Safari:</span>
                {isIOS && <span className="text-[10px] bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 rounded-full">جهازك الحالي</span>}
              </div>
              <ol className="text-[12px] text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside pr-1">
                <li className="leading-relaxed">
                  اضغط على زر <strong className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"><Share className="w-3.5 h-3.5 inline" /> المشاركة (Share)</strong> في شريط أدوات Safari أسفل الشاشة.
                </li>
                <li className="leading-relaxed">
                  مرر القائمة لأسفل ثم اضغط على <strong className="text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1"><PlusSquare className="w-3.5 h-3.5 inline" /> إضافة إلى الصفحة الرئيسية (Add to Home Screen)</strong>.
                </li>
                <li className="leading-relaxed">
                  اضغط على <strong>إضافة (Add)</strong> في أعلى الزاوية ليظهر التطبيق في شاشة تطبيقاتك.
                </li>
              </ol>
            </div>

            {/* Android Guide */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white mb-2.5">
                <Smartphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>أجهزة أندرويد (Android / Chrome):</span>
              </div>
              <ol className="text-[12px] text-slate-600 dark:text-slate-300 space-y-2 list-decimal list-inside pr-1">
                <li className="leading-relaxed">
                  اضغط على زر <strong className="text-teal-600 dark:text-teal-400">تثبيت التطبيق</strong> أعلاه، أو اضغط على قائمة المتصفح (⋮) في أعلى المتصفح.
                </li>
                <li className="leading-relaxed">
                  اختر <strong className="text-teal-600 dark:text-teal-400">"تثبيت التطبيق" (Install app)</strong> أو "إضافة إلى الشاشة الرئيسية".
                </li>
              </ol>
            </div>

            {/* PC / Desktop Guide */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2 font-bold text-xs text-slate-900 dark:text-white mb-2.5">
                <Monitor className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span>أجهزة الكمبيوتر والحاسب (Chrome / Edge):</span>
              </div>
              <p className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed pr-1">
                اضغط على أيقونة التثبيت <strong className="text-sky-600 dark:text-sky-400 inline-flex items-center gap-1"><Download className="w-3.5 h-3.5 inline" /></strong> الموجودة في نهاية شريط العنوان (URL bar) بجوار زر المفضلة، ثم اختر <strong>تثبيت (Install)</strong>.
              </p>
            </div>
          </div>

          {/* Benefits */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div className="text-base mb-1">⚡</div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">سرعة فائقة</div>
                <div className="text-[9px] text-slate-500">استجابة فورية بدون بطء</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div className="text-base mb-1">🔔</div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">تنبيهات فورية</div>
                <div className="text-[9px] text-slate-500">إشعارات الحصص والمناوبة</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                <div className="text-base mb-1">📱</div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">تطبيق مستقل</div>
                <div className="text-[9px] text-slate-500">بدون شريط المتصفح</div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
