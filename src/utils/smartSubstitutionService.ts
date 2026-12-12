import { 
  Employee, 
  TimetableSlot, 
  SubstituteAssignment, 
  DayOfWeek, 
  SupervisionDuty,
  MorningAttendanceRecord
} from '../types';
import { isTeacherRole, DAYS_MAP } from './helpers';
import { isSameSubject as subjectsMatch } from './subjects';
import { localDateStr } from './vacantAlerts';

/** المعلمون المسجلون غائبين في الحضور الصباحي لهذا التاريخ — لا يُكلَّفون بالاحتياط */
function absentTeacherIdsOn(dateStr: string, attendanceRecords: MorningAttendanceRecord[] = []): Set<string> {
  return new Set(attendanceRecords.filter(r => r.date === dateStr && r.status === 'absent').map(r => r.employeeId));
}

export interface TMessageDetails {
  periodNumber: number;
  className: string;
  absentTeacherName: string;
  substituteTeacherName: string;
  subject: string;
  date: string;
  dayAr: string;
  schoolName?: string;
  absenceReason?: string;
}

/**
 * Generates the official T-Format text message (رسالة نصية مكتوبة على شكل حرف T)
 * with the horizontal top bar and vertical stem highlighting:
 * - رقم الحصة (Period number)
 * - الفصل (Class)
 * - اسم المعلم الغائب (Absent teacher's name)
 */
