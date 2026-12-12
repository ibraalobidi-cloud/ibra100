import { useState, useEffect } from 'react';
import { 
  Bell, BellOff, CheckCircle2, AlertTriangle, ShieldCheck, 
  Clock, Volume2, User, Filter, Sparkles, X, Play, Info, Settings2 
} from 'lucide-react';
import { 
  getBrowserNotificationPermission, 
  requestBrowserNotificationPermission, 
  sendNotification, 
  NotificationPermissionState,
  getPeriodStartTime,
  getDutyStartTime
} from '../utils/notificationService';
import { Employee, TimetableSlot, SupervisionDuty, SchoolSettings } from '../types';
import { DAY_LABELS, SHIFT_LABELS } from '../utils/helpers';
import { getTodayDayName } from '../utils/vacantAlerts';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  supervisionDuties: SupervisionDuty[];
  settings: SchoolSettings;
  selectedNotificationEmployeeId: string;
  onSelectNotificationEmployeeId: (id: string) => void;
  leadTimeMinutes: number;
  onSetLeadTimeMinutes: (mins: number) => void;
  notificationsMasterEnabled?: boolean;
  onToggleNotificationsMaster?: (enabled: boolean) => void;
  enableCalendarEventAlerts?: boolean;
  onToggleCalendarEventAlerts?: (enabled: boolean) => void;
  enable15MinAdvanceAlert?: boolean;
  onToggle15MinAdvanceAlert?: (enabled: boolean) => void;
  enable30MinDutyAlert?: boolean;
  onToggle30MinDutyAlert?: (enabled: boolean) => void;
  onSimulate30MinDutyAlert?: () => void;
  enableVacant10MinEmailAlert?: boolean;
  onToggleVacant10MinEmailAlert?: (enabled: boolean) => void;
  enableSubstituteBrowserNotifications?: boolean;
  onToggleSubstituteBrowserNotifications?: (enabled: boolean) => void;
  onSimulateSubstituteBrowserNotification?: () => void;
  onOpenEmailAlertsModal?: () => void;
  vacantEmailAlertsCount?: number;
  notificationHistory: { id: string; title: string; body: string; time: string; type: 'period' | 'duty' | 'system' }[];
  onAddNotificationHistory: (item: { title: string; body: string; type: 'period' | 'duty' | 'system' }) => void;
}

