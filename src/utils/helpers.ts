import { TimetableSlot, MorningAttendanceRecord, AttendanceStatus, DelayReasonCategory, EmployeeRole } from '../types';

export const DAYS_MAP: Record<string, { ar: string; short: string }> = {
  Sunday: { ar: 'الأحد', short: 'أحد' },
  Monday: { ar: 'الإثنين', short: 'إثنين' },
  Tuesday: { ar: 'الثلاثاء', short: 'ثلاثاء' },
  Wednesday: { ar: 'الأربعاء', short: 'أربعاء' },
  Thursday: { ar: 'الخميس', short: 'خميس' },
};

export const DAY_LABELS: Record<string, string> = {
  Sunday: 'الأحد',
  Monday: 'الإثنين',
  Tuesday: 'الثلاثاء',
  Wednesday: 'الأربعاء',
  Thursday: 'الخميس',
};

export const SHIFT_LABELS: Record<string, string> = {
  morning_assembly: 'طابور الصباح والحراسة',
  first_recess: 'الفسحة الأولى',
  second_recess: 'الفسحة الثانية',
  dismissal: 'الانصراف وتأمين الطلاب',
  general_corridors: 'إشراف الممرات العامة',
  daily_admin_supervision: 'الإشراف اليومي (إداريين)',
};

export const ROLE_LABELS: Record<string, string> = {
  teacher_m: 'معلم',
  teacher_f: 'معلمة',
  admin_m: 'إداري',
  admin_f: 'إدارية',
  teacher: 'معلم',
  admin: 'إداري',
  supervisor: 'معلم',
  technician: 'إداري',
  principal: 'إداري',
};

export function isTeacherRole(role: string): boolean {
  return role === 'teacher_m' || role === 'teacher_f' || role === 'teacher' || role === 'supervisor';
}

export const REASON_LABELS: Record<DelayReasonCategory, string> = {
  traffic: 'ازدحام مروري',
  health: 'ظرف صحي / عيادة',
  family: 'ظرف عائلي',
  official_permission: 'استئذان رسمي',
  weather: 'الأحوال الجوية',
  other: 'سبب آخر',
};

export const STATUS_LABELS: Record<AttendanceStatus, { label: string; bg: string; text: string; border: string }> = {
  on_time: { label: 'حضور منتظم', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  late: { label: 'تأخير صباحي', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
  excused: { label: 'تأخير بعذر', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  absent: { label: 'غياب', bg: 'bg-rose-50', text: 'text-rose-700', border: 'border-rose-200' },
  no_checkout: { label: 'عدم تسجيل انصراف', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
};

export function calculateDelayMinutes(arrivalTime: string, scheduledTime: string): number {
  if (!arrivalTime || !scheduledTime) return 0;
  const [arrHours, arrMins] = arrivalTime.split(':').map(Number);
  const [schHours, schMins] = scheduledTime.split(':').map(Number);
  
  const arrTotal = arrHours * 60 + arrMins;
  const schTotal = schHours * 60 + schMins;
  
  const diff = arrTotal - schTotal;
  return diff > 0 ? diff : 0;
}

export function formatMinutes(minutes: number): string {
  if (minutes <= 0) return 'لا يوجد تأخير';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} دقيقة`;
  if (mins === 0) return `${hrs} ساعة`;
  return `${hrs} ساعة و ${mins} دقيقة`;
}

export function checkScheduleConflict(
  slots: TimetableSlot[],
  newSlot: Omit<TimetableSlot, 'id'>,
  currentSlotId?: string
): { hasConflict: boolean; message?: string } {
  const conflictingTeacherSlot = slots.find(
    s => s.id !== currentSlotId &&
         s.day === newSlot.day &&
         s.periodNumber === newSlot.periodNumber &&
         s.employeeId === newSlot.employeeId
  );

  if (conflictingTeacherSlot) {
    return {
      hasConflict: true,
      message: `المعلم (${newSlot.employeeName}) مكلف بالفعل بحصة في هذا التوقيت (${conflictingTeacherSlot.className})!`
    };
  }

  const conflictingClassSlot = slots.find(
    s => s.id !== currentSlotId &&
         s.day === newSlot.day &&
         s.periodNumber === newSlot.periodNumber &&
         s.classId === newSlot.classId
  );

  if (conflictingClassSlot) {
    return {
      hasConflict: true,
      message: `الفصل (${newSlot.className}) لديه مادة أخرى (${conflictingClassSlot.subject}) في هذه الحصة!`
    };
  }

  return { hasConflict: false };
}

export function exportToCSV(filename: string, rows: object[]) {
  if (!rows || !rows.length) return;
  const separator = ',';
  const keys = Object.keys(rows[0]);
  const csvContent =
    '\uFEFF' + // UTF-8 BOM for Arabic support in Excel
    keys.join(separator) +
    '\n' +
    rows
      .map(row => {
        return keys
          .map(k => {
            const rawVal = (row as Record<string, unknown>)[k];
            let cellStr = rawVal === null || rawVal === undefined ? '' : String(rawVal);
            cellStr = cellStr.replace(/"/g, '""');
            if (cellStr.search(/("|,|\n)/g) >= 0) {
              cellStr = `"${cellStr}"`;
            }
            return cellStr;
          })
          .join(separator);
      })
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  if (link.download !== undefined) {
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}

export const getHijriDate = (date: Date | string | number): string => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const formatted = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(d);
  return formatted.replace(/\s*هـ\s*$/g, '').trim();
};

export const getDualDateString = (date: Date | string | number): string => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const gregorian = new Intl.DateTimeFormat('ar-SA', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric'
  }).format(d);
  const hijri = getHijriDate(d);
  return `${hijri} هـ (${gregorian} م)`;
};

export const getDualDateStringWithDay = (date: Date | string | number): string => {
  const d = new Date(date);
  if (isNaN(d.getTime())) return '';
  const dayName = new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(d);
  return `${dayName}، ${getDualDateString(d)}`;
};