export function generateTFormatTextMessage(details: TMessageDetails): string {
  const schoolHeader = details.schoolName ? `مدرسة: ${details.schoolName}` : 'إدارة المدرسة';
  
  return [
    `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `        إشعار تكليف بحصة انتظار      `,
    `━━━━━━━━━━┳━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `          ┃ ⏰ رقم الحصة     : الحصة (${details.periodNumber})`,
    `          ┃ 🏫 الفصل         : ${details.className}`,
    `          ┃ 👤 المعلم الغائب : ${details.absentTeacherName}`,
    `          ┃ 📚 المادة        : ${details.subject}`,
    `          ┃ 🗓️ اليوم والتاريخ : ${details.dayAr} (${details.date})`,
    `          ┃ 👨‍🏫 المعلم المكلف: أ. ${details.substituteTeacherName}`,
    `━━━━━━━━━━┻━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `📌 نأمل سرعة التواجد في الفصل مع بداية الحصة وضمان استقرار اليوم الدراسي.`,
    `شاكرين ومقدرين حسن تعاونكم،،`,
    `${schoolHeader}`,
  ].join('\n');
}

export interface TeacherSubstituteCredit {
  employeeId: string;
  employeeName: string;
  subject: string;
  phone?: string;
  weeklyTimetableLoad: number;
  todayTimetableLoad: number;
  totalSubstituteCredit: number; // Cumulative count
  todaySubstituteCredit: number; // Assigned today
  fairnessStatus: 'priority' | 'normal' | 'balanced' | 'high_quota';
  fairnessLabel: string;
  fairnessBadgeClass: string;
}

/**
 * Computes the substitute quota/credit for every teacher to ensure equal reserve distribution.
 */
export function calculateTeacherSubstituteCredits(
  employees: Employee[],
  substituteAssignments: SubstituteAssignment[],
  timetableSlots: TimetableSlot[],
  selectedDay?: DayOfWeek,
  selectedDate?: string
): TeacherSubstituteCredit[] {
  const teachers = employees.filter(e => isTeacherRole(e.role));
  const dateStr = selectedDate || localDateStr();

  // Count total substitute assignments for each teacher (ignoring pending)
  const totalSubCounts = new Map<string, number>();
  const todaySubCounts = new Map<string, number>();

  substituteAssignments.forEach(a => {
    if (!a.isPending && a.substituteTeacherId && a.substituteTeacherId !== 'pending') {
      totalSubCounts.set(a.substituteTeacherId, (totalSubCounts.get(a.substituteTeacherId) || 0) + 1);
      if (a.date === dateStr) {
        todaySubCounts.set(a.substituteTeacherId, (todaySubCounts.get(a.substituteTeacherId) || 0) + 1);
      }
    }
  });

  // Calculate min & max loads for fairness indicators
  const creditValues = teachers.map(t => totalSubCounts.get(t.id) || 0);
  const minCredit = creditValues.length > 0 ? Math.min(...creditValues) : 0;
  const avgCredit = creditValues.length > 0 ? creditValues.reduce((a, b) => a + b, 0) / creditValues.length : 0;

  return teachers.map(teacher => {
    const totalCredit = totalSubCounts.get(teacher.id) || 0;
    const todayCredit = todaySubCounts.get(teacher.id) || 0;
    const weeklyLoad = timetableSlots.filter(s => s.employeeId === teacher.id).length;
    const todayLoad = selectedDay 
      ? timetableSlots.filter(s => s.employeeId === teacher.id && s.day === selectedDay).length 
      : 0;

    let fairnessStatus: 'priority' | 'normal' | 'balanced' | 'high_quota' = 'normal';
    let fairnessLabel = 'رصيد متوازن';
    let fairnessBadgeClass = 'bg-blue-100 text-blue-800 border-blue-200';

    if (totalCredit <= minCredit) {
      fairnessStatus = 'priority';
      fairnessLabel = 'أولوية تكليف (رصيد شاغر بالتساوي)';
      fairnessBadgeClass = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
    } else if (totalCredit > avgCredit + 2) {
      fairnessStatus = 'high_quota';
      fairnessLabel = 'مكتفٍ بالاحتياط (حماية من التراكم)';
      fairnessBadgeClass = 'bg-amber-100 text-amber-800 border-amber-300';
    } else {
      fairnessStatus = 'balanced';
      fairnessLabel = 'ضمن المعدل الطبيعي';
      fairnessBadgeClass = 'bg-slate-100 text-slate-700 border-slate-200';
    }

    return {
      employeeId: teacher.id,
      employeeName: teacher.name,
      subject: teacher.subject,
      phone: teacher.phone,
      weeklyTimetableLoad: weeklyLoad,
      todayTimetableLoad: todayLoad,
      totalSubstituteCredit: totalCredit,
      todaySubstituteCredit: todayCredit,
      fairnessStatus,
      fairnessLabel,
      fairnessBadgeClass,
    };
  });
}

export interface RankedCandidate {
  candidate: Employee;
  score: number;
  isSameSubject: boolean;
  hasSupervisionToday: boolean;
  totalSubstituteCredit: number;
  todaySubstituteCredit: number;
  todayRegularClasses: number;
  matchReasons: string[];
}

/**
 * Ranks all available candidate teachers for a period based on:
 * 1. Must be completely free in periodNumber (no class in timetableSlots)
 * 2. Must not already have a substitute class in periodNumber on selectedDate
 * 3. Fairness: lowest cumulative substitute credit (توزيع رصيد الاحتياط بالتساوي)
 * 4. Bonus for matching specialization (تطابق التخصص)
 * 5. Penalty if having supervision duties today
 * 6. Penalty for heavy load today
 */
export function getRankedSubstituteCandidates(
  periodNumber: number,
  targetSubject: string,
  absentTeacherId: string,
  selectedDate: string,
  selectedDay: DayOfWeek,
  employees: Employee[],
  timetableSlots: TimetableSlot[],
  substituteAssignments: SubstituteAssignment[],
  supervisionDuties: SupervisionDuty[] = [],
  temporaryCreditsModifier?: Map<string, number>, // For simulation in multi-period bulk 1-click assignment
  attendanceRecords: MorningAttendanceRecord[] = []
): RankedCandidate[] {
  const absentToday = absentTeacherIdsOn(selectedDate, attendanceRecords);
  const teachers = employees.filter(e => isTeacherRole(e.role) && e.status === 'active');

  // Teachers busy with regular timetable slot in this day & period
  const busyWithClassIds = new Set(
    timetableSlots
      .filter(s => s.day === selectedDay && s.periodNumber === periodNumber)
      .map(s => s.employeeId)
  );

  // Teachers already assigned substitute class in this same period & date
  const busyWithSubIds = new Set(
    substituteAssignments
      .filter(a => a.date === selectedDate && a.periodNumber === periodNumber && !a.isPending)
      .map(a => a.substituteTeacherId)
  );

  // Teachers with supervision duties today
  const supervisionTeacherIds = new Set(
    supervisionDuties
      .filter(d => d.day === selectedDay)
      .flatMap(d => d.assignedEmployees.map(e => e.employeeId))
  );

  // Calculate cumulative substitute credit for all teachers
  const totalSubCounts = new Map<string, number>();
  const todaySubCounts = new Map<string, number>();

  substituteAssignments.forEach(a => {
    if (!a.isPending && a.substituteTeacherId && a.substituteTeacherId !== 'pending') {
      totalSubCounts.set(a.substituteTeacherId, (totalSubCounts.get(a.substituteTeacherId) || 0) + 1);
      if (a.date === selectedDate) {
        todaySubCounts.set(a.substituteTeacherId, (todaySubCounts.get(a.substituteTeacherId) || 0) + 1);
      }
    }
  });

  // Filter: must NOT be the absent teacher, and must NOT be busy
  const availableTeachers = teachers.filter(t => 
    t.id !== absentTeacherId &&
    !absentToday.has(t.id) &&
    !busyWithClassIds.has(t.id) &&
    !busyWithSubIds.has(t.id)
  );

  const ranked: RankedCandidate[] = availableTeachers.map(candidate => {
    const baseCredit = totalSubCounts.get(candidate.id) || 0;
    const tempModifier = temporaryCreditsModifier?.get(candidate.id) || 0;
    const totalCredit = baseCredit + tempModifier;
    const todayCredit = (todaySubCounts.get(candidate.id) || 0) + tempModifier;

    // مطابقة مرنة: «عربي» = «اللغة العربية»، «دين» = «التربية الإسلامية»...
    const isSameSubject = Boolean(targetSubject && candidate.subject && subjectsMatch(candidate.subject, targetSubject));
    const hasSupervision = supervisionTeacherIds.has(candidate.id);
    const todayRegular = timetableSlots.filter(s => s.day === selectedDay && s.employeeId === candidate.id).length;

    // SCORING ALGORITHM:
    // Base score = 100
    // +40 if same subject
    // - (totalCredit * 15) to aggressively prioritize teachers with lowest previous substitute credit
    // - (todayCredit * 30) to avoid double-booking the same substitute on the same day
    // - 25 if has supervision duty
    // - (todayRegular * 5) for teaching load today
    let score = 100;
    const matchReasons: string[] = ['شاغر بدون حصة'];

    if (totalCredit === 0) {
      score += 25;
      matchReasons.push('أعلى أولوية: لم يكلف باحتياط سابقاً');
    } else {
      score -= totalCredit * 15;
      matchReasons.push(`رصيد سابق: ${totalCredit} حصص`);
    }

    if (todayCredit > 0) {
      score -= todayCredit * 35;
      matchReasons.push(`مكلف بـ ${todayCredit} حصص اليوم`);
    }

    if (isSameSubject) {
      score += 45;
      matchReasons.push(`نفس التخصص: ${targetSubject}`);
    }

    if (hasSupervision) {
      score -= 25;
      matchReasons.push('لديه مناوبة اليوم');
    } else {
      score += 10;
      matchReasons.push('لا يوجد مناوبة اليوم');
    }

    score -= todayRegular * 5;

    return {
      candidate,
      score,
      isSameSubject,
      hasSupervisionToday: hasSupervision,
      totalSubstituteCredit: totalCredit,
      todaySubstituteCredit: todayCredit,
      todayRegularClasses: todayRegular,
      matchReasons,
    };
  });

  // Sort descending by score
  ranked.sort((a, b) => b.score - a.score);

  return ranked;
}

export interface SmartOneClickResult {
  assignedSlotsCount: number;
  unassignedSlotsCount: number;
  newAssignments: Omit<SubstituteAssignment, 'id' | 'createdAt'>[];
  notifications: {
    assignment: Omit<SubstituteAssignment, 'id' | 'createdAt'>;
    substituteTeacher: Employee;
    tMessageText: string;
  }[];
  details: string[];
}

/**
 * Smart 1-Click Substitution Engine (الاستبدال الذكي بنقرة واحدة)
 * Evaluates all slots for an absent/late teacher and matches the optimal free substitute
 * using the equalized reserve credit algorithm.
 */
export function executeSmartOneClickSubstitution(
  slotsToCover: TimetableSlot[],
  selectedDate: string,
  selectedDay: DayOfWeek,
  absentTeacherId: string,
  absentTeacherName: string,
  absenceReason: string,
  notes: string = '',
  schoolName: string = '',
  employees: Employee[],
  timetableSlots: TimetableSlot[],
  substituteAssignments: SubstituteAssignment[],
  supervisionDuties: SupervisionDuty[] = [],
  attendanceRecords: MorningAttendanceRecord[] = []
): SmartOneClickResult {
  const temporaryCreditsModifier = new Map<string, number>();
  const temporaryBusyPeriods = new Map<number, Set<string>>();

  const newAssignments: Omit<SubstituteAssignment, 'id' | 'createdAt'>[] = [];
  const notifications: SmartOneClickResult['notifications'] = [];
  const details: string[] = [];

  // Sort slots by period number
  const sortedSlots = [...slotsToCover].sort((a, b) => a.periodNumber - b.periodNumber);

  for (const slot of sortedSlots) {
    // Check if slot already has a non-pending assignment
    const alreadyAssigned = substituteAssignments.some(
      a => a.date === selectedDate && 
           a.periodNumber === slot.periodNumber && 
           a.absentTeacherId === absentTeacherId && 
           !a.isPending &&
           a.substituteTeacherId !== 'pending'
    );

    if (alreadyAssigned) {
      details.push(`الحصة ${slot.periodNumber} (${slot.className}) مسندة مسبقاً.`);
      continue;
    }

    // Rank candidates considering existing + newly added in this run
    const ranked = getRankedSubstituteCandidates(
      slot.periodNumber,
      slot.subject,
      absentTeacherId,
      selectedDate,
      selectedDay,
      employees,
      timetableSlots,
      substituteAssignments,
      supervisionDuties,
      temporaryCreditsModifier,
      attendanceRecords
    );

    // Filter out candidates already assigned in this simulated period
    const busyInThisPeriod = temporaryBusyPeriods.get(slot.periodNumber) || new Set<string>();
    const bestCandidate = ranked.find(r => !busyInThisPeriod.has(r.candidate.id));

    if (bestCandidate) {
      const candidateEmp = bestCandidate.candidate;
      
      // Update simulation loads
      temporaryCreditsModifier.set(
        candidateEmp.id, 
        (temporaryCreditsModifier.get(candidateEmp.id) || 0) + 1
      );
      if (!temporaryBusyPeriods.has(slot.periodNumber)) {
        temporaryBusyPeriods.set(slot.periodNumber, new Set<string>());
      }
      temporaryBusyPeriods.get(slot.periodNumber)!.add(candidateEmp.id);

      const assignmentData: Omit<SubstituteAssignment, 'id' | 'createdAt'> = {
        date: selectedDate,
        day: selectedDay,
        periodNumber: slot.periodNumber,
        classId: slot.classId,
        className: slot.className,
        subject: slot.subject,
        absentTeacherId: absentTeacherId,
        absentTeacherName: absentTeacherName,
        substituteTeacherId: candidateEmp.id,
        substituteTeacherName: candidateEmp.name,
        absenceReason,
        notes: notes ? `${notes} (إسناد ذكي بنقرة واحدة)` : 'إسناد ذكي بنقرة واحدة بالتساوي',
        isPending: false,
      };

      const tMessageText = generateTFormatTextMessage({
        periodNumber: slot.periodNumber,
        className: slot.className,
        absentTeacherName: absentTeacherName,
        substituteTeacherName: candidateEmp.name,
        subject: slot.subject,
        date: selectedDate,
        dayAr: DAYS_MAP[selectedDay]?.ar || selectedDay,
        schoolName,
        absenceReason,
      });

      newAssignments.push(assignmentData);
      notifications.push({
        assignment: assignmentData,
        substituteTeacher: candidateEmp,
        tMessageText,
      });

      details.push(
        `✅ الحصة ${slot.periodNumber} (${slot.className}): أُسندت للمعلم (${candidateEmp.name}) - [رصيد الاحتياط: ${bestCandidate.totalSubstituteCredit}]`
      );
    } else {
      details.push(`⚠️ الحصة ${slot.periodNumber} (${slot.className}): لا يوجد معلم شاغر متاح.`);
    }
  }

  return {
    assignedSlotsCount: newAssignments.length,
    unassignedSlotsCount: slotsToCover.length - newAssignments.length,
    newAssignments,
    notifications,
    details,
  };
}