export const NotificationCenterModal = ({
  isOpen,
  onClose,
  employees,
  timetableSlots,
  supervisionDuties,
  settings,
  selectedNotificationEmployeeId,
  onSelectNotificationEmployeeId,
  leadTimeMinutes,
  onSetLeadTimeMinutes,
  notificationsMasterEnabled = false,
  onToggleNotificationsMaster,
  enableCalendarEventAlerts = false,
  onToggleCalendarEventAlerts,
  enable15MinAdvanceAlert = true,
  onToggle15MinAdvanceAlert,
  enable30MinDutyAlert = true,
  onToggle30MinDutyAlert,
  onSimulate30MinDutyAlert,
  enableVacant10MinEmailAlert = true,
  onToggleVacant10MinEmailAlert,
  enableSubstituteBrowserNotifications = true,
  onToggleSubstituteBrowserNotifications,
  onSimulateSubstituteBrowserNotification,
  onOpenEmailAlertsModal,
  vacantEmailAlertsCount = 0,
  notificationHistory,
  onAddNotificationHistory,
}: NotificationCenterModalProps) => {
  const [permissionState, setPermissionState] = useState<NotificationPermissionState>('default');
  const [testStatusMessage, setTestStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setPermissionState(getBrowserNotificationPermission());
  }, [isOpen]);

  if (!isOpen) return null;

  const handleEnablePermission = async () => {
    const res = await requestBrowserNotificationPermission();
    setPermissionState(res);
    if (res === 'granted') {
      sendNotification(
        'تم تفعيل الإشعارات بنجاح! 🔔', 
        'ستتلقى تنبيهات المتصفح للحصص والمناوبات القادمة في الوقت المحدد.',
        undefined,
        settings.enableSoundNotifications !== false
      );
      onAddNotificationHistory({
        title: 'تفعيل إشعارات المتصفح',
        body: 'تم منح الإذن بنجاح وإعادة تشغيل التنبيهات المدرسية.',
        type: 'system',
      });
    } else if (res === 'denied') {
      alert('إذن الإشعارات مَحظور من إعدادات المتصفح. يرجى سماح الإشعارات لهذا الموقع من شريط عنوان المتصفح.');
    }
  };

  const handleTestNotification = () => {
    const title = '🔔 إشعار تجريبي: الحصة 3 (الصف الأول متوسط)';
    const body = 'تبدأ الحصة بعد 5 دقائق في قاعة العلوم. يرجى التوجه للفصل.';
    const success = sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

    onAddNotificationHistory({
      title: 'اختبار إشعار المتصفح',
      body,
      type: 'period',
    });

    if (success) {
      setTestStatusMessage('تم إرسال إشعار المتصفح بنجاح! تفقد أعلى الشاشة أو مركز إشعارات النظام.');
    } else {
      setTestStatusMessage('تم تشغيل التنبيه الصوتي والتنبيه المرئي داخل التطبيق (قد يحظر إطار المعاينة الإشعارات المنبثقة الخارجيّة).');
    }

    setTimeout(() => setTestStatusMessage(null), 5000);
  };

  const todayDay = getTodayDayName();
  const targetEmployee = employees.find(e => e.id === selectedNotificationEmployeeId);

  // Get today's upcoming schedule
  const todaySlots = timetableSlots
    .filter(s => s.day === todayDay && (selectedNotificationEmployeeId === 'all' || s.employeeId === selectedNotificationEmployeeId))
    .map(s => ({
      ...s,
      startTimeStr: getPeriodStartTime(s.periodNumber, settings.morningStartTime, settings.periodDurationMinutes),
    }));

  const todayDuties = supervisionDuties
    .filter(d => d.day === todayDay && (selectedNotificationEmployeeId === 'all' || d.assignedEmployees.some(ae => ae.employeeId === selectedNotificationEmployeeId)))
    .map(d => ({
      ...d,
      startTimeStr: getDutyStartTime(d.shiftType, settings.morningStartTime),
    }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto animate-fade-in print:hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl overflow-hidden text-right">
        {/* Header */}
        <div className="bg-gradient-to-l from-emerald-800 to-emerald-950 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute left-5 top-5 p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
            id="close-notifications-modal"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shadow-inner">
              <Bell className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold tracking-tight">إعدادات ومركز إشعارات المتصفح</h3>
              <p className="text-xs text-slate-300 mt-0.5">
                تنبيهات فورية ومباشرة لمواعيد الحصص والمناوبات الإشرافية القادمة للمعلمين والموظفين.
              </p>
            </div>
          </div>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto scrollbar-thin">
          {/* Permission Card Banner */}
          <div className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all ${
            permissionState === 'granted'
              ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/80 text-emerald-950 dark:text-emerald-200'
              : permissionState === 'denied'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-900 dark:text-rose-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900 text-amber-900 dark:text-amber-200'
          }`}>
            <div className="flex items-start gap-3">
              {permissionState === 'granted' ? (
                <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : permissionState === 'denied' ? (
                <BellOff className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              )}
              <div>
                <h4 className="font-extrabold text-sm">
                  حالة إشعارات المتصفح: {
                    permissionState === 'granted' ? 'مُمكّنة ومُفعلّة (Granted)' :
                    permissionState === 'denied' ? 'مَحظورة (Denied)' :
                    'تتطلب الموافقة (Default)'
                  }
                </h4>
                <p className="text-xs opacity-90 mt-1 font-medium">
                  {permissionState === 'granted' && 'ستصلك التنبيهات المنبثقة من المتصفح مباشرة عند حلول موعد الحصة أو المناوبة.'}
                  {permissionState === 'denied' && 'الإشعارات محظورة في المتصفح. يمكنك استخدام التنبيهات الصوتية والمرئية داخل التطبيق.'}
                  {permissionState === 'default' && 'اضغط على زر التفعيل أدناه لمنح المتصفح صلاحية إظهار الإشعارات المنبثقة.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {permissionState !== 'granted' && (
                <button
                  onClick={handleEnablePermission}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-md transition-all active:scale-95"
                  id="enable-browser-notifications-btn"
                >
                  <Bell className="w-4 h-4" />
                  <span>تفعيل الإشعارات الآن</span>
                </button>
              )}

              <button
                onClick={handleTestNotification}
                className="px-3 py-2 bg-emerald-700 dark:bg-emerald-700 hover:bg-emerald-800 dark:hover:bg-emerald-600 text-white dark:text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs"
                id="test-notification-btn"
              >
                <Play className="w-3.5 h-3.5" />
                <span>إرسال إشعار تجريبي</span>
              </button>
            </div>
          </div>

          {testStatusMessage && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs rounded-xl font-bold flex items-center gap-2 animate-fade-in">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{testStatusMessage}</span>
            </div>
          )}

          {/* Master switch: nothing is sent on this device unless it is on */}
          {onToggleNotificationsMaster && (
            <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${notificationsMasterEnabled ? 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800' : 'bg-slate-100 border-slate-300 dark:bg-slate-800 dark:border-slate-700'}`}>
              <div className="flex items-start gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${notificationsMasterEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                  {notificationsMasterEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                </div>
                <div>
                  <h5 className="font-black text-slate-900 dark:text-slate-100 text-sm">
                    {notificationsMasterEnabled ? 'التنبيهات مفعّلة على هذا الجهاز' : 'كل التنبيهات موقوفة على هذا الجهاز'}
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    المفتاح الرئيسي: عند إيقافه لا يُرسَل أي تنبيه تلقائي، مهما كانت الخيارات أدناه. الإعداد خاص بهذا المتصفح.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0" title={notificationsMasterEnabled ? 'إيقاف كل التنبيهات' : 'تفعيل التنبيهات'}>
                <input
                  type="checkbox"
                  checked={notificationsMasterEnabled}
                  onChange={e => onToggleNotificationsMaster(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-300 rounded-full peer dark:bg-slate-600 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          )}

          {/* Preferences Settings */}
          <div className={`bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-4 transition-opacity ${notificationsMasterEnabled ? '' : 'opacity-50'}`}>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <Settings2 className="w-4 h-4 text-emerald-600" />
              <span>خيارات وتخصيص التنبيه المباشر</span>
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              {/* Filter By Employee */}
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1.5">
                  تحديد الموظف المستهدف للتنبيه:
                </label>
                <select
                  value={selectedNotificationEmployeeId}
                  onChange={e => onSelectNotificationEmployeeId(e.target.value)}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="all">جميع المعلمين والموظفين (تنبيهات المدرسة ككل)</option>
                  {employees.map((emp, idx) => (
                    <option key={`${emp.id}-${idx}`} value={emp.id}>
                      {emp.name} ({emp.subject})
                    </option>
                  ))}
                </select>
              </div>

              {/* Lead Time Selector */}
              <div>
                <label className="block text-slate-600 dark:text-slate-300 font-bold mb-1.5">
                  وقت التنبيه المسبق قبل الموعد:
                </label>
                <select
                  value={leadTimeMinutes}
                  onChange={e => onSetLeadTimeMinutes(Number(e.target.value))}
                  className="w-full p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value={-1}>بدون تنبيه لبداية الحصص والمناوبات</option>
                  <option value={0}>عند وقت الحصة تماماً (0 دقيقة)</option>
                  <option value={3}>قبل الموعد بـ 3 دقائق</option>
                  <option value={5}>قبل الموعد بـ 5 دقائق (موصى به)</option>
                  <option value={10}>قبل الموعد بـ 10 دقائق</option>
                  <option value={15}>قبل الموعد بـ 15 دقيقة (تنبيه مبكر)</option>
                </select>
              </div>
            </div>

            {/* School calendar events (off by default, shown once per day) */}
            {onToggleCalendarEventAlerts && (
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-800 flex items-center justify-center shrink-0">
                    <Info className="w-4 h-4" />
                  </div>
                  <div>
                    <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                      تنبيهات أحداث التقويم المدرسي
                    </h5>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      تذكير بالأحداث المجدولة لليوم (مثل ورش العمل)، يظهر مرة واحدة فقط في اليوم.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={enableCalendarEventAlerts}
                    onChange={e => onToggleCalendarEventAlerts(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-sky-600"></div>
                </label>
              </div>
            )}

            {/* Dedicated 15-Minute Advance System Notification Card */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    تنبيهات النظام المسبقة للمعلمين (قبل الحصة بـ 15 دقيقة)
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    إرسال إشعار نظام مسبق (Browser Notification API) للمعلم قبل بداية حصته المجدولة بـ 15 دقيقة للاستعداد المبكر.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onToggle15MinAdvanceAlert && (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enable15MinAdvanceAlert}
                      onChange={e => onToggle15MinAdvanceAlert(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
                  </label>
                )}
              </div>
            </div>

            {/* Dedicated 30-Minute Supervision Duty Advance System Notification Card */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50/50 dark:bg-amber-950/20 p-3 rounded-2xl border border-amber-200/60 dark:border-amber-900/40">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950 text-amber-600 dark:text-amber-400 border border-amber-300 dark:border-amber-800 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    تذكير المناوبة الإشرافية المخصص (قبل 30 دقيقة من الموعد)
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    إرسال إشعار نظام وتنبيه مخصص للمعلم المناوب قبل موعد مناوبته الإشرافية بـ 30 دقيقة لضمان تواجده في الموقع المخصص.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onSimulate30MinDutyAlert && (
                  <button
                    onClick={onSimulate30MinDutyAlert}
                    className="px-2.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] rounded-xl flex items-center gap-1 transition-colors shadow-2xs"
                    title="تجربة إرسال تذكير المناوبة المخصص بـ 30 دقيقة"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تجربة الإشعار (30د)</span>
                  </button>
                )}

                {onToggle30MinDutyAlert && (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enable30MinDutyAlert}
                      onChange={e => onToggle30MinDutyAlert(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-amber-600"></div>
                  </label>
                )}
              </div>
            </div>

            {/* Dedicated Vacant Period 10-Minute Admin Alert (Email-like) Card */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-rose-50/40 dark:bg-rose-950/20 p-3 rounded-2xl border border-rose-200/60 dark:border-rose-900/40">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 border border-rose-300 dark:border-rose-800 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                      إشعارات الإيميل الداخلي للمدير (عند مرور 10 دقائق على الحصص الشاغرة)
                    </h5>
                    {vacantEmailAlertsCount > 0 && (
                      <span className="px-1.5 py-0.5 bg-rose-600 text-white font-black text-[10px] rounded-md">
                        {vacantEmailAlertsCount} رسالة
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    إرسال تنبيه نظام نمط بريد إلكتروني عاجل لإدارة المدرسة عند مرور 10 دقائق من بدء الحصة الشاغرة دون إسناد بديل.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onOpenEmailAlertsModal && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenEmailAlertsModal();
                    }}
                    className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] rounded-lg transition-colors flex items-center gap-1 shadow-xs"
                  >
                    <span>فتح صندوق البريد</span>
                  </button>
                )}

                {onToggleVacant10MinEmailAlert && (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableVacant10MinEmailAlert}
                      onChange={e => onToggleVacant10MinEmailAlert(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-rose-600"></div>
                  </label>
                )}
              </div>
            </div>
            
            {/* Substitute Browser Notification Alert Card */}
            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/40 dark:bg-indigo-950/20 p-3 rounded-2xl border border-indigo-200/60 dark:border-indigo-900/40">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 border border-indigo-300 dark:border-indigo-800 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                    إشعارات متصفح الويب لتغييرات حصص الانتظار
                  </h5>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    إرسال تنبيه متصفح منبثق عند تكليف معلم بحصة انتظار أو إلغاء تكليفه، لضمان علم الإدارة الفوري بالتغييرات.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {onSimulateSubstituteBrowserNotification && (
                  <button
                    onClick={onSimulateSubstituteBrowserNotification}
                    className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] rounded-xl flex items-center gap-1 transition-colors shadow-2xs"
                    title="تجربة إرسال إشعار متصفح لحصة انتظار"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تجربة الإشعار</span>
                  </button>
                )}

                {onToggleSubstituteBrowserNotifications && (
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableSubstituteBrowserNotifications}
                      onChange={e => onToggleSubstituteBrowserNotifications(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all dark:border-slate-600 peer-checked:bg-indigo-600"></div>
                  </label>
                )}
              </div>
            </div>
          </div>

          {/* Today's Scheduled Slots Overview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>الجدول الزمني المبرمج للتنبيه لليوم ({DAY_LABELS[todayDay]})</span>
              </h4>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {targetEmployee ? `الموظف: ${targetEmployee.name}` : 'كافة الموظفين'}
              </span>
            </div>

            <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {todaySlots.length === 0 && todayDuties.length === 0 ? (
                <div className="p-4 text-center bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  لا توجد حصص أو مهام إشرافية مجدولة لليوم للحساب المحدد.
                </div>
              ) : (
                <>
                  {todaySlots.map((slot, idx) => (
                    <div key={`slot-${slot.id}-${idx}`} className="p-2.5 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-emerald-600 text-white font-extrabold rounded text-[10px]">
                          حصة {slot.periodNumber}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">{slot.subject} ({slot.className})</span>
                        <span className="text-slate-500 text-[11px]">• {slot.employeeName}</span>
                      </div>
                      <span className="font-mono font-bold text-emerald-800 dark:text-emerald-300 dir-ltr">
                        {slot.startTimeStr}
                      </span>
                    </div>
                  ))}

                  {todayDuties.map((duty, idx) => (
                    <div key={`duty-${duty.id}-${idx}`} className="p-2.5 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 rounded-xl flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 bg-amber-600 text-white font-extrabold rounded text-[10px]">
                          مناوبة
                        </span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">{SHIFT_LABELS[duty.shiftType]}</span>
                        <span className="text-slate-500 text-[11px]">الموقع: {duty.zone}</span>
                      </div>
                      <span className="font-mono font-bold text-amber-800 dark:text-amber-300 dir-ltr">
                        {duty.startTimeStr}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* History Log */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
              سجل التنبيهات الصادرة حديثاً ({notificationHistory.length})
            </h4>

            {notificationHistory.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-2">لم تصدر أي تنبيهات بعد.</p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {notificationHistory.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700/60 text-xs flex justify-between items-center">
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white block">{item.title}</span>
                      <span className="text-slate-500 dark:text-slate-400 text-[11px]">{item.body}</span>
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0 mr-2">{item.time}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-100 dark:bg-slate-800/80 p-4 px-6 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            * يعمل فاحص التنبيهات في الخلفية طالما التطبيق مفتوح في الصفحة.
          </p>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-emerald-700 dark:bg-emerald-700 text-white dark:text-white font-bold text-xs rounded-xl hover:opacity-90 transition-opacity"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
