import { TimetableSlot, Employee, Classroom, DayOfWeek, SchoolStage } from '../types';
import { isTeacherRole } from './helpers';
import {
  SubjectKey,
  SUBJECT_LABELS,
  CORE_SUBJECT_KEYS,
  STAGE_WEEKLY_PLAN,
  getSubjectKey,
} from './subjects';

export interface SmartDistributionOptions {
  mode: 'replace_all' | 'fill_empty' | 'single_class' | 'single_stage';
  targetClassId?: string;
  targetStage?: 'all' | SchoolStage;
  preferCoreInMorning: boolean; // توجيه المواد الأساسية للحصص المبكرة (1-4)
  maxConsecutiveLessonsPerTeacher: number; // الحد الأقصى للحصص المتتالية للمعلم (عادة 3)
  periodsPerDay: number; // عدد الحصص اليومية (عادة 7)
  days: DayOfWeek[];
  maxLessonsPerTeacherPerDay: number; // الحد الأقصى لحصص المعلم في اليوم الواحد (مثلاً 5)
  // اختياري (مطفأ افتراضياً): ملء ما بقي شاغراً بمعلم من تخصص آخر، دون تجاوز نصابه أو تعارض
  allowCrossSubjectFill: boolean;
}

/** حصة أُسندت لمعلم من غير تخصصه (لمراجعتها في المعاينة قبل الاعتماد) */
export interface CrossSubjectAssignment {
  className: string;
  day: DayOfWeek;
  periodNumber: number;
  subject: string;
  teacherName: string;
  teacherSubject: string;
}

export interface SmartDistributionResult {
  slots: TimetableSlot[];
  metrics: {
    totalGenerated: number;
    classesFilledCount: number;
    teachersAssignedCount: number;
    optimizationScore: number; // نسبة الحصص المطلوبة التي وُزّعت فعلاً
    coreMorningPercentage: number; // نسبة الحصص الأساسية في الصباح
    conflictsAvoided: number;
  };
  warnings: string[];
  crossSubjectAssignments: CrossSubjectAssignment[];
}

const DEFAULT_DAYS: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

/**
 * خوارزمية التوزيع الذكي لجدول الحصص.
 *
 * قواعد ثابتة لا تُكسر أبداً:
 * - لا يُكلَّف معلم إلا بمادة تخصصه (رياضيات = الرياضيات، دين = الدراسات الإسلامية...).
 * - لا يُكلَّف معلم بحصتين في الوقت نفسه، ولا يتجاوز نصابه الأسبوعي (بحد أقصى 24).
 * - كل مادة تأخذ عدد حصصها الأسبوعي المحدد لمرحلتها، موزعة على أيام مختلفة.
 * الحصة التي لا يتوفر لها معلم مناسب تبقى شاغرة مع تنبيه، بدل إسنادها لمعلم من تخصص آخر.
 */
