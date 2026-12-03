import { Employee, MorningAttendanceRecord } from '../types';

/** تاريخ اليوم بالتوقيت المحلي بصيغة YYYY-MM-DD */
export const getLocalDateISO = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/** الموظفون المسجل عليهم تأخير (بدون عذر) في تاريخ محدد */
export const getLateEmployeesOnDate = (
  employees: Employee[],
  records: MorningAttendanceRecord[],
  date: string
): Employee[] => {
  const lateIds = new Set(
    records
      .filter(r => r.date === date && (r.status === 'late' || (r.status === 'no_checkout' && (r.delayMinutes || 0) > 0)))
      .map(r => r.employeeId)
  );
  return employees.filter(e => lateIds.has(e.id));
};

/**
 * يفتح تطبيق الرسائل في الجهاز بالأرقام والنص جاهزين.
 * آيفون يحتاج صيغة مختلفة لإرسال رسالة واحدة لعدة أرقام.
 */
export const openSmsComposer = (phones: string[], body: string) => {
  const clean = phones.map(p => p.replace(/[^\d+]/g, '')).filter(Boolean);
  if (clean.length === 0) return;
  const text = encodeURIComponent(body);
  const ua = navigator.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  if (isIOS) {
    window.location.href = clean.length > 1
      ? `sms:/open?addresses=${clean.join(',')}&body=${text}`
      : `sms:${clean[0]}&body=${text}`;
  } else {
    window.location.href = `sms:${clean.join(',')}?body=${text}`;
  }
};

export const buildLateTodaySmsBody = (dateLabel: string, schoolName?: string) =>
  `نود إشعاركم بتسجيل تأخير صباحي عليكم بتاريخ ${dateLabel}، ونأمل الالتزام بموعد الحضور. ${schoolName ? 'إدارة ' + schoolName : 'إدارة المدرسة'}`;
