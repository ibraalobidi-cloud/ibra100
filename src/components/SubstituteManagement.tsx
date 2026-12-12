import React, { useState, useMemo } from 'react';
import { 
  UserRoundX, 
  CheckCheck, 
  Timer, 
  AlertCircle, 
  UserRoundPlus, 
  Printer, 
  CalendarRange, 
  Wand2, 
  Trash2, 
  Search, 
  BookOpen, 
  ArrowRight,
  FileText,
  BadgeCheck,
  ShieldAlert,
  AlertTriangle,
  HelpCircle,
  MailCheck,
  MessageSquare,
  Sparkles,
  Scale,
  Smartphone,
  Copy,
  Check,
  Info,
  Layers,
  Send
} from 'lucide-react';
import { 
  Employee, 
  TimetableSlot, 
  SubstituteAssignment, 
  MorningAttendanceRecord, 
  DayOfWeek, 
  SchoolSettings, 
  SupervisionDuty 
} from '../types';
import { DAYS_MAP, isTeacherRole } from '../utils/helpers';
import { detectUncoveredPeriods, getTodayDayName, isSchoolDay, nextSchoolDateStr } from '../utils/vacantAlerts';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';
import { TFormatNoticeModal, TNoticeItem } from './TFormatNoticeModal';
import { 
  getRankedSubstituteCandidates, 
  executeSmartOneClickSubstitution, 
  calculateTeacherSubstituteCredits,
  generateTFormatTextMessage,
  RankedCandidate,
  TeacherSubstituteCredit
} from '../utils/smartSubstitutionService';

interface SubstituteManagementProps {
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  substituteAssignments: SubstituteAssignment[];
  attendanceRecords: MorningAttendanceRecord[];
  settings: SchoolSettings;
  supervisionDuties?: SupervisionDuty[];
  initialAbsentTeacherId?: string;
  onAddSubstituteAssignment: (assignment: Omit<SubstituteAssignment, 'id' | 'createdAt'>) => void;
  onAddMultipleSubstituteAssignments?: (assignments: Omit<SubstituteAssignment, 'id' | 'createdAt'>[]) => void;
  onDeleteSubstituteAssignment: (id: string) => void;
  onOpenEmailAlertsModal?: () => void;
  onSimulate10MinAlert?: () => void;
  vacantEmailAlertsCount?: number;
}