export function generateSmartTimetable(
  classrooms: Classroom[],
  employees: Employee[],
  existingSlots: TimetableSlot[],
  options: Partial<SmartDistributionOptions> = {}
): SmartDistributionResult {
  const mode = options.mode || 'replace_all';
  const targetStage = options.targetStage || 'all';
  const preferCoreInMorning = options.preferCoreInMorning !== false;
  const maxConsecutive = options.maxConsecutiveLessonsPerTeacher || 3;
  const periodsPerDay = options.periodsPerDay || 7;
  const days = options.days || DEFAULT_DAYS;
  const maxTeacherDaily = options.maxLessonsPerTeacherPerDay || 5;
  const allowCrossSubjectFill = options.allowCrossSubjectFill === true;

  const emptyMetrics = { totalGenerated: 0, classesFilledCount: 0, teachersAssignedCount: 0, optimizationScore: 0, coreMorningPercentage: 0, conflictsAvoided: 0 };
  const warnings: string[] = [];
  const teachers = employees.filter(e => isTeacherRole(e.role) && e.status !== 'inactive');

  if (teachers.length === 0) {
    return { slots: existingSlots, metrics: emptyMetrics, warnings: ['لا يوجد معلمون متاحون في الكادر للقيام بالتوزيع.'], crossSubjectAssignments: [] };
  }

  // الفصول المستهدفة
  let targetClassrooms = classrooms;
  if (mode === 'single_class' && options.targetClassId) {
    targetClassrooms = classrooms.filter(c => c.id === options.targetClassId);
  } else if (targetStage !== 'all') {
    targetClassrooms = classrooms.filter(c => c.stage === targetStage);
  }
  if (targetClassrooms.length === 0) {
    return { slots: existingSlots, metrics: emptyMetrics, warnings: ['لم يتم العثور على فصول دراسية ضمن النطاق المحدّد.'], crossSubjectAssignments: [] };
  }

  // الحصص التي تبقى كما هي
  let baseSlots: TimetableSlot[] = [];
  if (mode === 'fill_empty') {
    baseSlots = [...existingSlots];
  } else if (mode === 'single_class' && options.targetClassId) {
    baseSlots = existingSlots.filter(s => s.classId !== options.targetClassId);
  } else if (targetStage !== 'all') {
    const targetIds = new Set(targetClassrooms.map(c => c.id));
    baseSlots = existingSlots.filter(s => !targetIds.has(s.classId));
  }

  // معلمو كل مادة حسب تخصصهم المكتوب
  const teachersBySubject: Partial<Record<SubjectKey, Employee[]>> = {};
  teachers.forEach(t => {
    const key = getSubjectKey(t.subject);
    if (!key) return;
    (teachersBySubject[key] = teachersBySubject[key] || []).push(t);
  });

  // مؤشرات سريعة للانشغال والنصاب
  const busy = new Set<string>(); // teacherId|day|period
  const classBusy = new Set<string>(); // classId|day|period
  const weeklyLoad: Record<string, number> = {};
  const dailyLoad: Record<string, number> = {}; // teacherId|day
  const weeklyCap = (t: Employee) => Math.min(24, t.maxPeriodsPerWeek || 24);
  teachers.forEach(t => { weeklyLoad[t.id] = 0; });

  const occupy = (s: { employeeId: string; classId: string; day: DayOfWeek; periodNumber: number }) => {
    busy.add(`${s.employeeId}|${s.day}|${s.periodNumber}`);
    classBusy.add(`${s.classId}|${s.day}|${s.periodNumber}`);
    if (weeklyLoad[s.employeeId] !== undefined) weeklyLoad[s.employeeId]++;
    dailyLoad[`${s.employeeId}|${s.day}`] = (dailyLoad[`${s.employeeId}|${s.day}`] || 0) + 1;
  };
  baseSlots.forEach(occupy);

  const isBusy = (tid: string, day: DayOfWeek, p: number) => busy.has(`${tid}|${day}|${p}`);
  const consecutiveExceeded = (tid: string, day: DayOfWeek, p: number) => {
    let run = 1;
    for (let q = p - 1; q >= 1 && isBusy(tid, day, q); q--) run++;
    for (let q = p + 1; q <= periodsPerDay && isBusy(tid, day, q); q++) run++;
    return run > maxConsecutive;
  };

  // خطة كل فصل: المتبقي من كل مادة بعد احتساب الحصص الموجودة
  type ClassPlan = { remaining: Map<SubjectKey, number>; perDay: Map<string, number>; cap: Map<SubjectKey, number>; teacherFor: Map<SubjectKey, string> };
  const plans = new Map<string, ClassPlan>();
  let totalRequired = 0;
  targetClassrooms.forEach(cls => {
    const plan = STAGE_WEEKLY_PLAN[cls.stage] || STAGE_WEEKLY_PLAN['ابتدائي'];
    const remaining = new Map<SubjectKey, number>();
    const cap = new Map<SubjectKey, number>();
    plan.forEach(({ key, count }) => {
      remaining.set(key, count);
      cap.set(key, Math.ceil(count / days.length));
    });
    const perDay = new Map<string, number>();
    const teacherFor = new Map<SubjectKey, string>();
    baseSlots.filter(s => s.classId === cls.id).forEach(s => {
      const key = getSubjectKey(s.subject);
      if (key && remaining.has(key)) remaining.set(key, Math.max(0, (remaining.get(key) || 0) - 1));
      if (key) {
        perDay.set(`${key}|${s.day}`, (perDay.get(`${key}|${s.day}`) || 0) + 1);
        if (!teacherFor.has(key)) teacherFor.set(key, s.employeeId);
      }
    });
    remaining.forEach(v => { totalRequired += v; });
    plans.set(cls.id, { remaining, perDay, cap, teacherFor });
  });

  const newSlots: TimetableSlot[] = [];
  let conflictsAvoided = 0;
  let coreMorning = 0;
  let coreTotal = 0;

  // اختيار معلم لمادة في فصل وتوقيت محدد (يفضّل نفس معلم المادة لهذا الفصل)
  const pickTeacher = (key: SubjectKey, cls: Classroom, day: DayOfWeek, p: number, plan: ClassPlan): Employee | null => {
    const pool = teachersBySubject[key] || [];
    const stages: ((t: Employee) => boolean)[] = [
      t => (dailyLoad[`${t.id}|${day}`] || 0) < maxTeacherDaily && !consecutiveExceeded(t.id, day, p),
      t => !consecutiveExceeded(t.id, day, p),
      () => true,
    ];
    const hardOk = (t: Employee) => {
      if (isBusy(t.id, day, p)) { conflictsAvoided++; return false; }
      return weeklyLoad[t.id] < weeklyCap(t);
    };
    const eligible = pool.filter(hardOk);
    for (const soft of stages) {
      const ok = eligible.filter(soft);
      if (ok.length === 0) continue;
      const preferred = ok.find(t => t.id === plan.teacherFor.get(key));
      if (preferred) return preferred;
      // معلم جديد لهذا الفصل: يُشترط أن يتسع نصابه لبقية حصص المادة إن أمكن
      ok.sort((a, b) => weeklyLoad[a.id] - weeklyLoad[b.id]);
      return ok[0];
    }
    return null;
  };

  // التوزيع يوماً بيوم وحصة بحصة، والفصول بالتناوب حتى لا يستأثر فصل بالمعلمين
  days.forEach((day, dayIdx) => {
    const daysLeft = days.length - dayIdx; // بما فيها اليوم
    for (let p = 1; p <= periodsPerDay; p++) {
      const isMorning = p <= 4;
      const order = [...targetClassrooms];
      // تدوير ترتيب الفصول كل حصة للعدالة
      const shift = (dayIdx * periodsPerDay + p) % Math.max(1, order.length);
      const rotated = order.slice(shift).concat(order.slice(0, shift));

      rotated.forEach(cls => {
        if (classBusy.has(`${cls.id}|${day}|${p}`)) return;
        const plan = plans.get(cls.id)!;

        const candidates = Array.from(plan.remaining.entries())
          .filter(([, left]) => left > 0)
          .map(([key, left]) => {
            const usedToday = plan.perDay.get(`${key}|${day}`) || 0;
            const cap = plan.cap.get(key) || 1;
            // يُسمح بتجاوز الحد اليومي بحصة واحدة فقط إذا لم يعد يكفي ما تبقى من أيام
            const mustCatchUp = left > cap * (daysLeft - 1) + Math.max(0, cap - usedToday);
            const allowed = usedToday < cap || (mustCatchUp && usedToday < cap + 1);
            const isCore = CORE_SUBJECT_KEYS.includes(key);
            let score = left / daysLeft; // الأولوية لما تبقى منه أكثر
            if (preferCoreInMorning) score += (isMorning === isCore) ? 2 : 0;
            if (usedToday > 0) score -= 1.5; // تنويع المواد في اليوم نفسه
            return { key, allowed, score, isCore };
          })
          .filter(c => c.allowed)
          .sort((a, b) => b.score - a.score);

        for (const c of candidates) {
          const teacher = pickTeacher(c.key, cls, day, p, plan);
          if (!teacher) continue;
          const slot: TimetableSlot = {
            id: `smart-${cls.id}-${day}-${p}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            day,
            periodNumber: p,
            classId: cls.id,
            className: cls.name,
            employeeId: teacher.id,
            employeeName: teacher.name,
            subject: teacher.subject || SUBJECT_LABELS[c.key],
            room: '',
          };
          newSlots.push(slot);
          occupy(slot);
          plan.remaining.set(c.key, (plan.remaining.get(c.key) || 0) - 1);
          plan.perDay.set(`${c.key}|${day}`, (plan.perDay.get(`${c.key}|${day}`) || 0) + 1);
          if (!plan.teacherFor.has(c.key)) plan.teacherFor.set(c.key, teacher.id);
          if (c.isCore) { coreTotal++; if (isMorning) coreMorning++; }
          break;
        }
      });
    }
  });

  // المرحلة الاختيارية: ملء الشواغر بمعلم من تخصص آخر (فقط إذا فعّلها المستخدم)
  const crossSubjectAssignments: CrossSubjectAssignment[] = [];
  if (allowCrossSubjectFill) {
    const subjectSpelling = (key: SubjectKey) => (teachersBySubject[key]?.[0]?.subject) || SUBJECT_LABELS[key];
    days.forEach((day, dayIdx) => {
      for (let p = 1; p <= periodsPerDay; p++) {
        const shift = (dayIdx * periodsPerDay + p) % Math.max(1, targetClassrooms.length);
        const rotated = targetClassrooms.slice(shift).concat(targetClassrooms.slice(0, shift));
        rotated.forEach(cls => {
          if (classBusy.has(`${cls.id}|${day}|${p}`)) return;
          const plan = plans.get(cls.id)!;
          // المادة الأكثر نقصاً، مع تجنب تكرارها في اليوم نفسه إن أمكن
          const missing = Array.from(plan.remaining.entries())
            .filter(([, left]) => left > 0)
            .sort((a, b) => {
              const ua = plan.perDay.get(`${a[0]}|${day}`) || 0;
              const ub = plan.perDay.get(`${b[0]}|${day}`) || 0;
              return (ua - ub) || (b[1] - a[1]);
            });
          if (missing.length === 0) return;
          const key = missing[0][0];

          const free = teachers.filter(t => !isBusy(t.id, day, p) && weeklyLoad[t.id] < weeklyCap(t));
          const tiers: ((t: Employee) => boolean)[] = [
            t => (dailyLoad[`${t.id}|${day}`] || 0) < maxTeacherDaily && !consecutiveExceeded(t.id, day, p),
            t => !consecutiveExceeded(t.id, day, p),
            () => true,
          ];
          let teacher: Employee | undefined;
          for (const tier of tiers) {
            // معلم المادة نفسها أولاً إن تفرغ، ثم الأقل نصاباً
            const ok = free.filter(tier).sort((a, b) =>
              (Number(getSubjectKey(b.subject) === key) - Number(getSubjectKey(a.subject) === key)) ||
              (weeklyLoad[a.id] - weeklyLoad[b.id]));
            if (ok.length > 0) { teacher = ok[0]; break; }
          }
          if (!teacher) return;

          const subject = subjectSpelling(key);
          const slot: TimetableSlot = {
            id: `smart-cross-${cls.id}-${day}-${p}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            day,
            periodNumber: p,
            classId: cls.id,
            className: cls.name,
            employeeId: teacher.id,
            employeeName: teacher.name,
            subject,
            room: '',
          };
          newSlots.push(slot);
          occupy(slot);
          plan.remaining.set(key, (plan.remaining.get(key) || 0) - 1);
          plan.perDay.set(`${key}|${day}`, (plan.perDay.get(`${key}|${day}`) || 0) + 1);
          if (getSubjectKey(teacher.subject) !== key) crossSubjectAssignments.push({
            className: cls.name,
            day,
            periodNumber: p,
            subject,
            teacherName: teacher.name,
            teacherSubject: teacher.subject || 'بدون تخصص',
          });
        });
      }
    });
  }

  // تنبيهات بالحصص التي لم يُعثر لها على معلم من نفس التخصص
  const missingBySubject = new Map<SubjectKey, { periods: number; classes: string[] }>();
  targetClassrooms.forEach(cls => {
    plans.get(cls.id)!.remaining.forEach((left, key) => {
      if (left <= 0) return;
      const m = missingBySubject.get(key) || { periods: 0, classes: [] };
      m.periods += left;
      m.classes.push(cls.name);
      missingBySubject.set(key, m);
    });
  });
  missingBySubject.forEach((m, key) => {
    const hasTeachers = (teachersBySubject[key] || []).length > 0;
    const reason = allowCrossSubjectFill
      ? 'لا يوجد أي معلم متفرغ ضمن نصابه'
      : (hasTeachers ? 'نصاب معلمي المادة لا يكفي' : 'لا يوجد معلم بهذا التخصص');
    const classes = m.classes.length > 4 ? `${m.classes.slice(0, 4).join('، ')} و${m.classes.length - 4} فصول أخرى` : m.classes.join('، ');
    warnings.push(`${SUBJECT_LABELS[key]}: بقيت ${m.periods} حصة شاغرة (${reason}) في: ${classes}`);
  });
  const unknownSubjectTeachers = teachers.filter(t => !getSubjectKey(t.subject));
  if (unknownSubjectTeachers.length > 0 && !allowCrossSubjectFill) {
    warnings.push(`لم يُوزَّع على ${unknownSubjectTeachers.length} معلم لأن تخصصهم غير مرتبط بمادة في الخطة (مثل: ${unknownSubjectTeachers[0].subject || 'بدون تخصص'}).`);
  }
  if (warnings.length === 0 && totalRequired === 0) {
    warnings.push('كل الحصص المطلوبة موزعة مسبقاً؛ لا يوجد ما يُضاف.');
  }

  const filled = newSlots.length;
  return {
    slots: [...baseSlots, ...newSlots],
    metrics: {
      totalGenerated: filled,
      classesFilledCount: targetClassrooms.length,
      teachersAssignedCount: new Set(newSlots.map(s => s.employeeId)).size,
      optimizationScore: totalRequired > 0 ? Math.round((filled / totalRequired) * 100) : 100,
      coreMorningPercentage: coreTotal > 0 ? Math.round((coreMorning / coreTotal) * 100) : 0,
      conflictsAvoided,
    },
    warnings,
    crossSubjectAssignments,
  };
}
