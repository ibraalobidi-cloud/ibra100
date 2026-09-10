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

export function getTodayDayName(dateStr?: string): DayOfWeek {
  const d = dateStr ? new Date(dateStr) : new Date();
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
  dateStr: string = new Date().toISOString().split('T')[0]
): UncoveredPeriodAlert[] {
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
  const assignedSubKeys = new Set(
    substituteAssignments
      .filter(s => s.date === dateStr)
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
