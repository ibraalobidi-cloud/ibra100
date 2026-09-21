import React, { useState } from 'react';
import { X, Save, RefreshCw, School, Clock, ShieldAlert, Volume2, VolumeX, Play, Upload, Image as ImageIcon, Download, Database, CheckCircle2, Bell, Smartphone, LogOut } from 'lucide-react';
import { SchoolSettings, Employee } from '../types';
import { UserManagementAdmin } from './UserManagementAdmin';
import { playAlertChime } from '../utils/notificationService';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  settings: SchoolSettings;
  employees: Employee[];
  onSaveSettings: (newSettings: SchoolSettings) => void;
  onResetData: () => void;
  onExportBackup: () => void;
  onRestoreBackup: (importedData: any) => boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  employees,
  onSaveSettings,
  onResetData,
  onExportBackup,
  onRestoreBackup,
  onClose,
}) => {
  const [formData, setFormData] = useState<SchoolSettings>({ ...settings });
  const [restoreSuccessMsg, setRestoreSuccessMsg] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [restoreConfirmData, setRestoreConfirmData] = useState<{parsed: any, msg: string} | null>(null);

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
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto text-right">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
            <School className="w-5 h-5 text-emerald-600" />
            <span>إعدادات النظام والمدرسة</span>
          </h3>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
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
                <label className="font-bold text-slate-800 text-xs block">شعار المدرسة / المنصة الخاص 🖼️</label>
                <span className="text-[11px] text-slate-500 block">رفع صورة الشعار لتظهر في الهيدر والتقارير المطبوعة</span>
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
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      if (event.target?.result) {
                        setFormData({ ...formData, logoUrl: event.target.result as string });
                      }
                    };
                    reader.readAsDataURL(file);
                  }
                }}
              />
            </label>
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1 flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600" />
                وقت بداية الطابور *
              </label>
              <input
                type="time"
                required
                value={formData.morningStartTime}
                onChange={e => setFormData({ ...formData, morningStartTime: e.target.value })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">فترة سماح التأخير (دقائق) *</label>
              <input
                type="number"
                min="0"
                required
                value={formData.lateGracePeriodMinutes}
                onChange={e => setFormData({ ...formData, lateGracePeriodMinutes: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500 font-mono"
              />
            </div>
          </div>

          {/* وقت الانصراف الرسمي */}
          <div className="p-3.5 bg-purple-50/60 rounded-xl border border-purple-200/80 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-purple-950 mb-1 text-xs flex items-center gap-1.5">
                  <LogOut className="w-4 h-4 text-purple-600" />
                  وقت الانصراف الرسمي المعتمد *
                </label>
                <input
                  type="time"
                  required
                  value={formData.officialCheckoutTime || formData.departureTime || '13:30'}
                  onChange={e => setFormData({ 
                    ...formData, 
                    officialCheckoutTime: e.target.value, 
                    departureTime: e.target.value 
                  })}
                  className="w-full p-2 bg-white border border-purple-200 rounded-lg focus:outline-none focus:border-purple-500 font-mono font-bold text-purple-900"
                />
              </div>

              <div>
                <label className="block font-bold text-purple-950 mb-1 text-xs">
                  فترة سماح الانصراف المبكر (دقائق)
                </label>
                <input
                  type="number"
                  min="0"
                  max="60"
                  value={formData.earlyCheckoutGracePeriodMinutes ?? 0}
                  onChange={e => setFormData({ ...formData, earlyCheckoutGracePeriodMinutes: Number(e.target.value) })}
                  className="w-full p-2 bg-white border border-purple-200 rounded-lg focus:outline-none focus:border-purple-500 font-mono"
                  placeholder="0"
                />
              </div>
            </div>

            {/* أوقات انصراف شائعة للاختيار السريع */}
            <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-purple-200/60">
              <span className="text-[11px] text-purple-800 font-medium ml-1">تحديد سريع:</span>
              {['12:30', '13:00', '13:15', '13:30', '13:45', '14:00'].map(timePreset => {
                const isSelected = (formData.officialCheckoutTime || formData.departureTime || '13:30') === timePreset;
                return (
                  <button
                    key={timePreset}
                    type="button"
                    onClick={() => setFormData({ 
                      ...formData, 
                      officialCheckoutTime: timePreset, 
                      departureTime: timePreset 
                    })}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                      isSelected 
                        ? 'bg-purple-700 text-white shadow-2xs' 
                        : 'bg-white text-purple-800 border border-purple-200 hover:bg-purple-100/70'
                    }`}
                  >
                    {timePreset}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-purple-700">
              يُستخدم هذا الوقت كقيمة افتراضية ورسمية لتوثيق انصراف الموظفين والحصص، ورصد حالات عدم توثيق الانصراف.
            </p>
          </div>
          
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">عدد الحصص اليومية *</label>
              <input
                type="number"
                min="1"
                max="10"
                required
                value={formData.periodsCount}
                onChange={e => setFormData({ ...formData, periodsCount: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">مدة الحصة (دقائق) *</label>
              <input
                type="number"
                min="30"
                max="90"
                required
                value={formData.periodDurationMinutes}
                onChange={e => setFormData({ ...formData, periodDurationMinutes: Number(e.target.value) })}
                className="w-full p-2 border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-500"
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
              
              <label className="px-3 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-2xs transition-colors">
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
        <UserManagementAdmin employees={employees} />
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
    </>
  );
};
