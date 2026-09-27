import { Employee, Classroom, TimetableSlot, MorningAttendanceRecord, SchoolSettings, SubstituteAssignment, SupervisionDuty, DailySupervisionLog } from './types';

export const initialSettings: SchoolSettings = {
  schoolName: 'منصة المدارس النموذجية',
  academicYear: '2025 - 2026',
  principalName: 'مدير المدرسة',
  reportPreparerName: 'معد التقرير',
  logoUrl: '/moe_logo.png',
  morningStartTime: '07:00',
  defaultDepartureTime: '13:00', // وقت الانصراف التلقائي 1:00 م (قابل للتعديل) لمن لم يسجل انصراف
  autoApplyDefaultDeparture: true,
  lateGracePeriodMinutes: 5,
  periodsCount: 7,
  periodDurationMinutes: 45,
  enableSoundNotifications: true,
  notifyAdminOnLateAttendance: true,
};

export const initialEmployees: Employee[] = [];

export const initialClassrooms: Classroom[] = [
  // المرحلة الابتدائية
  { id: 'cls-1', name: '(1/أ)', gradeLevel: 'الصف الأول الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-2', name: '(1/ب)', gradeLevel: 'الصف الأول الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-3', name: '(1/ج)', gradeLevel: 'الصف الأول الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-4', name: '(1/د)', gradeLevel: 'الصف الأول الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-5', name: '(2/أ)', gradeLevel: 'الصف الثاني الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-6', name: '(2/ب)', gradeLevel: 'الصف الثاني الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-7', name: '(2/ج)', gradeLevel: 'الصف الثاني الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-8', name: '(3/أ)', gradeLevel: 'الصف الثالث الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-9', name: '(3/ب)', gradeLevel: 'الصف الثالث الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-10', name: '(3/ج)', gradeLevel: 'الصف الثالث الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-11', name: '(4/أ)', gradeLevel: 'الصف الرابع الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-12', name: '(4/ب)', gradeLevel: 'الصف الرابع الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-13', name: '(5/أ)', gradeLevel: 'الصف الخامس الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-14', name: '(5/ب)', gradeLevel: 'الصف الخامس الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-15', name: '(6/أ)', gradeLevel: 'الصف السادس الابتدائي', stage: 'ابتدائي' },
  { id: 'cls-16', name: '(6/ب)', gradeLevel: 'الصف السادس الابتدائي', stage: 'ابتدائي' },

  // المرحلة المتوسطة
  { id: 'cls-17', name: '(1/م/أ)', gradeLevel: 'الصف الأول المتوسط', stage: 'متوسط' },
  { id: 'cls-18', name: '(1/م/ب)', gradeLevel: 'الصف الأول المتوسط', stage: 'متوسط' },
  { id: 'cls-19', name: '(1/م/ج)', gradeLevel: 'الصف الأول المتوسط', stage: 'متوسط' },
  { id: 'cls-20', name: '(2/م/أ)', gradeLevel: 'الصف الثاني المتوسط', stage: 'متوسط' },
  { id: 'cls-21', name: '(2/م/ب)', gradeLevel: 'الصف الثاني المتوسط', stage: 'متوسط' },
  { id: 'cls-22', name: '(3/م/أ)', gradeLevel: 'الصف الثالث المتوسط', stage: 'متوسط' },
  { id: 'cls-23', name: '(3/م/ب)', gradeLevel: 'الصف الثالث المتوسط', stage: 'متوسط' },

  // المرحلة الثانوية
  { id: 'cls-24', name: '(1/ث/أ)', gradeLevel: 'الصف الأول الثانوي', stage: 'ثانوي' },
  { id: 'cls-25', name: '(1/ث/ب)', gradeLevel: 'الصف الأول الثانوي', stage: 'ثانوي' },
  { id: 'cls-26', name: '(2/ث/أ)', gradeLevel: 'الصف الثاني الثانوي', stage: 'ثانوي' },
  { id: 'cls-27', name: '(2/ث/ب)', gradeLevel: 'الصف الثاني الثانوي', stage: 'ثانوي' },
  { id: 'cls-28', name: '(3/ث/أ)', gradeLevel: 'الصف الثالث الثانوي', stage: 'ثانوي' },
  { id: 'cls-29', name: '(3/ث/ب)', gradeLevel: 'الصف الثالث الثانوي', stage: 'ثانوي' },
];

