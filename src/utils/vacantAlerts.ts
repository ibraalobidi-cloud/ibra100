import { TimetableSlot, SubstituteAssignment, MorningAttendanceRecord, Employee, DayOfWeek } from '../types';

export interface UncoveredPeriodAlert {
  id: string;
  day: DayOfWeek;
  periodNumber: number;
  classId: string;
  className: string;
  subject: string;
  absentTeacherId?: string;
  absentTeacherName?: string;
  reason: 'absent_teacher' | 'unassigned_slot';
  severity: 'high' | 'medium';
}

/** تاريخ اليوم بالتوقيت المحلي (YYYY-MM-DD) — toISOString يعطي تاريخ أمس بعد منتصف الليل بتوقيت الرياض */
export function localDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** يقرأ YYYY-MM-DD كتاريخ محلي (new Date('YYYY-MM-DD') يُقرأ بتوقيت غرينتش) */
export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : new Date(dateStr);
}

/** هل التاريخ يوم دراسي (الأحد - الخميس)؟ */
export function isSchoolDay(dateStr?: string): boolean {
  const d = dateStr ? parseLocalDate(dateStr) : new Date();
  return d.getDay() <= 4;
}

/** أول يوم دراسي ابتداءً من التاريخ المعطى (السبت/الجمعة → الأحد التالي) */
export function nextSchoolDateStr(d: Date = new Date()): string {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  while (x.getDay() > 4) x.setDate(x.getDate() + 1);
  return localDateStr(x);
}

export function getTodayDayName(dateStr?: string): DayOfWeek {
  const d = dateStr ? parseLocalDate(dateStr) : new Date();
  const days: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  const dayIndex = d.getDay();
  if (dayIndex >= 0 && dayIndex <= 4) return days[dayIndex];
  return 'Sunday';
}

export function detectUncoveredPeriods(
  timetableSlots: TimetableSlot[],
  substituteAssignments: SubstituteAssignment[],
  attendanceRecords: MorningAttendanceRecord[],
  employees: Employee[],
  dateStr: string = localDateStr()
): UncoveredPeriodAlert[] {
  // لا حصص في الجمعة والسبت (كانت تُعامل خطأً كيوم الأحد)
  if (!isSchoolDay(dateStr)) return [];
  const currentDay = getTodayDayName(dateStr);
  const alerts: UncoveredPeriodAlert[] = [];

  // 1. Check for absent teachers on this date who have timetable slots on this day
  const todaysAttendance = attendanceRecords.filter(r => r.date === dateStr);
  const absentTeacherIds = new Set(
    todaysAttendance
      .filter(r => r.status === 'absent')
      .map(r => r.employeeId)
  );

  // Get already assigned substitute slots for this date
  // (السجلات المؤقتة «بانتظار الإسناد» ليست تغطية فعلية، فلا تُخفي الحصة من التنبيه)
  const assignedSubKeys = new Set(
    substituteAssignments
      .filter(s => s.date === dateStr && !s.isPending && s.substituteTeacherId !== 'pending')
      .map(s => `${s.day}-${s.periodNumber}-${s.className}`)
  );

  // Find all slots belonging to absent teachers today that have NO substitute assigned yet
  timetableSlots.forEach(slot => {
    if (slot.day === currentDay) {
      const isAbsent = absentTeacherIds.has(slot.employeeId);
      const isSubstituted = assignedSubKeys.has(`${slot.day}-${slot.periodNumber}-${slot.className}`);

      if (isAbsent && !isSubstituted) {
        alerts.push({
          id: `alert-absent-${slot.id}-${dateStr}`,
          day: slot.day,
          periodNumber: slot.periodNumber,
          classId: slot.classId,
          className: slot.className,
          subject: slot.subject,
          absentTeacherId: slot.employeeId,
          absentTeacherName: slot.employeeName,
          reason: 'absent_teacher',
          severity: 'high',
        });
      }
    }
  });

  // 2. Check for timetable slots on this day that have no assigned teacher (empty slot)
  timetableSlots.forEach(slot => {
    if (slot.day === currentDay) {
      const isUnassigned = !slot.employeeId || slot.employeeName === 'شاغر' || slot.employeeName === 'بدون معلم';
      const isSubstituted = assignedSubKeys.has(`${slot.day}-${slot.periodNumber}-${slot.className}`);

      if (isUnassigned && !isSubstituted) {
        alerts.push({
          id: `alert-unassigned-${slot.id}-${dateStr}`,
          day: slot.day,
          periodNumber: slot.periodNumber,
          classId: slot.classId,
          className: slot.className,
          subject: slot.subject,
          reason: 'unassigned_slot',
          severity: 'medium',
        });
      }
    }
  });

  return alerts;
}