export const SubstituteManagement: React.FC<SubstituteManagementProps> = ({
  employees,
  timetableSlots,
  substituteAssignments,
  attendanceRecords,
  settings,
  supervisionDuties = [],
  initialAbsentTeacherId = '',
  onAddSubstituteAssignment,
  onAddMultipleSubstituteAssignments,
  onDeleteSubstituteAssignment,
  onOpenEmailAlertsModal,
  onSimulate10MinAlert,
  vacantEmailAlertsCount = 0,
}) => {
  // التاريخ الافتراضي: اليوم بالتوقيت المحلي، وفي الجمعة/السبت أول يوم دراسي قادم
  const [selectedDate, setSelectedDate] = useState<string>(() => nextSchoolDateStr());
  const getDayFromDate = (dateStr: string): DayOfWeek => getTodayDayName(dateStr);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getDayFromDate(selectedDate));
  const isWeekendDate = !isSchoolDay(selectedDate);
  const [selectedAbsentTeacherId, setSelectedAbsentTeacherId] = useState<string>(initialAbsentTeacherId);
  const [absenceReason, setAbsenceReason] = useState<string>('إجازة مرضية');
  const [notes, setNotes] = useState<string>('');

  // Main Tab: 'assignments' (إسناد الحصص) or 'credits' (كشف رصيد الاحتياط والتوزيع المتساوي)
  const [activeMainTab, setActiveMainTab] = useState<'assignments' | 'credits'>('assignments');

  // Search & Filter in logged assignments
  const [logSearchTerm, setLogSearchTerm] = useState('');
  const [creditSearchTerm, setCreditSearchTerm] = useState('');

  // T-Format Notice Modal State (إشعار المعلم بديلاً فوراً)
  const [isTModalOpen, setIsTModalOpen] = useState(false);
  const [tNoticesQueue, setTNoticesQueue] = useState<TNoticeItem[]>([]);
  const [tModalTitle, setTModalTitle] = useState('إشعار المعلم البديل فوراً (رسالة T النصية)');

  // Slip print state
  const [printedSlipAssignment, setPrintedSlipAssignment] = useState<SubstituteAssignment | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Filter teachers
  const teachers = useMemo(() => employees.filter(e => isTeacherRole(e.role)), [employees]);

  // Filter assignments for selected date
  const todaysAssignments = useMemo(
    () => substituteAssignments.filter(a => a.date === selectedDate),
    [substituteAssignments, selectedDate]
  );
  // الإسنادات الفعلية فقط (بدون السجلات المؤقتة «بانتظار الإسناد»)
  const todaysRealAssignments = useMemo(
    () => todaysAssignments.filter(a => !a.isPending && a.substituteTeacherId !== 'pending'),
    [todaysAssignments]
  );

  // Absent teacher's slots for the selected day
  const absentTeacherSlots = useMemo(() => {
    if (!selectedAbsentTeacherId || isWeekendDate) return [];
    return timetableSlots.filter(s => s.employeeId === selectedAbsentTeacherId && s.day === selectedDay);
  }, [selectedAbsentTeacherId, timetableSlots, selectedDay, isWeekendDate]);

  const selectedAbsentTeacher = useMemo(
    () => employees.find(e => e.id === selectedAbsentTeacherId),
    [employees, selectedAbsentTeacherId]
  );

  // Compute teacher credits
  const teacherCredits = useMemo(
    () => calculateTeacherSubstituteCredits(employees, substituteAssignments, timetableSlots, selectedDay, selectedDate),
    [employees, substituteAssignments, timetableSlots, selectedDay, selectedDate]
  );

  // Uncovered alerts for today
  const uncoveredAlerts = useMemo(
    () => detectUncoveredPeriods(timetableSlots, substituteAssignments, attendanceRecords, employees, selectedDate),
    [timetableSlots, substituteAssignments, attendanceRecords, employees, selectedDate]
  );

  // Open T-Notice Modal helper
  const triggerImmediateTNotice = (
    assignment: Omit<SubstituteAssignment, 'id' | 'createdAt'> & { id?: string },
    title = 'إشعار المعلم البديل فوراً (رسالة T النصية)'
  ) => {
    const subTeacher = employees.find(e => e.id === assignment.substituteTeacherId);
    const absTeacher = employees.find(e => e.id === assignment.absentTeacherId);
    
    setTNoticesQueue([
      {
        assignment,
        substituteTeacher: subTeacher,
        absentTeacher: absTeacher,
      }
    ]);
    setTModalTitle(title);
    setIsTModalOpen(true);
  };

  // 1-Click Substitution for a single slot
  const handleAssignSingleSlot = (slot: TimetableSlot, candidateEmp: Employee) => {
    // Remove existing pending assignment if any
    const pendingAssignment = todaysAssignments.find(
      a => a.periodNumber === slot.periodNumber && a.absentTeacherId === selectedAbsentTeacherId && a.isPending
    );
    if (pendingAssignment) {
      onDeleteSubstituteAssignment(pendingAssignment.id);
    }

    const newAssignmentData: Omit<SubstituteAssignment, 'id' | 'createdAt'> = {
      date: selectedDate,
      day: selectedDay,
      periodNumber: slot.periodNumber,
      classId: slot.classId,
      className: slot.className,
      subject: slot.subject,
      absentTeacherId: selectedAbsentTeacherId,
      absentTeacherName: selectedAbsentTeacher?.name || slot.employeeName,
      substituteTeacherId: candidateEmp.id,
      substituteTeacherName: candidateEmp.name,
      absenceReason,
      notes: notes || 'إسناد معتمد (توزيع رصيد الاحتياط)',
      isPending: false,
    };

    onAddSubstituteAssignment(newAssignmentData);

    // Prompt immediate T-Message Modal
    triggerImmediateTNotice(newAssignmentData, `✅ تم اعتماد البديل بنجاح - إشعار الحصة (${slot.periodNumber})`);
  };

  // 1-Click Smart Substitution for the currently selected absent teacher (All their periods today)
  const handleSmartOneClickForSelectedTeacher = () => {
    if (!selectedAbsentTeacher || absentTeacherSlots.length === 0) return;

    const result = executeSmartOneClickSubstitution(
      absentTeacherSlots,
      selectedDate,
      selectedDay,
      selectedAbsentTeacher.id,
      selectedAbsentTeacher.name,
      absenceReason,
      notes,
      settings.schoolName,
      employees,
      timetableSlots,
      substituteAssignments,
      supervisionDuties,
      attendanceRecords
    );

    if (result.newAssignments.length === 0) {
      alert('لم يتم العثور على حصص غير مسندة أو لم يتوفر معلمون شاغرون لهذه الحصص.');
      return;
    }

    // Add assignments (batch or sequential)
    if (onAddMultipleSubstituteAssignments) {
      onAddMultipleSubstituteAssignments(result.newAssignments);
    } else {
      result.newAssignments.forEach(assignment => {
        onAddSubstituteAssignment(assignment);
      });
    }

    // Prepare T-Notices queue
    const noticesList: TNoticeItem[] = result.notifications.map(item => ({
      assignment: item.assignment,
      substituteTeacher: item.substituteTeacher,
      absentTeacher: selectedAbsentTeacher,
      customTMessage: item.tMessageText,
    }));

    setTNoticesQueue(noticesList);
    setTModalTitle(`⚡ تم الاستبدال الذكي بنقرة واحدة (${result.newAssignments.length} حصص)`);
    setIsTModalOpen(true);
  };

  // 1-Click Smart Substitution for ALL uncovered slots today
  const handleSmartOneClickBulkAllUncovered = () => {
    if (uncoveredAlerts.length === 0) return;

    // Convert uncovered alerts to virtual timetable slots
    const targetSlots: TimetableSlot[] = uncoveredAlerts.map(alert => ({
      id: alert.id,
      day: selectedDay,
      periodNumber: alert.periodNumber,
      classId: alert.classId,
      className: alert.className,
      subject: alert.subject,
      employeeId: alert.absentTeacherId || 'unassigned',
      employeeName: alert.absentTeacherName || 'معلم غائب',
    }));

    // Group by absent teacher
    const groups = new Map<string, TimetableSlot[]>();
    targetSlots.forEach(s => {
      const list = groups.get(s.employeeId) || [];
      list.push(s);
      groups.set(s.employeeId, list);
    });

    const allNewAssignments: Omit<SubstituteAssignment, 'id' | 'createdAt'>[] = [];
    const allNotices: TNoticeItem[] = [];

    // Simulate assignments sequentially to update loads
    let currentSubstituteAssignments = [...substituteAssignments];

    groups.forEach((slots, teacherId) => {
      const teacherObj = employees.find(e => e.id === teacherId);
      const teacherName = teacherObj?.name || (slots[0] ? slots[0].employeeName : 'معلم غائب');

      const result = executeSmartOneClickSubstitution(
        slots,
        selectedDate,
        selectedDay,
        teacherId,
        teacherName,
        'تغطية الحصص الشاغرة اليوم',
        'استبدال ذكي شامل بنقرة واحدة',
        settings.schoolName,
        employees,
        timetableSlots,
        currentSubstituteAssignments,
        supervisionDuties,
        attendanceRecords
      );

      result.newAssignments.forEach(item => {
        allNewAssignments.push(item);
        currentSubstituteAssignments.push({
          ...item,
          id: `sim-${Date.now()}-${Math.random()}`,
          createdAt: new Date().toISOString(),
        });
      });

      result.notifications.forEach(n => {
        allNotices.push({
          assignment: n.assignment,
          substituteTeacher: n.substituteTeacher,
          absentTeacher: teacherObj,
          customTMessage: n.tMessageText,
        });
      });
    });

    if (allNewAssignments.length === 0) {
      alert('لم يتم العثور على معلمين شاغرين لتغطية الحصص الشاغرة.');
      return;
    }

    if (onAddMultipleSubstituteAssignments) {
      onAddMultipleSubstituteAssignments(allNewAssignments);
    } else {
      allNewAssignments.forEach(a => onAddSubstituteAssignment(a));
    }

    setTNoticesQueue(allNotices);
    setTModalTitle(`⚡ تم الاستبدال الذكي لجميع الحصص الشاغرة (${allNewAssignments.length} حصة)`);
    setIsTModalOpen(true);
  };

  // Stats calculation
  const totalSubstitutionsCount = todaysRealAssignments.length;
  const uniqueSubstitutedTeachers = new Set(todaysRealAssignments.map(a => a.substituteTeacherId)).size;
  const uniqueAbsentTeachers = new Set(todaysAssignments.map(a => a.absentTeacherId)).size;

  const handlePrintDailyReport = () => {
    setIsPrintModalOpen(true);
  };

  const handleOpenTNoticeForExisting = (assignment: SubstituteAssignment) => {
    triggerImmediateTNotice(assignment, `إشعار المعلم البديل (رسالة T النصية) - الحصة ${assignment.periodNumber}`);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-emerald-50/80 via-white to-white dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900 rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4 text-amber-500 animate-pulse" />
            <span>نظام التوزيع الذكي للرصيد لحصص الانتظار (الاستبدال بنقرة واحدة)</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            إسناد حصص الانتظار والتوزيع المتساوي للرصيد
          </h2>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            اقتراح أفضل المعلمين الشاغرين استناداً إلى رصيد الاحتياط بالتساوي وإرسال إشعار فوري بنموذج T
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {onOpenEmailAlertsModal && (
            <button
              onClick={onOpenEmailAlertsModal}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-sm relative"
              title="عرض سجل إشعارات البريد الإلكتروني للمدير (مرور 10 دقائق على الحصة الشاغرة)"
            >
              <MailCheck className="w-4 h-4 text-rose-100" />
              <span>بريد إشعارات 10د</span>
              {vacantEmailAlertsCount > 0 && (
                <span className="px-1.5 py-0.5 bg-white text-rose-700 font-extrabold text-[10px] rounded-full animate-bounce">
                  {vacantEmailAlertsCount}
                </span>
              )}
            </button>
          )}

          {onSimulate10MinAlert && (
            <button
              onClick={onSimulate10MinAlert}
              className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="محاكاة إرسال تنبيه إيميل للمدير بمرور 10 دقائق على حصة شاغرة دون بديل"
            >
              <Wand2 className="w-3.5 h-3.5 text-amber-500" />
              <span>تجربة تنبيه 10د</span>
            </button>
          )}

          <button
            onClick={handlePrintDailyReport}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كشف الانتظار</span>
          </button>
        </div>
      </div>

      {/* Main Tabs: Substitution vs Reserve Credits */}
      <div className="flex border-b border-slate-200 bg-white rounded-xl p-1 shadow-2xs gap-1">
        <button
          onClick={() => setActiveMainTab('assignments')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
            activeMainTab === 'assignments'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>إسناد حصص الانتظار والاستبدال الذكي</span>
        </button>
        <button
          onClick={() => setActiveMainTab('credits')}
          className={`flex-1 py-2.5 px-4 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
            activeMainTab === 'credits'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          <Scale className="w-4 h-4" />
          <span>كشف رصيد الاحتياط والتوزيع المتساوي للمعلمين ({teachers.length})</span>
        </button>
      </div>

      {activeMainTab === 'assignments' && (
        <div className="space-y-6">
          {/* Top Controls & Metrics */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Metric 1 */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
                <UserRoundX className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-500 font-medium block">المعلمون الغائبون (اليوم)</span>
                <span className="text-xl font-bold text-slate-900">{uniqueAbsentTeachers} معلم</span>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
                <CheckCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-500 font-medium block">إجمالي حصص التغطية اليوم</span>
                <span className="text-xl font-bold text-slate-900">{totalSubstitutionsCount} حصة</span>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
                <Scale className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs text-slate-500 font-medium block">المعلمون المكلفون بالبدائل</span>
                <span className="text-xl font-bold text-slate-900">{uniqueSubstitutedTeachers} معلم</span>
              </div>
            </div>

            {/* Date & Day selector */}
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-2">
              <label className="text-xs font-bold text-slate-700 block flex items-center gap-1">
                <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                <span>تاريخ اليوم واليوم الأسبوعي:</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    const dateVal = e.target.value;
                    setSelectedDate(dateVal);
                    setSelectedDay(getDayFromDate(dateVal));
                  }}
                  className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
                />
                <span className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center border ${isWeekendDate ? 'bg-amber-50 text-amber-800 border-amber-300' : 'bg-emerald-50 text-emerald-800 border-emerald-200'}`}>
                  {isWeekendDate ? 'عطلة' : DAYS_MAP[selectedDay]?.ar}
                </span>
              </div>
              {isWeekendDate && (
                <p className="text-[11px] text-amber-700 font-semibold">التاريخ المختار يوم عطلة (جمعة/سبت) — اختر يوماً دراسياً.</p>
              )}
            </div>
          </div>

          {/* Master 1-Click Banner for all uncovered slots */}
          {uncoveredAlerts.length > 0 && (
            <div className="bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-amber-500/10 border-2 border-dashed border-rose-400/60 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-rose-700 font-extrabold text-sm">
                    <AlertTriangle className="w-5 h-5 text-rose-600 animate-bounce" />
                    <span>تنبيه عاجل: يوجد ({uncoveredAlerts.length}) حصة شاغرة أو متأثرة بالغياب/التأخر اليوم بدون بديل!</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    يمكنك إسناد وتوزيع جميع الحصص الشاغرة فوراً على المعلمين الشاغرين بالتساوي بنقرة واحدة
                  </p>
                </div>

                <button
                  onClick={handleSmartOneClickBulkAllUncovered}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-md transition-all shrink-0 hover:scale-102"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>⚡ الاستبدال الذكي لجميع الحصص الشاغرة بنقرة واحدة</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                {uncoveredAlerts.map(alert => (
                  <div 
                    key={alert.id}
                    className="bg-white p-3 rounded-xl border border-rose-200 shadow-2xs flex items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-black text-slate-900">
                        <span className="px-2 py-0.5 bg-rose-100 text-rose-800 rounded text-[11px]">
                          الحصة {alert.periodNumber}
                        </span>
                        <span>{alert.className}</span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        المادة: <strong className="text-slate-800">{alert.subject}</strong>
                      </p>
                      {alert.absentTeacherName && (
                        <p className="text-[10px] text-rose-600 font-bold">
                          المعلم الغائب: {alert.absentTeacherName}
                        </p>
                      )}
                    </div>

                    {alert.absentTeacherId && (
                      <button
                        onClick={() => setSelectedAbsentTeacherId(alert.absentTeacherId!)}
                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold rounded-lg shrink-0 transition-all shadow-2xs"
                      >
                        معاينة وإسناد
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Main Grid: Absent Teacher Selection & Slots Allocation */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: Teacher Picker */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <UserRoundX className="w-4 h-4 text-rose-500" />
                  <span>1. تحديد المعلم الغائب أو المتأخر</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">اختر المعلم للاطلاع على حصصه وتكليف البدلاء الشاغرين</p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">المعلم:</label>
                  <select
                    value={selectedAbsentTeacherId}
                    onChange={(e) => setSelectedAbsentTeacherId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- اختر المعلم الغائب / المتأخر --</option>
                    {teachers.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subject})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">سبب الغياب / التغطية:</label>
                  <select
                    value={absenceReason}
                    onChange={(e) => setAbsenceReason(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="إجازة مرضية">إجازة مرضية</option>
                    <option value="تأخير صباحي">تأخير صباحي (تغطية الحصص الأولى)</option>
                    <option value="استئذان طارئ">استئذان طارئ / شخصي</option>
                    <option value="غياب بدون عذر">غياب بدون عذر</option>
                    <option value="مهمة رسمية خارجي">مهمة رسمية / دورة تدريبية</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1">ملاحظات التكليف (اختياري):</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="أكتب أي تعليمات إضافية للمعلم البديل..."
                    rows={2}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500 resize-none"
                  />
                </div>
              </div>

              {selectedAbsentTeacher && (
                <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-xs text-rose-900 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold flex items-center gap-1 text-rose-800">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                      <span>{selectedAbsentTeacher.name}</span>
                    </p>
                    <span className="text-[11px] px-2 py-0.5 bg-rose-200/80 rounded font-bold">
                      {selectedAbsentTeacher.subject}
                    </span>
                  </div>
                  <p className="text-slate-600 text-[11px]">
                    حصص المعلم يوم ({DAYS_MAP[selectedDay]?.ar}):{' '}
                    <strong className="text-rose-700 font-bold">{absentTeacherSlots.length} حصص</strong>
                  </p>

                  {absentTeacherSlots.length > 0 && (
                    <button
                      onClick={handleSmartOneClickForSelectedTeacher}
                      className="w-full mt-2 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all shadow-sm"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      <span>⚡ الاستبدال الذكي بنقرة واحدة لجميع حصصه</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Column 2 & 3: Slots & Smart Recommendations */}
            <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
              <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    <span>2. حصص المعلم وتوزيع البدلاء الشاغرين بالتساوي</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    يتم اقتراح البدلاء تلقائياً بناءً على: الشغور في الحصة + رصيد الاحتياط بالتساوي + التخصص
                  </p>
                </div>

                {selectedAbsentTeacherId && absentTeacherSlots.length > 0 && (
                  <button
                    onClick={handleSmartOneClickForSelectedTeacher}
                    className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>الاستبدال بنقرة واحدة</span>
                  </button>
                )}
              </div>

              {isWeekendDate ? (
                <div className="p-8 text-center bg-amber-50 rounded-2xl border border-amber-200">
                  <CalendarRange className="w-8 h-8 text-amber-500 mx-auto mb-2" />
                  <p className="text-xs font-bold text-amber-900">التاريخ المختار ({selectedDate}) يوم عطلة نهاية الأسبوع</p>
                  <p className="text-[11px] text-amber-700 mt-1">لا توجد حصص للإسناد. اختر تاريخ يوم دراسي (الأحد - الخميس).</p>
                </div>
              ) : !selectedAbsentTeacherId ? (
                <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-3">
                  <UserRoundX className="w-10 h-10 text-slate-300 mx-auto" />
                  <p className="text-xs text-slate-600 font-medium">الرجاء اختيار المعلم الغائب أو المتأخر من القائمة للبدء</p>
                </div>
              ) : absentTeacherSlots.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
                  <CheckCheck className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="text-xs font-bold text-slate-800">لا يوجد حصص مسجلة للمعلم ({selectedAbsentTeacher?.name}) يوم {DAYS_MAP[selectedDay]?.ar}</p>
                  <p className="text-[11px] text-slate-500 mt-1">المعلم لا يملك أي جدول دراسي في هذا اليوم المحدد.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {absentTeacherSlots.map(slot => {
                    const rankedCandidates = getRankedSubstituteCandidates(
                      slot.periodNumber,
                      slot.subject,
                      selectedAbsentTeacherId,
                      selectedDate,
                      selectedDay,
                      employees,
                      timetableSlots,
                      substituteAssignments,
                      supervisionDuties,
                      undefined,
                      attendanceRecords
                    );

                    // السجل المؤقت «بانتظار الإسناد» لا يُعد إسناداً: تظهر الحصة شاغرة مع المرشحين
                    const existingAssignment = todaysRealAssignments.find(
                      a => a.absentTeacherId === selectedAbsentTeacherId && a.periodNumber === slot.periodNumber
                    );

                    const topCandidate = rankedCandidates[0];

                    return (
                      <div 
                        key={slot.id} 
                        className={`p-4 rounded-xl border transition-all ${
                          existingAssignment
                            ? 'bg-emerald-50/50 border-emerald-300/80 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-emerald-300'
                        }`}
                      >
                        {/* Slot header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 bg-slate-900 text-white rounded-lg text-xs font-black">
                              الحصة {slot.periodNumber}
                            </span>
                            <span className="font-bold text-slate-900 text-sm">{slot.className}</span>
                            <span className="text-xs text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-semibold">
                              {slot.subject}
                            </span>
                          </div>

                          {existingAssignment ? (
                            <div className="flex items-center gap-2 text-xs">
                              <span className="bg-emerald-600 text-white font-bold px-3 py-1 rounded-lg flex items-center gap-1.5">
                                <CheckCheck className="w-3.5 h-3.5" />
                                <span>تم إسناد البديل: {existingAssignment.substituteTeacherName}</span>
                              </span>

                              {/* T-Message Button */}
                              <button
                                onClick={() => handleOpenTNoticeForExisting(existingAssignment)}
                                className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold flex items-center gap-1 text-[11px] transition-colors"
                                title="عرض وإرسال رسالة T النصية الفورية"
                              >
                                <span className="font-mono font-black text-amber-300">T</span>
                                <span>رسالة T</span>
                              </button>

                              <button
                                onClick={() => onDeleteSubstituteAssignment(existingAssignment.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-100 rounded-lg transition-colors"
                                title="إلغاء الإسناد"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-amber-700 font-bold bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                <span>شاغرة بانتظار الإسناد</span>
                              </span>

                              {topCandidate && (
                                <button
                                  onClick={() => handleAssignSingleSlot(slot, topCandidate.candidate)}
                                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-xs transition-all"
                                  title="إسناد فوري للخيار الأفضل حسب التوزيع المتساوي للرصيد"
                                >
                                  <Sparkles className="w-3 h-3 text-amber-300" />
                                  <span>⚡ إسناد ذكي بنقرة واحدة</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Candidates List if not yet assigned */}
                        {!existingAssignment && (
                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                              <span className="flex items-center gap-1.5">
                                <Scale className="w-3.5 h-3.5 text-emerald-600" />
                                <span>المعلمون الشاغرون في الحصة {slot.periodNumber} (مرتبون حسب العدالة وأقل رصيد):</span>
                              </span>
                              <span className="text-emerald-700 font-bold">{rankedCandidates.length} معلم متاح</span>
                            </div>

                            {rankedCandidates.length === 0 ? (
                              <p className="text-xs text-rose-500 bg-rose-50 p-2.5 rounded-xl border border-rose-100">
                                لا يوجد معلمون شاغرون في الحصة {slot.periodNumber}. جميع المعلمين لديهم حصص مجدولة.
                              </p>
                            ) : (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                                {rankedCandidates.map((rc, rcIndex) => {
                                  const isTop = rcIndex === 0;
                                  const { candidate, totalSubstituteCredit, todaySubstituteCredit, isSameSubject, hasSupervisionToday, matchReasons } = rc;

                                  return (
                                    <div
                                      key={candidate.id}
                                      className={`p-3 rounded-xl border text-xs transition-all flex flex-col justify-between gap-2 ${
                                        isTop 
                                          ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400' 
                                          : isSameSubject
                                            ? 'bg-blue-50/50 border-blue-200'
                                            : 'bg-slate-50 border-slate-200'
                                      }`}
                                    >
                                      <div>
                                        <div className="flex items-center justify-between gap-1 flex-wrap mb-1">
                                          <span className="font-bold text-slate-900 text-[13px]">
                                            {candidate.name}
                                          </span>
                                          {isTop && (
                                            <span className="bg-amber-400 text-slate-950 text-[10px] px-2 py-0.5 rounded-md font-extrabold flex items-center gap-1 shadow-2xs">
                                              <Wand2 className="w-3 h-3" /> الخيار الأفضل
                                            </span>
                                          )}
                                          {isSameSubject && !isTop && (
                                            <span className="bg-blue-600 text-white text-[9px] px-1.5 py-0.5 rounded font-bold">
                                              نفس التخصص
                                            </span>
                                          )}
                                        </div>

                                        <p className="text-[11px] text-slate-600 flex items-center gap-2 flex-wrap">
                                          <span>التخصص: <strong>{candidate.subject}</strong></span>
                                          <span>•</span>
                                          <span className="text-emerald-800 font-bold bg-emerald-100/60 px-1.5 py-0.5 rounded">
                                            رصيد الاحتياط: {totalSubstituteCredit} حصة
                                          </span>
                                          {todaySubstituteCredit > 0 && (
                                            <span className="text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                              ({todaySubstituteCredit} اليوم)
                                            </span>
                                          )}
                                        </p>

                                        {/* Reasons tags */}
                                        <div className="flex flex-wrap gap-1 mt-1.5">
                                          {matchReasons.slice(0, 3).map((r, ri) => (
                                            <span 
                                              key={ri} 
                                              className="text-[10px] px-1.5 py-0.5 bg-white border border-slate-200 text-slate-600 rounded"
                                            >
                                              {r}
                                            </span>
                                          ))}
                                        </div>
                                      </div>

                                      <button
                                        onClick={() => handleAssignSingleSlot(slot, candidate)}
                                        className={`w-full py-1.5 font-bold rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 ${
                                          isTop
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                                            : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                                        }`}
                                      >
                                        <UserRoundPlus className="w-3.5 h-3.5" />
                                        <span>إسناد واعتماد البديل فوراً</span>
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Log Section: Daily Assigned Substitute Periods Log */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span>سجل حصص الانتظار والتغطية اليومية ({selectedDate})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">كشف الحصص المسندة مع خيارات إشعار المعلم بنموذج T الفوري</p>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  placeholder="بحث في سجل البدلاء..."
                  value={logSearchTerm}
                  onChange={e => setLogSearchTerm(e.target.value)}
                  className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {todaysAssignments.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200/60">
                <Timer className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs font-bold text-slate-700">لم يتم إسناد أي حصص انتظار لهذا اليوم بعد</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-right text-xs">
                  <thead>
                    <tr className="bg-emerald-800 text-white">
                      <th className="p-3 rounded-r-xl border-b border-emerald-700">الحصة</th>
                      <th className="p-3 border-b border-emerald-700">الفصل الدراسي</th>
                      <th className="p-3 border-b border-emerald-700">المعلم الغائب</th>
                      <th className="p-3 border-b border-emerald-700">المعلم البديل (المكلف)</th>
                      <th className="p-3 border-b border-emerald-700">المادة</th>
                      <th className="p-3 border-b border-emerald-700">سبب الغياب</th>
                      <th className="p-3 border-b border-emerald-700">الملاحظات</th>
                      <th className="p-3 rounded-l-xl border-b border-emerald-700 text-center print:hidden">إشعار T وإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {todaysAssignments
                      .filter(a => 
                        a.absentTeacherName.toLowerCase().includes(logSearchTerm.toLowerCase()) ||
                        a.substituteTeacherName.toLowerCase().includes(logSearchTerm.toLowerCase()) ||
                        a.className.toLowerCase().includes(logSearchTerm.toLowerCase())
                      )
                      .map(a => (
                        <tr key={a.id} className={`hover:bg-slate-50 transition-colors ${a.isPending ? 'bg-rose-50/50' : ''}`}>
                          <td className="p-3 font-bold text-slate-900">
                            <span className={`px-2.5 py-1 rounded-lg text-xs ${a.isPending ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>
                              الحصة {a.periodNumber}
                            </span>
                          </td>
                          <td className="p-3 font-semibold text-slate-800">{a.className}</td>
                          <td className="p-3 text-rose-700 font-bold">{a.absentTeacherName}</td>
                          <td className={`p-3 font-bold ${a.isPending ? 'text-rose-600 animate-pulse' : 'text-emerald-800'}`}>
                            {a.substituteTeacherName}
                          </td>
                          <td className="p-3 text-slate-700 font-medium">{a.subject}</td>
                          <td className="p-3 text-slate-600">{a.absenceReason || 'غير محدد'}</td>
                          <td className="p-3 text-slate-500 italic max-w-xs truncate">{a.notes || '-'}</td>
                          <td className="p-3 text-center print:hidden">
                            <div className="flex items-center justify-center gap-1.5">
                              {!a.isPending && (
                                <>
                                  {/* T-Notice Button */}
                                  <button
                                    onClick={() => handleOpenTNoticeForExisting(a)}
                                    className="px-2.5 py-1 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-2xs transition-transform hover:scale-102"
                                    title="إشعار فوري برسالة T (رقم الحصة، الفصل، والمعلم الغائب)"
                                  >
                                    <span className="font-mono font-black text-amber-300">T</span>
                                    <span>إشعار T</span>
                                  </button>
                                </>
                              )}

                              <button
                                onClick={() => onDeleteSubstituteAssignment(a.id)}
                                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                                title="حذف الإسناد"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Tab 2: Reserve Credit and Equality Overview (كشف رصيد الاحتياط والتوزيع المتساوي) */}
      {activeMainTab === 'credits' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-base">
                  كشف رصيد حصص الاحتياط والتوزيع المتساوي للمعلمين
                </h3>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                توزيع عادل وذكي: المعلم ذو الرصيد الأقل يحصل على الأولوية في التكليف لضمان التساوي بين الكادر التعليمي
              </p>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
              <input
                type="text"
                placeholder="بحث بالمعلم أو التخصص..."
                value={creditSearchTerm}
                onChange={e => setCreditSearchTerm(e.target.value)}
                className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 text-xs">
              <span className="text-emerald-700 font-bold block mb-1">المعلمون الأكثر جاهزية (رصيد شاغر)</span>
              <span className="text-xl font-black text-emerald-900">
                {teacherCredits.filter(c => c.fairnessStatus === 'priority').length} معلمين
              </span>
              <p className="text-[10px] text-emerald-600 mt-0.5">يحظون بالأولوية في الاستبدال الذكي</p>
            </div>

            <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 text-xs">
              <span className="text-blue-700 font-bold block mb-1">متوسط رصيد حصص الانتظار</span>
              <span className="text-xl font-black text-blue-900">
                {teacherCredits.length > 0 
                  ? (teacherCredits.reduce((acc, c) => acc + c.totalSubstituteCredit, 0) / teacherCredits.length).toFixed(1)
                  : 0} حصة / معلم
              </span>
              <p className="text-[10px] text-blue-600 mt-0.5">معدل التكليف الإجمالي بالمدرسة</p>
            </div>

            <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 text-xs">
              <span className="text-amber-700 font-bold block mb-1">إجمالي حصص الانتظار المسندة</span>
              <span className="text-xl font-black text-amber-900">
                {substituteAssignments.filter(a => !a.isPending).length} حصة
              </span>
              <p className="text-[10px] text-amber-600 mt-0.5">طوال العام الدراسي الحالي</p>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-emerald-800 text-white">
                  <th className="p-3 rounded-r-xl border-b border-emerald-700">#</th>
                  <th className="p-3 border-b border-emerald-700">اسم المعلم</th>
                  <th className="p-3 border-b border-emerald-700">التخصص</th>
                  <th className="p-3 border-b border-emerald-700">النصاب الأسبوعي</th>
                  <th className="p-3 border-b border-emerald-700">حصص اليوم ({DAYS_MAP[selectedDay]?.ar})</th>
                  <th className="p-3 border-b border-emerald-700">رصيد الاحتياط الكلي</th>
                  <th className="p-3 border-b border-emerald-700">احتياط اليوم</th>
                  <th className="p-3 rounded-l-xl border-b border-emerald-700">مؤشر العدالة والأولوية</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teacherCredits
                  .filter(c => 
                    c.employeeName.toLowerCase().includes(creditSearchTerm.toLowerCase()) ||
                    c.subject.toLowerCase().includes(creditSearchTerm.toLowerCase())
                  )
                  .sort((a, b) => a.totalSubstituteCredit - b.totalSubstituteCredit)
                  .map((tc, idx) => (
                    <tr key={tc.employeeId} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 text-slate-400 font-bold">{idx + 1}</td>
                      <td className="p-3 font-bold text-slate-900">{tc.employeeName}</td>
                      <td className="p-3 text-slate-700">{tc.subject}</td>
                      <td className="p-3 text-slate-600 font-semibold">{tc.weeklyTimetableLoad} حصة/أسبوع</td>
                      <td className="p-3 text-slate-600">{tc.todayTimetableLoad} حصص</td>
                      <td className="p-3 font-extrabold text-emerald-800 text-sm">
                        <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 rounded-md">
                          {tc.totalSubstituteCredit} حصة
                        </span>
                      </td>
                      <td className="p-3 text-slate-800 font-bold">
                        {tc.todaySubstituteCredit > 0 ? (
                          <span className="px-2 py-0.5 bg-amber-100 text-amber-800 rounded">
                            {tc.todaySubstituteCredit}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="p-3">
                        <span className={`px-2.5 py-1 rounded-full text-[11px] border ${tc.fairnessBadgeClass}`}>
                          {tc.fairnessLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* T-Format Notice Modal (إشعار المعلم فور اعتماد البديل) */}
      <TFormatNoticeModal
        isOpen={isTModalOpen}
        onClose={() => setIsTModalOpen(false)}
        notices={tNoticesQueue}
        settings={settings}
        title={tModalTitle}
      />

      {/* Daily Report Print Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title={`كشف تكليفات وتغطية حصص الانتظار اليومي`}
        subtitle={`التاريخ: ${selectedDate} | اليوم: ${DAYS_MAP[selectedDay]?.ar}`}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-4">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border">الحصة</th>
                <th className="p-2 border">الصف / الفصل</th>
                <th className="p-2 border">المادة</th>
                <th className="p-2 border">المعلم الغائب</th>
                <th className="p-2 border">المعلم المكلف بالبديل</th>
                <th className="p-2 border">سبب الغياب</th>
                <th className="p-2 border">ملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {todaysAssignments.length > 0 ? (
                todaysAssignments.map(a => (
                  <tr key={a.id}>
                    <td className="p-2 border font-bold">الحصة {a.periodNumber}</td>
                    <td className="p-2 border font-bold">{a.className}</td>
                    <td className="p-2 border">{a.subject}</td>
                    <td className="p-2 border text-rose-800 font-bold">{a.absentTeacherName}</td>
                    <td className="p-2 border text-emerald-800 font-bold">{a.substituteTeacherName}</td>
                    <td className="p-2 border">{a.absenceReason || 'غير محدد'}</td>
                    <td className="p-2 border text-slate-500">{a.notes || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400 font-bold">لا توجد تكليفات انتظار مسجلة لهذا اليوم.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>
    </div>
  );
};
