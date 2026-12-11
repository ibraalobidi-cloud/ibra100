import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpGuideModal } from './HelpGuideModal';
import { CircleHelp, X, Save, RefreshCw, School, Clock, ShieldAlert, Volume2, VolumeX, Play, Upload, Image as ImageIcon, Download, Database, CheckCircle2, Bell, Smartphone } from 'lucide-react';
import { SchoolSettings, Employee, UserSession } from '../types';
import { UserManagementAdmin } from './UserManagementAdmin';
import { playAlertChime } from '../utils/notificationService';
import { PWAInstallButton } from './PWAInstallButton';
import { useDateMode, setDateMode, DATE_MODE_LABELS, DateMode } from '../lib/dateMode';
import { getDualDateString } from '../utils/helpers';
import { compressLogo, SCHOOL_LOGO_MAX, APP_LOGO_MAX } from '../utils/imageCompress';

const SIGNATURE_MAX = 360;

interface SettingsModalProps {
  settings: SchoolSettings;
  supervisionDuties?: any;
  employees: Employee[];
  currentUserSession?: UserSession | null;
  onSaveSettings: (newSettings: SchoolSettings) => void;
  onResetData: () => void;
  onExportBackup: () => void;
  onRestoreBackup: (importedData: any) => boolean;
  onClose: () => void;
}

