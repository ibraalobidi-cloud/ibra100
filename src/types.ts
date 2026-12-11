export type EmployeeRole = 
  | 'teacher_m' 
  | 'teacher_f' 
  | 'admin_m' 
  | 'admin_f' 
  | 'vice_principal' 
  | 'student_counselor' 
  | 'special_education' 
  | 'teacher' 
  | 'admin';

export type SchoolStage = 'ابتدائي' | 'متوسط' | 'ثانوي';

export type DelayReasonCategory = 'traffic' | 'health' | 'family' | 'official_permission' | 'weather' | 'other';

export type AttendanceStatus = 'on_time' | 'late' | 'excused' | 'absent' | 'no_checkout';

export type DayOfWeek = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday';

export interface Employee {
  id: string;
  nationalId: string;
  name: string;
  role: EmployeeRole;
  subject: string; // المادة أو التخصص
  phone: string;
  email: string;
  maxPeriodsPerWeek: number; // نصاب الحصص الأسبوعي
  status: 'active' | 'inactive';
  notes?: string;
  joinedDate: string;
  avatarColor?: string;
  hasSignedTardinessPledge?: boolean;
  tardinessPledgeDate?: string;
}

export interface Classroom {
  id: string;
  name: string; // مثلاً: الصف الأول الابتدائي (1/أ)
  gradeLevel: string; // مثلاً: الصف الأول
  stage: SchoolStage; // ابتدائي / متوسط / ثانوي
}

export interface TimetableSlot {
  id: string;
  day: DayOfWeek;
  periodNumber: number; // 1 to 7
  classId: string;
  className: string;
  employeeId: string;
  employeeName: string;
  subject: string;
  room?: string;
}

// سجل الخطابات الرسمية الصادرة (لفت نظر / حسم / عدم انصراف / عام)
export type IssuedNoticeType = 'warning' | 'deduction' | 'no_checkout' | 'general';

export interface IssuedNotice {
  id: string;
  employeeId: string;
  employeeName: string;
  type: IssuedNoticeType;
  referenceNumber: string;
  issueDate: string; // YYYY-MM-DD
  period: string; // الفترة التي بُني عليها الخطاب، مثل "شهر 2026-11" أو "كامل السجل"
  totalLateMinutes?: number;
  /** أيام التأخير (معرّفات السجلات) التي شملها الخطاب؛ تُستخدم لاستبعاد الأيام المحسومة من إشعارات الحسم اللاحقة */
  recordIds?: string[];
  channel: 'print' | 'whatsapp';
  issuedAt: string; // ISO
  issuedBy?: string;
}

export const ISSUED_NOTICE_LABELS: Record<IssuedNoticeType, string> = {
  warning: 'لفت نظر (تأخير)',
  deduction: 'حسم',
  no_checkout: 'لفت نظر (عدم انصراف)',
  general: 'لفت نظر عام',
};

// سجل شهادات الشكر الصادرة (يُحفظ في وثيقة مستقلة ولا يمس سجل الخطابات)
export interface IssuedCertificate {
  id: string;
  employeeId: string;
  employeeName: string;
  referenceNumber: string;
  issueDate: string; // YYYY-MM-DD
  reason: string;
  channel: 'print' | 'whatsapp';
  issuedAt: string; // ISO
  issuedBy?: string;
}

export interface MorningAttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  employeeId: string;
  employeeName: string;
  arrivalTime: string; // e.g. "07:42"
  departureTime?: string; // e.g. "13:30"
  scheduledTime: string; // e.g. "07:15"
  status: AttendanceStatus;
  delayMinutes: number;
  reasonCategory: DelayReasonCategory;
  reasonDetails?: string;
  isApproved: boolean; // عذر مقبول / غير مقبول
  recordedBy?: string;
  hasNoCheckout?: boolean;
}

export interface SubstituteAssignment {
  id: string;
  date: string; // YYYY-MM-DD
  day: DayOfWeek;
  periodNumber: number; // 1 to 7
  classId: string;
  className: string;
  subject: string;
  absentTeacherId: string;
  absentTeacherName: string;
  substituteTeacherId: string;
  substituteTeacherName: string;
  isPending?: boolean;
  absenceReason?: string;
  notes?: string;
  createdAt: string;
}