export const initialTimetable: TimetableSlot[] = [
  // Sunday
  { id: 'tt-1', day: 'Sunday', periodNumber: 1, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-1', employeeName: '', subject: 'اللغة العربية' },
  { id: 'tt-2', day: 'Sunday', periodNumber: 2, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-2', employeeName: '', subject: 'الرياضيات' },
  { id: 'tt-3', day: 'Sunday', periodNumber: 3, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-3', employeeName: '', subject: 'العلوم' },
  { id: 'tt-4', day: 'Sunday', periodNumber: 1, classId: 'cls-15', className: '(6/أ)', employeeId: 'emp-4', employeeName: '', subject: 'اللغة الإنجليزية' },
  { id: 'tt-5', day: 'Sunday', periodNumber: 2, classId: 'cls-15', className: '(6/أ)', employeeId: 'emp-1', employeeName: '', subject: 'اللغة العربية' },

  // Monday
  { id: 'tt-6', day: 'Monday', periodNumber: 1, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-7', employeeName: '', subject: 'التربية الإسلامية' },
  { id: 'tt-7', day: 'Monday', periodNumber: 2, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-5', employeeName: '', subject: 'الحاسب الآلي' },
  { id: 'tt-8', day: 'Monday', periodNumber: 3, classId: 'cls-15', className: '(6/أ)', employeeId: 'emp-2', employeeName: '', subject: 'الرياضيات' },
  { id: 'tt-9', day: 'Monday', periodNumber: 4, classId: 'cls-17', className: '(1/م/أ)', employeeId: 'emp-8', employeeName: '', subject: 'الكيمياء' },

  // Tuesday
  { id: 'tt-10', day: 'Tuesday', periodNumber: 1, classId: 'cls-17', className: '(1/م/أ)', employeeId: 'emp-1', employeeName: '', subject: 'اللغة العربية' },
  { id: 'tt-11', day: 'Tuesday', periodNumber: 2, classId: 'cls-17', className: '(1/م/أ)', employeeId: 'emp-4', employeeName: '', subject: 'اللغة الإنجليزية' },
  { id: 'tt-12', day: 'Tuesday', periodNumber: 5, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-2', employeeName: '', subject: 'الرياضيات' },

  // Wednesday
  { id: 'tt-13', day: 'Wednesday', periodNumber: 1, classId: 'cls-20', className: '(2/م/أ)', employeeId: 'emp-3', employeeName: '', subject: 'العلوم' },
  { id: 'tt-14', day: 'Wednesday', periodNumber: 2, classId: 'cls-20', className: '(2/م/أ)', employeeId: 'emp-7', employeeName: '', subject: 'التربية الإسلامية' },

  // Thursday
  { id: 'tt-15', day: 'Thursday', periodNumber: 1, classId: 'cls-1', className: '(1/أ)', employeeId: 'emp-4', employeeName: '', subject: 'اللغة الإنجليزية' },
  { id: 'tt-16', day: 'Thursday', periodNumber: 2, classId: 'cls-24', className: '(1/ث/أ)', employeeId: 'emp-8', employeeName: '', subject: 'الكيمياء' },
];

export const initialAttendanceRecords: MorningAttendanceRecord[] = [
  {
    id: 'att-1',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-1',
    employeeName: '',
    arrivalTime: '06:55',
    scheduledTime: '07:00',
    status: 'on_time',
    delayMinutes: 0,
    reasonCategory: 'traffic',
    isApproved: true,
  },
  {
    id: 'att-2',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-2',
    employeeName: '',
    arrivalTime: '07:20',
    scheduledTime: '07:00',
    status: 'late',
    delayMinutes: 20,
    reasonCategory: 'traffic',
    reasonDetails: 'ازدحام مروري عند الطريق الرئيسي',
    isApproved: true,
  },
  {
    id: 'att-3',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-3',
    employeeName: '',
    arrivalTime: '07:35',
    scheduledTime: '07:00',
    status: 'late',
    delayMinutes: 35,
    reasonCategory: 'health',
    reasonDetails: 'راجع العيادة الطبية الصباحية',
    isApproved: true,
  },
  {
    id: 'att-4',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-4',
    employeeName: '',
    arrivalTime: '06:58',
    scheduledTime: '07:00',
    status: 'on_time',
    delayMinutes: 0,
    reasonCategory: 'official_permission',
    isApproved: true,
  },
  {
    id: 'att-5',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-5',
    employeeName: '',
    arrivalTime: '07:55',
    scheduledTime: '07:00',
    status: 'late',
    delayMinutes: 55,
    reasonCategory: 'family',
    reasonDetails: 'ظرف عائلي طارئ',
    isApproved: false,
  },
  {
    id: 'att-6',
    date: '2026-07-29',
    employeeId: 'emp-2',
    employeeName: '',
    arrivalTime: '07:25',
    scheduledTime: '07:00',
    status: 'late',
    delayMinutes: 25,
    reasonCategory: 'traffic',
    reasonDetails: 'عطل مفاجئ في المركبة',
    isApproved: true,
  },
  {
    id: 'att-7',
    date: '2026-07-29',
    employeeId: 'emp-8',
    employeeName: '',
    arrivalTime: '07:15',
    scheduledTime: '07:00',
    status: 'excused',
    delayMinutes: 15,
    reasonCategory: 'official_permission',
    reasonDetails: 'إذن رسمي مسبق من الإدارة',
    isApproved: true,
  },
  {
    id: 'att-8',
    date: new Date().toISOString().split('T')[0],
    employeeId: 'emp-6',
    employeeName: '',
    arrivalTime: '07:00',
    departureTime: '13:00',
    scheduledTime: '07:00',
    status: 'no_checkout',
    delayMinutes: 0,
    reasonCategory: 'other',
    reasonDetails: 'لم يتم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام الرسمي',
    isApproved: false,
    hasNoCheckout: true,
  }
];

export const initialSubstituteAssignments: SubstituteAssignment[] = [
  {
    id: 'sub-1',
    date: new Date().toISOString().split('T')[0],
    day: 'Sunday',
    periodNumber: 1,
    classId: 'cls-1',
    className: 'الصف الأول (1/أ)',
    subject: 'اللغة العربية',
    absentTeacherId: 'emp-1',
    absentTeacherName: '',
    substituteTeacherId: 'emp-4',
    substituteTeacherName: '',
    absenceReason: 'إجازة مرضية',
    notes: 'تم تبليغ المعلمة البديلة وتسليم جدول الحصة',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'sub-2',
    date: new Date().toISOString().split('T')[0],
    day: 'Sunday',
    periodNumber: 3,
    classId: 'cls-1',
    className: 'الصف الأول (1/أ)',
    subject: 'العلوم',
    absentTeacherId: 'emp-3',
    absentTeacherName: '',
    substituteTeacherId: 'emp-5',
    substituteTeacherName: '',
    absenceReason: 'استئذان طارئ',
    notes: 'تغطية معمل العلوم',
    createdAt: new Date().toISOString(),
  }
];

export const initialSupervisionDuties: SupervisionDuty[] = [
  {
    id: 'duty-1',
    day: 'Sunday',
    shiftType: 'morning_assembly',
    zone: 'طابور الصباح والاصطفاف والساحة الرئيسية',
    assignedEmployees: [
      { employeeId: 'emp-1', employeeName: '', isLeader: true },
      { employeeId: 'emp-2', employeeName: '' }
    ],
    notes: 'متابعة انتظام الطلاب في الطابور والإشراف على الإذاعة المدرسية'
  },
  {
    id: 'duty-2',
    day: 'Sunday',
    shiftType: 'first_recess',
    zone: 'المقصف المدرسي والملاعب الخارجية',
    assignedEmployees: [
      { employeeId: 'emp-3', employeeName: '', isLeader: true },
      { employeeId: 'emp-4', employeeName: '' }
    ],
    notes: 'تنظيم طابور المقصف ومنع التدافع'
  },
  {
    id: 'duty-3',
    day: 'Sunday',
    shiftType: 'second_recess',
    zone: 'الممرات الداخلية والدرج الرئيسي',
    assignedEmployees: [
      { employeeId: 'emp-5', employeeName: '', isLeader: true },
      { employeeId: 'emp-6', employeeName: '' }
    ],
    notes: 'الإشراف على حركة الطلاب بالدورين الأول والثاني'
  },
  {
    id: 'duty-4',
    day: 'Sunday',
    shiftType: 'dismissal',
    zone: 'بوابة الانصراف الخارجية وركوب الحافلات',
    assignedEmployees: [
      { employeeId: 'emp-7', employeeName: '', isLeader: true },
      { employeeId: 'emp-8', employeeName: '' }
    ],
    notes: 'التأكد من ركوب الطلاب للحافلات وانتظام المغادرة'
  },
  // Monday
  {
    id: 'duty-5',
    day: 'Monday',
    shiftType: 'morning_assembly',
    zone: 'طابور الصباح والاصطفاف والساحة الرئيسية',
    assignedEmployees: [
      { employeeId: 'emp-3', employeeName: '', isLeader: true },
      { employeeId: 'emp-5', employeeName: '' }
    ],
    notes: 'التمارين الصباحية وتفتيش الزي المدرسي'
  },
  {
    id: 'duty-6',
    day: 'Monday',
    shiftType: 'first_recess',
    zone: 'المقصف المدرسي والساحة الجنوبية',
    assignedEmployees: [
      { employeeId: 'emp-1', employeeName: '', isLeader: true },
      { employeeId: 'emp-6', employeeName: '' }
    ],
    notes: 'متابعة النظافة والتأكد من تواجد الإشراف'
  },
  // Tuesday
  {
    id: 'duty-7',
    day: 'Tuesday',
    shiftType: 'first_recess',
    zone: 'الساحات والملاعب الرياضية',
    assignedEmployees: [
      { employeeId: 'emp-4', employeeName: '', isLeader: true },
      { employeeId: 'emp-7', employeeName: '' }
    ],
    notes: 'منع التجمعات والمخالفات'
  },
  // Wednesday
  {
    id: 'duty-8',
    day: 'Wednesday',
    shiftType: 'morning_assembly',
    zone: 'طابور الصباح والساحة العامة',
    assignedEmployees: [
      { employeeId: 'emp-2', employeeName: '', isLeader: true },
      { employeeId: 'emp-8', employeeName: '' }
    ],
    notes: 'النشاط الرياضي الصباحي'
  },
  // Thursday
  {
    id: 'duty-9',
    day: 'Thursday',
    shiftType: 'dismissal',
    zone: 'بوابة الانصراف الرئيسية والباصات',
    assignedEmployees: [
      { employeeId: 'emp-1', employeeName: '', isLeader: true },
      { employeeId: 'emp-5', employeeName: '' }
    ],
    notes: 'انصراف نهاية الأسبوع وتنظيم الخروج'
  }
];

export const initialDailySupervisionLogs: DailySupervisionLog[] = [
  {
    id: 'log-1',
    date: new Date().toISOString().split('T')[0],
    day: 'Sunday',
    dutyId: 'duty-1',
    zone: 'طابور الصباح والاصطفاف والساحة الرئيسية',
    shiftType: 'morning_assembly',
    employeeId: 'emp-1',
    employeeName: '',
    status: 'present',
    notes: 'تمت المناوبة والاشراف بنجاح'
  },
  {
    id: 'log-2',
    date: new Date().toISOString().split('T')[0],
    day: 'Sunday',
    dutyId: 'duty-1',
    zone: 'طابور الصباح والاصطفاف والساحة الرئيسية',
    shiftType: 'morning_assembly',
    employeeId: 'emp-2',
    employeeName: '',
    status: 'present'
  }
];

const todayYearMonth = new Date().toISOString().substring(0, 7);

export const initialAcademicEvents = [
  {
    id: 'event-1',
    title: 'اجتماع مجلس المعلمين والإدارة المدرسية',
    type: 'meeting' as const,
    startDate: `${todayYearMonth}-05`,
    endDate: `${todayYearMonth}-05`,
    startTime: '09:30',
    endTime: '11:00',
    location: 'قاعة الاجتماعات الرئيسية / مسرح المدرسة',
    description: 'مناقشة خطة سير الدراسة ومتابعة نتائج الطلاب وتقارير التأخير والحصص.',
    targetAudience: 'all' as const,
    notifyBeforeHours: 24,
    createdBy: 'إدارة المدرسة'
  },
  {
    id: 'event-2',
    title: 'ورشة عمل: استراتيجيات التعلم النشط والتقنية',
    type: 'workshop' as const,
    startDate: `${todayYearMonth}-12`,
    endDate: `${todayYearMonth}-12`,
    startTime: '10:00',
    endTime: '12:00',
    location: 'معمل الحاسب الآلي والابتكار',
    description: 'ورشة تطوير مهني للكادر التعليمي حول أدوات التعليم الرقمي الحديثة.',
    targetAudience: 'teachers' as const,
    notifyBeforeHours: 12,
    createdBy: 'مشرف التطوير المهني'
  },
  {
    id: 'event-3',
    title: 'بداية اختبارات منتصف الفصل الدراسي الثاني',
    type: 'exam' as const,
    startDate: `${todayYearMonth}-18`,
    endDate: `${todayYearMonth}-22`,
    startTime: '07:30',
    endTime: '11:30',
    location: 'قاعات الاختبارات والفصول الدراسية',
    description: 'انطلاق الاختبارات التحريرية الشفهية والتحريرية لجميع الصفوف.',
    targetAudience: 'all' as const,
    notifyBeforeHours: 48,
    createdBy: 'لجنة الاختبارات والكنترول'
  },
  {
    id: 'event-4',
    title: 'إجازة نهاية أسبوع مطولة',
    type: 'holiday' as const,
    startDate: `${todayYearMonth}-25`,
    endDate: `${todayYearMonth}-26`,
    description: 'إجازة مطولة رسمية لكافة الطلاب والكادر التعليمي والإداري.',
    targetAudience: 'all' as const,
    notifyBeforeHours: 24,
    createdBy: 'وزارة التعليم'
  }
];