// عرض الوقت بنظام 12 ساعة مع ص/م (مثل 13:15 ← 01:15 م)
const to12h = (t: string) => {
  const [hh, mm] = (t || '').split(':').map(Number);
  if (isNaN(hh) || isNaN(mm)) return t;
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${hh >= 12 ? 'م' : 'ص'}`;
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  employees,
  currentUserSession,
  onSaveSettings,
  onResetData,
  onExportBackup,
  onRestoreBackup,
  onClose,
}) => {
  const dateMode = useDateMode();
  const [formData, setFormData] = useState<SchoolSettings>({ ...settings });
  const [restoreSuccessMsg, setRestoreSuccessMsg] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [restoreConfirmData, setRestoreConfirmData] = useState<{parsed: any, msg: string} | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // ضغط الشعار قبل حفظه حتى لا تكبر بيانات الإعدادات (تُحمَّل مع كل فتح للتطبيق)
  const handleLogoUpload = (file: File, field: 'logoUrl' | 'appLogoUrl') => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const src = event.target?.result as string;
      if (!src) return;
      const compressed = await compressLogo(src, field === 'logoUrl' ? SCHOOL_LOGO_MAX : APP_LOGO_MAX);
      setFormData(prev => ({ ...prev, [field]: compressed }));
    };
    reader.readAsDataURL(file);
  };
  const handleAppLogoUpload = (file: File) => handleLogoUpload(file, 'appLogoUrl');

  // توقيع المدير: يُضغط مثل الشعار (يظهر في شهادات الشكر)
  const handleSignatureUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const src = event.target?.result as string;
      if (!src) return;
      const compressed = await compressLogo(src, SIGNATURE_MAX);
      setFormData(prev => ({ ...prev, principalSignatureUrl: compressed }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(formData);
    onClose();
  };

  const handleFileRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        
        const payload = parsed.data || parsed;
        const empCount = Array.isArray(payload.employees) ? payload.employees.length : 0;
        const ttCount = Array.isArray(payload.timetableSlots) ? payload.timetableSlots.length : 0;
        const attCount = Array.isArray(payload.attendanceRecords) ? payload.attendanceRecords.length : 0;
        const schoolName = payload.settings?.schoolName || parsed.schoolName || 'المدرسة';

        const confirmMsg = `ملف النسخة الاحتياطية يحتوي على:\n• اسم المدرسة: ${schoolName}\n• عدد الموظفين: ${empCount}\n• حصص الجدول: ${ttCount}\n• سجلات الحضور: ${attCount}\n\nهل أنت متأكد من استعادة هذه البيانات واستبدال البيانات الحالية؟`;

        setRestoreConfirmData({ parsed, msg: confirmMsg });
      } catch (err) {
        alert('حدث خطأ في قراءة ملف JSON. يرجى التثبت من سلامة الملف.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <>
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto text-right">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <School className="w-5 h-5 text-emerald-600" />
            <span>إعدادات النظام والمدرسة</span>
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-xl border border-emerald-200/70 text-xs font-semibold transition-colors"
              aria-label="شرح الإعدادات"
            >
              <CircleHelp className="w-4 h-4" strokeWidth={1.75} />
              <span>شرح</span>
            </button>
            <button
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Date display mode (Hijri / Gregorian) — saved on this device only, applies immediately */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
            <div>
              <label className="font-bold text-slate-800 text-xs block">طريقة عرض التاريخ</label>
              <span className="text-[11px] text-slate-500 block">تُطبّق فوراً على الشاشات والتقارير المطبوعة (مثال اليوم: {getDualDateString(new Date())})</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['both', 'hijri', 'gregorian'] as DateMode[]).map(m => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setDateMode(m)}
                  className={`py-2 rounded-xl border text-[11px] font-bold transition-colors ${
                    dateMode === m
                      ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  {DATE_MODE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          {/* Logo Upload Section */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 shadow-xs overflow-hidden">
                {formData.logoUrl ? (
                  <img src={formData.logoUrl} alt="شعار المدرسة" className="w-full h-full object-contain rounded-lg" referrerPolicy="no-referrer" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div>
                <label className="font-bold text-slate-800 text-xs block">شعار التقارير المطبوعة</label>
                <span className="text-[11px] text-slate-500 block">يظهر في رأس التقارير والخطابات المطبوعة</span>
              </div>
            </div>
            <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-xs shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>رفع شعار</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleLogoUpload(file, 'logoUrl');
                }}
              />
            </label>
          </div>

          {/* App (sidebar) logo — independent from the report logo */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-950 p-1.5 flex items-center justify-center shrink-0 overflow-hidden">
                {formData.appLogoUrl ? (
                  <img src={formData.appLogoUrl} alt="شعار التطبيق" className="w-full h-full object-contain" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-amber-300" />
                )}
              </div>
              <div>
                <label className="font-bold text-slate-800 text-xs block">شعار التطبيق</label>
                <span className="text-[11px] text-slate-500 block">يظهر أعلى القائمة الجانبية فقط، ولا يغيّر شعار التقارير</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {formData.appLogoUrl && (
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, appLogoUrl: '' })}
                  className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 rounded-xl text-[11px] font-bold transition-colors"
                >
                  إزالة
                </button>
              )}
              <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-xs">
                <Upload className="w-3.5 h-3.5" />
                <span>رفع شعار</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleAppLogoUpload(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          {/* Principal signature (used in thank-you certificates) */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-20 h-12 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shrink-0 overflow-hidden">
                {formData.principalSignatureUrl ? (
                  <img src={formData.principalSignatureUrl} alt="توقيع المدير" className="w-full h-full object-contain" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <div>
                <label className="font-bold text-slate-800 text-xs block">توقيع المدير</label>
                <span className="text-[11px] text-slate-500 block">صورة للتوقيع (يُفضَّل بخلفية بيضاء أو شفافة)، تظهر في شهادات الشكر</span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {formData.principalSignatureUrl && (
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, principalSignatureUrl: '' })}
                  className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-600 border border-slate-200 rounded-xl text-[11px] font-bold transition-colors"
                >
                  إزالة
                </button>
              )}
              <label className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl cursor-pointer text-[11px] font-bold flex items-center gap-1.5 transition-colors shadow-xs">
                <Upload className="w-3.5 h-3.5" />
                <span>رفع التوقيع</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleSignatureUpload(file);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">اسم المدرسة / المنشأة التعليمية *</label>
            <input
              type="text"
              required
              value={formData.schoolName}
              onChange={e => setFormData({ ...formData, schoolName: e.target.value })}
              className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">العام الدراسي *</label>
              <input
                type="text"
                required
                value={formData.academicYear}
                onChange={e => setFormData({ ...formData, academicYear: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">اسم المدير (اختياري)</label>
              <input
                type="text"
                value={formData.principalName || ''}
                onChange={e => setFormData({ ...formData, principalName: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">اسم معد التقرير (اختياري)</label>
              <input
                type="text"
                value={formData.reportPreparerName || ''}
                onChange={e => setFormData({ ...formData, reportPreparerName: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
                  وقت الوصول الافتراضي وبداية الطابور الصباحي *
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  الوقت الأساسي لبدء الدوام واحتساب التأخير (الافتراضي 07:00 ص، قابل للتعديل بحرية)
                </p>
              </div>
              <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 font-bold font-mono text-sm rounded-lg border border-emerald-300/50">
                {to12h(formData.morningStartTime || '07:00')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                type="time"
                required
                value={formData.morningStartTime || '07:00'}
                onChange={e => setFormData({ ...formData, morningStartTime: e.target.value })}
                className="w-full sm:w-44 p-2.5 bg-white dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">تحديد سريع:</span>
                {[
                  { label: '07:00 ص (الافتراضي)', val: '07:00' },
                  { label: '06:45 ص', val: '06:45' },
                  { label: '07:15 ص', val: '07:15' },
                  { label: '07:30 ص', val: '07:30' }
                ].map(preset => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setFormData({ ...formData, morningStartTime: preset.val })}
                    className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors border ${
                      formData.morningStartTime === preset.val
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Section: Customizable Automatic Departure Time */}
          <div className="bg-emerald-50/60 dark:bg-emerald-950/20 p-4 rounded-xl border border-emerald-200/80 dark:border-emerald-800/40 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block font-bold text-slate-900 dark:text-slate-100 text-sm">
                  وقت الانصراف التلقائي (لمن لم يسجل انصراف) *
                </label>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  الوقت التلقائي المعتمد لاحتساب وتوثيق انصراف الموظفين الذين لم يوثقوا انصرافهم بنهاية الدوام (قابل للتعديل بحرية)
                </p>
              </div>
              <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 font-bold font-mono text-sm rounded-lg border border-emerald-300/50">
                {to12h(formData.defaultDepartureTime || '13:00')}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
              <input
                type="time"
                required
                value={formData.defaultDepartureTime || '13:00'}
                onChange={e => setFormData({ ...formData, defaultDepartureTime: e.target.value })}
                className="w-full sm:w-44 p-2.5 bg-white dark:bg-slate-900 font-mono font-bold text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-xl focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
              {/* Quick Preset Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">تحديد سريع:</span>
                {[
                  { label: '01:00 م (الافتراضي)', val: '13:00' },
                  { label: '01:15 م', val: '13:15' },
                  { label: '01:30 م', val: '13:30' },
                  { label: '12:45 م', val: '12:45' },
                  { label: '02:00 م', val: '14:00' }
                ].map(preset => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setFormData({ ...formData, defaultDepartureTime: preset.val })}
                    className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors border ${
                      (formData.defaultDepartureTime || '13:00') === preset.val
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-emerald-100 dark:border-emerald-900/30 flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={formData.autoApplyDefaultDeparture !== false}
                  onChange={e => setFormData({ ...formData, autoApplyDefaultDeparture: e.target.checked })}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span>
                  تطبيق الانصراف تلقائياً كل يوم دوام بعد ({to12h(formData.defaultDepartureTime || '13:00')}) لمن لم يُسجَّل له انصراف، بدون مخالفة، مع إمكانية تعديله لكل موظف
                  <span className="block font-normal text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    يُسجَّل لجميع الموظفين ما عدا من سجّلت عليه «عدم انصراف». يعمل عند فتح التطبيق من حساب الإدارة بعد هذا الوقت (الأحد - الخميس)، ولا يعمل في الإجازات المسجلة في التقويم، لذا سجّل الإجازات الرسمية في التقويم.
                  </span>
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 text-xs mb-1">فترة السماح (دقائق) *</label>
              <input
                type="number"
                min="0"
                required
                value={formData.lateGracePeriodMinutes}
                onChange={e => setFormData({ ...formData, lateGracePeriodMinutes: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 text-xs mb-1">عدد الحصص اليومية *</label>
              <input
                type="number"
                min="1"
                max="10"
                required
                value={formData.periodsCount}
                onChange={e => setFormData({ ...formData, periodsCount: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 dark:text-slate-300 text-xs mb-1">مدة الحصة (دقائق) *</label>
              <input
                type="number"
                min="30"
                max="90"
                required
                value={formData.periodDurationMinutes}
                onChange={e => setFormData({ ...formData, periodDurationMinutes: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2 cursor-pointer p-2 hover:bg-slate-50 rounded-lg transition-colors">
              <input
                type="checkbox"
                checked={formData.enableSoundNotifications ?? true}
                onChange={e => {
                  const isChecked = e.target.checked;
                  setFormData({ ...formData, enableSoundNotifications: isChecked });
                  if (isChecked) playAlertChime();
                }}
                className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <span className="font-medium text-slate-700 flex items-center gap-1.5">
                {formData.enableSoundNotifications !== false ? <Volume2 className="w-4 h-4 text-emerald-600" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
                تفعيل الإشعارات الصوتية للرسائل والتنبيهات
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer p-2 hover:bg-slate-50 rounded-lg transition-colors">
              <input
                type="checkbox"
                checked={formData.notifyAdminOnLateAttendance ?? true}
                onChange={e => setFormData({ ...formData, notifyAdminOnLateAttendance: e.target.checked })}
                className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500 cursor-pointer"
              />
              <span className="font-medium text-slate-700 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-emerald-600" />
                إشعار الإدارة فور تسجيل موظف كـ "متأخر"
              </span>
            </label>
          </div>

          {/* PWA App Installation Section */}
          <div className="mt-4 p-4 bg-emerald-50/70 rounded-2xl border border-emerald-200 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>تثبيت التطبيق على جهازك (PWA)</span>
              </h4>
              <PWAInstallButton variant="badge" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              يمكنك تثبيت نظام المدرسة الذكي على هاتفك (آيفون أو أندرويد) أو على جهاز الكمبيوتر ليعمل كتطبيق مستقل بدون الحاجة لفتح المتصفح.
            </p>
          </div>

          {/* Backup Section */}
          <div className="mt-4 p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
            <h4 className="font-bold text-slate-800 flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              <span>النسخ الاحتياطي للبيانات</span>
            </h4>
            
            {restoreSuccessMsg && (
              <div className="bg-emerald-100 text-emerald-800 p-2 rounded-lg flex items-center gap-2 text-xs font-bold animate-pulse">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{restoreSuccessMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={onExportBackup}
                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-2xs transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل نسخة احتياطية (JSON)</span>
              </button>
              
              <label className="px-3 py-2 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-2xs transition-colors">
                <Upload className="w-4 h-4" />
                <span>استعادة من ملف JSON</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleFileRestore}
                />
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setResetConfirmOpen(true)}
              className="px-3 py-2 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl font-semibold flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>استعادة البيانات الافتراضية</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-medium"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium shadow-sm flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                <span>حفظ التغييرات</span>
              </button>
            </div>
          </div>
        </form>
        <UserManagementAdmin employees={employees} currentUserSession={currentUserSession} />
      </div>
    </div>
    
    {resetConfirmOpen && (
      <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl w-full max-w-sm border border-slate-200 shadow-xl overflow-hidden p-6 text-center space-y-4">
          <h3 className="text-lg font-bold">تأكيد الإرجاع</h3>
          <p className="text-slate-600 text-sm">تأكيد الاستعادة الافتراضية؟ سيمحى التعديل الحقيقي.</p>
          <div className="flex justify-end gap-3 pt-4">
            <button onClick={() => setResetConfirmOpen(false)} type="button" className="px-4 py-2 text-sm font-bold bg-slate-100 rounded-lg">إلغاء</button>
            <button onClick={() => { onResetData(); setResetConfirmOpen(false); onClose(); }} type="button" className="px-4 py-2 text-sm font-bold bg-rose-600 text-white rounded-lg">تأكيد</button>
          </div>
        </div>
      </div>
    )}
    
    {restoreConfirmData && (
      <div className="fixed inset-0 z-[60] bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl w-full max-w-sm border border-slate-200 shadow-xl overflow-hidden p-6 text-center space-y-4">
          <h3 className="text-lg font-bold">تأكيد الاستعادة</h3>
          <p className="text-slate-600 text-sm whitespace-pre-line text-right bg-slate-50 p-3">{restoreConfirmData.msg}</p>
          <div className="flex justify-end gap-3 pt-4">
            <button onClick={() => setRestoreConfirmData(null)} type="button" className="px-4 py-2 text-sm font-bold bg-slate-100 rounded-lg">إلغاء</button>
            <button onClick={() => { 
              const success = onRestoreBackup(restoreConfirmData.parsed);
              if(success) {
                setRestoreSuccessMsg('تمت استعادة البيانات بنجاح!');
                setRestoreConfirmData(null);
                setTimeout(() => {
                  setRestoreSuccessMsg(null);
                  onClose();
                }, 1500);
              } else {
                setRestoreConfirmData(null);
              }
            }} type="button" className="px-4 py-2 text-sm font-bold bg-blue-600 text-white rounded-lg">تأكيد الاستعادة</button>
          </div>
        </div>
      </div>
    )}
    {isHelpOpen && createPortal(
      <HelpGuideModal activeTab="settings" onClose={() => setIsHelpOpen(false)} />,
      document.body
    )}
    </>
  );
};
