import { TimetableSlot, SupervisionDuty, SchoolSettings, DayOfWeek } from '../types';
import { getTodayDayName, isSchoolDay } from './vacantAlerts';
import { DAY_LABELS, SHIFT_LABELS } from './helpers';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface ScheduleEventAlert {
  id: string;
  type: 'period' | 'duty';
  title: string;
  body: string;
  timeStr: string; // "07:15"
  day: DayOfWeek;
  employeeId?: string;
  employeeName?: string;
  startTime: Date;
}

export function getBrowserNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as NotificationPermissionState;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  try {
    const permission = await Notification.requestPermission();
    return permission as NotificationPermissionState;
  } catch (err) {
    console.error('Error requesting notification permission:', err);
    return getBrowserNotificationPermission();
  }
}

// Calculate approximate start time for periods (Period 1 to 7)
export function getPeriodStartTime(periodNumber: number, morningStartTime: string = "07:00", periodDuration: number = 45): string {
  const [startH, startM] = morningStartTime.split(':').map(Number);
  const baseMinutes = startH * 60 + startM;
  
  // Account for morning assembly (15 mins) + periods + 20 min recess after period 3
  let offset = 15; // Assembly duration
  for (let p = 1; p < periodNumber; p++) {
    offset += periodDuration;
    if (p === 3) offset += 20; // First Recess
    if (p === 5) offset += 15; // Second Recess
  }

  const totalMinutes = baseMinutes + offset;
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;

  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function getDutyStartTime(shiftType: string, morningStartTime: string = "07:00"): string {
  const [startH, startM] = morningStartTime.split(':').map(Number);
  const baseMinutes = startH * 60 + startM;

  switch (shiftType) {
    case 'morning_assembly':
      // 30 mins before morning start
      const assemblyMins = Math.max(0, baseMinutes - 30);
      return `${String(Math.floor(assemblyMins / 60)).padStart(2, '0')}:${String(assemblyMins % 60).padStart(2, '0')}`;
    case 'first_recess':
      // After 3rd period (07:15 + 15m assembly + 3*45m = 09:45)
      const recess1Mins = baseMinutes + 15 + (3 * 45);
      return `${String(Math.floor(recess1Mins / 60)).padStart(2, '0')}:${String(recess1Mins % 60).padStart(2, '0')}`;
    case 'second_recess':
      // After 5th period
      const recess2Mins = baseMinutes + 15 + (5 * 45) + 20;
      return `${String(Math.floor(recess2Mins / 60)).padStart(2, '0')}:${String(recess2Mins % 60).padStart(2, '0')}`;
    case 'dismissal':
      // End of school day (7 periods)
      const endMins = baseMinutes + 15 + (7 * 45) + 35;
      return `${String(Math.floor(endMins / 60)).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}`;
    default:
      return morningStartTime;
  }
}

export function notifySupervisorIfAbsentTeacherHasClasses(
  record: { employeeId: string; employeeName: string; status: string; date: string },
  timetableSlots: TimetableSlot[],
  soundEnabled: boolean = true,
  onNotify?: (title: string, body: string) => void
): boolean {
  if (record.status !== 'absent') return false;
  if (!isSchoolDay(record.date)) return false; // لا حصص في الجمعة والسبت

  const dayName = getTodayDayName(record.date);
  const teacherSlots = timetableSlots.filter(
    s => s.employeeId === record.employeeId && s.day === dayName
  );

  if (teacherSlots.length > 0) {
    const classNames = Array.from(new Set(teacherSlots.map(s => s.className))).join('، ');
    const title = `🚨 تنبيه عاجل للمشرفين: غياب معلم لديه حصص`;
    const body = `تم تسجيل المعلم (${record.employeeName}) كـ "غائب" بتاريخ ${record.date}، ولديه (${teacherSlots.length}) حصص مجدولة اليوم (${classNames}) بحاجة إلى معلم بديل.`;

    sendNotification(title, body, undefined, soundEnabled);
    if (onNotify) {
      onNotify(title, body);
    }
    return true;
  }
  return false;
}

export function notifySubstituteAssignmentChange(
  action: 'assign' | 'unassign' | 'update',
  substituteName: string,
  periodNumber: number,
  className: string,
  absentTeacherName?: string,
  soundEnabled: boolean = true,
  onNotify?: (title: string, body: string) => void
): boolean {
  let title = '';
  let body = '';

  if (action === 'assign') {
    title = `🔔 إشعار متصفح: تكليف حصة انتظار (الحصة ${periodNumber})`;
    body = `تم تكليف المعلم/ة (${substituteName}) بتغطية الحصة (${periodNumber}) للفصل (${className}) ${absentTeacherName ? `بدلاً من (${absentTeacherName})` : ''}.`;
  } else if (action === 'unassign') {
    title = `⚠️ إشعار متصفح: إلغاء تكليف بديل (الحصة ${periodNumber})`;
    body = `تم إلغاء تكليف المعلم البديل (${substituteName}) للحصة (${periodNumber}) للفصل (${className}). أصبحت الحصة شاغرة.`;
  } else {
    title = `🔄 إشعار متصفح: تحديث حالة حصة الانتظار (الحصة ${periodNumber})`;
    body = `تغيرت حالة حصة الانتظار (${periodNumber}) للفصل (${className}) للمعلم البديل (${substituteName}).`;
  }

  const success = sendNotification(title, body, undefined, soundEnabled);
  if (onNotify) {
    onNotify(title, body);
  }
  return success;
}

export function sendNotification(
  title: string, 
  body: string, 
  iconUrl?: string, 
  soundEnabled: boolean = true
): boolean {
  // Play subtle web audio chime if sound is enabled
  if (soundEnabled) {
    playAlertChime();
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const n = new Notification(title, {
        body,
        icon: iconUrl || '/icon.png',
        dir: 'rtl',
        lang: 'ar',
        tag: `school-notify-${Date.now()}`,
      });
      n.onclick = () => {
        window.focus();
      };
      return true;
    } catch (e) {
      console.warn('Browser Notification construction failed (likely iframe restriction):', e);
      return false;
    }
  }
  return false;
}

export function playAlertChime() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();

    if (ctx.state === 'suspended') {
      ctx.resume();
    }

    const now = ctx.currentTime;

    // First tone: E5 (~659.25Hz) - gentle chime start
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.0005, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.35);

    // Second tone: A5 (~880.00Hz) - soft chime harmonic
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.12);
    gain2.gain.setValueAtTime(0.12, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.0005, now + 0.5);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.5);
  } catch (err) {
    // Ignore audio autoplay restrictions gracefully
  }
}