export interface SupervisionDuty {
  id: string;
  day: DayOfWeek;
  shiftType: 'morning_assembly' | 'first_recess' | 'second_recess' | 'dismissal' | 'general_corridors' | 'daily_admin_supervision';
  zone: string; // المنطقة أو الموقع
  assignedEmployees: {
    employeeId: string;
    employeeName: string;
    isLeader?: boolean;
  }[];
  notes?: string;
}

export interface DailySupervisionLog {
  id: string;
  date: string; // YYYY-MM-DD
  day: DayOfWeek;
  dutyId: string;
  zone: string;
  shiftType: string;
  employeeId: string;
  employeeName: string;
  status: 'present' | 'absent' | 'substituted';
  substituteEmployeeId?: string;
  substituteEmployeeName?: string;
  notes?: string;
}

export type AcademicEventType = 'holiday' | 'exam' | 'meeting' | 'workshop' | 'event' | 'other';

export interface AcademicEvent {
  id: string;
  title: string;
  type: AcademicEventType;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  startTime?: string; // HH:MM (e.g. "09:30")
  endTime?: string; // HH:MM
  location?: string;
  description?: string;
  targetAudience?: 'all' | 'teachers' | 'students' | 'admins';
  notifyBeforeHours?: number; // e.g., 24 hours or 1 hour before
  isNotificationSent?: boolean;
  createdBy?: string;
}

export interface VacantEmailAlert {
  id: string;
  sender: string;
  recipient: string;
  subject: string;
  date: string;
  time: string;
  periodNumber: number;
  className: string;
  subjectName: string;
  absentTeacherName: string;
  startTime: string;
  body: string;
  status: 'unread' | 'read';
  actionTaken?: boolean;
}

export interface SchoolSettings {
  schoolName: string;
  academicYear: string;
  principalName?: string;
  principalSignatureUrl?: string; // صورة توقيع المدير (تظهر في شهادات الشكر)
  reportPreparerName?: string; // اسم معد التقرير
  logoUrl?: string; // رابط أو مسار الشعار الخاص بالمدرسة/المنصة (يظهر في التقارير المطبوعة)
  appLogoUrl?: string; // شعار التطبيق في القائمة الجانبية (مستقل عن شعار التقارير)
  morningStartTime: string; // e.g. "07:00" (وقت الوصول وبداية الدوام الافتراضي)
  defaultDepartureTime?: string; // e.g. "13:00" (وقت الانصراف التلقائي الافتراضي 1:00 م، قابل للتعديل لمن لم يسجل انصراف)
  autoApplyDefaultDeparture?: boolean; // تفعيل التطبيق التلقائي لوقت الانصراف لمن لم يسجل
  lateGracePeriodMinutes: number; // e.g. 5 mins
  periodsCount: number; // e.g. 7
  periodDurationMinutes: number; // e.g. 45
  enableSoundNotifications?: boolean; // تفعيل/تعطيل الصوت عند ظهور إشعار جديد
  notifyAdminOnLateAttendance?: boolean; // إرسال إشعار للمدير فور تسجيل موظف كـ 'متأخر'
  announcementText?: string;
  announcementType?: 'info' | 'warning' | 'emergency';
  isAnnouncementActive?: boolean;
}

export type UserRole = 'admin' | 'receptionist' | 'teacher' | 'staff';

export interface UserSession {
  role: UserRole;
  employeeId?: string; // المعلم المرتبط في حال اختيار دور المعلم
  userName: string;
  userId?: string;
  email?: string;
  isIndependentAdmin?: boolean; // مسؤول نظام مستقل (معزول الصلاحيات في إدارة المستخدمين)
  isPrimaryAdmin?: boolean; // المدير الرئيسي المالك للنظام
  dataOwnerId?: string; // صاحب البيانات التي يعمل عليها الحساب (نفسه أو الحساب الذي أضافه)
}


export interface SystemAccount {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  employeeId?: string;
  createdAt: string;
  createdBy?: string; // معرف المدير الذي قام بإضافة الحساب
  creatorEmail?: string; // بريد المدير الذي قام بالإضافة
  createdByName?: string; // اسم المدير الذي قام بالإضافة
  isIndependentAdmin?: boolean; // مسؤول نظام مستقل لا يطلع إلا على من يضيفهم
  isPrimaryAdmin?: boolean; // المدير العام الرئيسي
}
