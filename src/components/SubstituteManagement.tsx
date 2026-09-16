import React, { useState } from 'react';
import { 
  UserX, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  UserPlus, 
  Printer, 
  Calendar, 
  Sparkles, 
  Trash2, 
  Search, 
  BookOpen, 
  ArrowRight,
  FileText,
  BadgeCheck,
  ShieldAlert,
  AlertTriangle,
  HelpCircle,
  Mail,
  MessageCircle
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
import { detectUncoveredPeriods, UncoveredPeriodAlert } from '../utils/vacantAlerts';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';

interface SubstituteManagementProps {
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  substituteAssignments: SubstituteAssignment[];
  attendanceRecords: MorningAttendanceRecord[];
  settings: SchoolSettings;
  academicEvents: AcademicEvent[];
  supervisionDuties?: SupervisionDuty[];
  onAddSubstituteAssignment: (assignment: Omit<SubstituteAssignment, 'id' | 'createdAt'>) => void;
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
  academicEvents,
  supervisionDuties = [],
  onAddSubstituteAssignment,
  onDeleteSubstituteAssignment,
  onOpenEmailAlertsModal,
  onSimulate10MinAlert,
  vacantEmailAlertsCount = 0,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  
  // Map date to day of week name
  const getDayFromDate = (dateStr: string): DayOfWeek => {
    const d = new Date(dateStr);
    const days: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
    const dayIndex = d.getDay(); // 0 is Sunday
    if (dayIndex >= 0 && dayIndex <= 4) {
      return days[dayIndex];
    }
    return 'Sunday'; // fallback
  };

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getDayFromDate(selectedDate));
  const [selectedAbsentTeacherId, setSelectedAbsentTeacherId] = useState<string>('');

  const currentHoliday = React.useMemo(() => {
    return academicEvents.find(
      e => e.type === 'holiday' && e.startDate <= selectedDate && (!e.endDate || e.endDate >= selectedDate)
    );
  }, [academicEvents, selectedDate]);

  const isHoliday = !!currentHoliday;

  const handleSelectAbsentTeacher = (teacherId: string) => {
    setSelectedAbsentTeacherId(teacherId);
    if (!teacherId) return;

    const teacher = employees.find(e => e.id === teacherId);
    if (!teacher) return;

    const slots = timetableSlots.filter(s => s.employeeId === teacherId && s.day === selectedDay);
    if (slots.length === 0) return;

    // Track local loads to distribute evenly if there are multiple slots
    const localLoads = new Map<string, number>();

    slots.forEach(slot => {
      // Check if already assigned
      const existingAssignment = substituteAssignments.find(
        a => a.date === selectedDate && a.periodNumber === slot.periodNumber && a.absentTeacherId === teacherId
      );

      if (existingAssignment) return;

      // Find available candidates using the smart algorithm
      const availableCandidates = getAvailableSubstituteCandidates(slot.periodNumber, slot.subject, teacherId);

      if (availableCandidates.length > 0) {
        // Find the best candidate that hasn't been locally overloaded yet
        let bestCandidate = availableCandidates[0];
        let lowestLoad = (localLoads.get(bestCandidate.id) || 0);

        for (const candidate of availableCandidates) {
          const load = localLoads.get(candidate.id) || 0;
          if (load < lowestLoad) {
            lowestLoad = load;
            bestCandidate = candidate;
          }
        }

        // Increase local load
        localLoads.set(bestCandidate.id, (localLoads.get(bestCandidate.id) || 0) + 1);

        // Assign automatically
        onAddSubstituteAssignment({
          date: selectedDate,
          day: selectedDay,
          periodNumber: slot.periodNumber,
          classId: slot.classId,
          className: slot.className,
          subject: slot.subject,
          absentTeacherId: teacherId,
          absentTeacherName: teacher.name,
          substituteTeacherId: bestCandidate.id,
          substituteTeacherName: bestCandidate.name,
          absenceReason: absenceReason,
          notes: 'اقتراح ذكي تلقائي',
          isPending: false
        });
      }
    });
  };
  const [absenceReason, setAbsenceReason] = useState<string>('إجازة مرضية');
  const [notes, setNotes] = useState<string>('');

  // Search & Filter in logged assignments
  const [logSearchTerm, setLogSearchTerm] = useState('');
  
  // Slip print state
  const [printedSlipAssignment, setPrintedSlipAssignment] = useState<SubstituteAssignment | null>(null);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Filter teachers (isTeacherRole)
  const teachers = employees.filter(e => isTeacherRole(e.role));

  // Filter assignments for selected date
  const todaysAssignments = substituteAssignments.filter(a => a.date === selectedDate);

  // Absent teacher's slots for the selected day
  const absentTeacherSlots = selectedAbsentTeacherId
    ? timetableSlots.filter(s => s.employeeId === selectedAbsentTeacherId && s.day === selectedDay)
    : [];

  const selectedAbsentTeacher = employees.find(e => e.id === selectedAbsentTeacherId);

  // Find available teachers for a specific period on the selected day
  const getAvailableSubstituteCandidates = (periodNum: number, targetSubject?: string, absentId?: string) => {
    const absentTeacherId = absentId || selectedAbsentTeacherId;
    // Teachers who have a timetable slot in this day and period
    const busyTeacherIds = new Set(
      timetableSlots
        .filter(s => s.day === selectedDay && s.periodNumber === periodNum)
        .map(s => s.employeeId)
    );

    // Also busy if already assigned a substitute class in this same period & date
    const alreadySubstitutedTeacherIds = new Set(
      substituteAssignments
        .filter(a => a.date === selectedDate && a.periodNumber === periodNum)
        .map(a => a.substituteTeacherId)
    );

    // Teachers who have ANY supervision duty on this day
    const supervisionTeacherIds = new Set(
      supervisionDuties
        .filter(d => d.day === selectedDay)
        .flatMap(d => d.assignedEmployees.map(e => e.employeeId))
    );

    // Calculate total substitute assignments THIS WEEK for fairness (proxy: all logged substitute assignments)
    const weeklySubCounts = new Map<string, number>();
    substituteAssignments.forEach(a => {
      weeklySubCounts.set(a.substituteTeacherId, (weeklySubCounts.get(a.substituteTeacherId) || 0) + 1);
    });

    // Filter available teachers
    let available = teachers.filter(t => 
      t.id !== absentTeacherId && 
      !busyTeacherIds.has(t.id) &&
      !alreadySubstitutedTeacherIds.has(t.id) &&
      t.status === 'active'
    );

    // Smart Suggestion Algorithm (الاقتراح الذكي)
    available.sort((a, b) => {
      // 1. Same subject gets high priority (التخصص)
      const aSameSubject = targetSubject && a.subject === targetSubject ? 1 : 0;
      const bSameSubject = targetSubject && b.subject === targetSubject ? 1 : 0;
      if (aSameSubject !== bSameSubject) return bSameSubject - aSameSubject; // Descending

      // 2. Avoid supervision duty on this day (المناوبة)
      const aHasSupervision = supervisionTeacherIds.has(a.id) ? 1 : 0;
      const bHasSupervision = supervisionTeacherIds.has(b.id) ? 1 : 0;
      if (aHasSupervision !== bHasSupervision) return aHasSupervision - bHasSupervision; // Ascending

      // 3. Fairness - least substitute assignments this week (العدالة)
      const aSubCount = weeklySubCounts.get(a.id) || 0;
      const bSubCount = weeklySubCounts.get(b.id) || 0;
      if (aSubCount !== bSubCount) return aSubCount - bSubCount; // Ascending

      // 4. Least classes today (timetable load)
      const aTodayLoad = timetableSlots.filter(s => s.day === selectedDay && s.employeeId === a.id).length;
      const bTodayLoad = timetableSlots.filter(s => s.day === selectedDay && s.employeeId === b.id).length;
      return aTodayLoad - bTodayLoad;
    });

    return available;
  };

  const handleAssignSubstitute = (slot: TimetableSlot, substituteTeacher: Employee) => {
    const pendingAssignment = todaysAssignments.find(
      a => a.periodNumber === slot.periodNumber && a.absentTeacherId === selectedAbsentTeacherId && a.isPending
    );
    if (pendingAssignment) {
      onDeleteSubstituteAssignment(pendingAssignment.id);
    }
    onAddSubstituteAssignment({
      date: selectedDate,
      day: selectedDay,
      periodNumber: slot.periodNumber,
      classId: slot.classId,
      className: slot.className,
      subject: slot.subject,
      absentTeacherId: selectedAbsentTeacherId,
      absentTeacherName: selectedAbsentTeacher?.name || slot.employeeName,
      substituteTeacherId: substituteTeacher.id,
      substituteTeacherName: substituteTeacher.name,
      absenceReason,
      notes,
    });
  };

  // Stats calculation
  const totalSubstitutionsCount = todaysAssignments.length;
  const uniqueSubstitutedTeachers = new Set(todaysAssignments.map(a => a.substituteTeacherId)).size;
  const uniqueAbsentTeachers = new Set(todaysAssignments.map(a => a.absentTeacherId)).size;

  const handlePrintDailyReport = () => {
    setIsPrintModalOpen(true);
  };

  const handleSendWhatsApp = (assignment: SubstituteAssignment) => {
    const subTeacher = employees.find(e => e.id === assignment.substituteTeacherId);
    if (!subTeacher || !subTeacher.phone) {
      alert('لا يوجد رقم هاتف مسجل للمعلم البديل.');
      return;
    }
    const message = `السلام عليكم أستاذ ${subTeacher.name}،
تم تكليفك بحصة انتظار:
- اليوم: ${DAYS_MAP[assignment.day]?.ar}
- التاريخ: ${assignment.date}
- الحصة: ${assignment.periodNumber}
- الفصل: ${assignment.className}
- بدلاً من: ${assignment.absentTeacherName}

يرجى التوجه للفصل في الوقت المحدد، وشكراً لتعاونكم.`;
    const encodedMessage = encodeURIComponent(message);
    const phone = subTeacher.phone.replace(/\D/g, '');
    window.open(`https://wa.me/${phone}?text=${encodedMessage}`, '_blank');
  };

  const handlePrintSlip = (assignment: SubstituteAssignment) => {
    setPrintedSlipAssignment(assignment);
    const slipHtml = `
      <div style="padding:20px; border:2px solid #0f172a; border-radius:12px; font-family:sans-serif;">
        <h2 style="color:#065f46; text-align:center; font-size:16px;">إشعار تكليف بحصة انتظار / تغطية</h2>
        <p style="text-align:center; font-size:12px; color:#475569;">التاريخ: ${assignment.date} | اليوم: ${DAYS_MAP[assignment.day]?.ar}</p>
        <table style="width:100%; border-collapse:collapse; margin-top:16px; font-size:12px;">
          <tr><th style="padding:8px; border:1px solid #cbd5e1; background:#f1f5f9; text-align:right;">المعلم المكلف بالبدائل</th><td style="padding:8px; border:1px solid #cbd5e1; font-weight:bold;">${assignment.substituteTeacherName}</td></tr>
          <tr><th style="padding:8px; border:1px solid #cbd5e1; background:#f1f5f9; text-align:right;">بدلاً من المعلم الغائب</th><td style="padding:8px; border:1px solid #cbd5e1; font-weight:bold; color:#be123c;">${assignment.absentTeacherName}</td></tr>
          <tr><th style="padding:8px; border:1px solid #cbd5e1; background:#f1f5f9; text-align:right;">رقم الحصة والصف</th><td style="padding:8px; border:1px solid #cbd5e1;">الحصة ${assignment.periodNumber} - ${assignment.className}</td></tr>
          <tr><th style="padding:8px; border:1px solid #cbd5e1; background:#f1f5f9; text-align:right;">المادة</th><td style="padding:8px; border:1px solid #cbd5e1;">${assignment.subject}</td></tr>
          <tr><th style="padding:8px; border:1px solid #cbd5e1; background:#f1f5f9; text-align:right;">سبب الغياب</th><td style="padding:8px; border:1px solid #cbd5e1;">${assignment.absenceReason || 'غير محدد'}</td></tr>
        </table>
        ${assignment.notes ? `<p style="margin-top:12px; font-size:11px; background:#f8fafc; padding:8px; border-radius:6px;">ملاحظات: ${assignment.notes}</p>` : ''}
      </div>
    `;
    triggerPrint({
      title: 'إشعار تكليف بحصة انتظار',
      subtitle: `المعلم: ${assignment.substituteTeacherName}`,
      schoolSettings: settings,
      orientation: 'portrait',
      htmlContent: slipHtml,
    });
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-md border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4" />
            <span>نظام إسناد وتغطية حصص الانتظار</span>
          </div>
          <h2 className="text-[12px] leading-[20px] font-bold tracking-tight text-slate-900 flex items-center gap-2">إسناد حصص المعلمين الغائبين (الانتظار)</h2>
          <p className="text-slate-300 text-xs sm:text-sm mt-1">
            إدارة تغطية الحصص الشاغرة للمعلمين الغائبين تلقائياً وترشيح المعلمين المتاحين بدون حصص
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {onOpenEmailAlertsModal && (
            <button
              onClick={onOpenEmailAlertsModal}
              className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md relative"
              title="عرض سجل إشعارات البريد الإلكتروني للمدير (مرور 10 دقائق على الحصة الشاغرة)"
            >
              <Mail className="w-4 h-4 text-rose-100" />
              <span>بريد إشعارات 10 دقائق</span>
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
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 border border-slate-700 transition-colors"
              title="محاكاة إرسال تنبيه إيميل للمدير بمرور 10 دقائق على حصة شاغرة دون بديل"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>تجربة تنبيه 10د</span>
            </button>
          )}

          <button
            onClick={handlePrintDailyReport}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors shadow-sm"
            id="print-substitute-report-btn"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة كشف الانتظار اليومي</span>
          </button>
        </div>
      </div>

      {/* Top Controls & Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
            <UserX className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">المعلمون الغائبون (اليوم)</span>
            <span className="text-xl font-bold text-slate-900">{uniqueAbsentTeachers} معلم</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">إجمالي حصص التغطية</span>
            <span className="text-xl font-bold text-slate-900">{totalSubstitutionsCount} حصة</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
            <BadgeCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">المعلمون المكلفون بالبدائل</span>
            <span className="text-xl font-bold text-slate-900">{uniqueSubstitutedTeachers} معلم</span>
          </div>
        </div>

        {/* Date & Day selector */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-2">
          <label className="text-xs font-bold text-slate-700 block flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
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
            <span className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center">
              {DAYS_MAP[selectedDay]?.ar}
            </span>
          </div>
        </div>
      </div>

      {/* Visual Alerts Section for Vacant/Uncovered Periods */}
      {(() => {
        const uncoveredAlerts = detectUncoveredPeriods(timetableSlots, substituteAssignments, attendanceRecords, employees, selectedDate);
        if (uncoveredAlerts.length === 0) return null;

        return (
          <div className="bg-gradient-to-r from-amber-500/10 via-rose-500/10 to-amber-500/10 border-2 border-dashed border-rose-400/50 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400 font-extrabold text-sm">
                <AlertTriangle className="w-5 h-5 text-rose-600 animate-bounce" />
                <span>تنبيه عاجل: يوجد ({uncoveredAlerts.length}) حصة متأثرة بالغياب أو شاغرة بدون بديل لم يتم إسنادها بعد!</span>
              </div>
              <span className="text-xs text-slate-500 font-bold">تاريخ الرصد: {selectedDate}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
              {uncoveredAlerts.map(alert => (
                <div 
                  key={alert.id}
                  className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-rose-200 dark:border-rose-900 shadow-2xs flex items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-black text-slate-900 dark:text-white">
                      <span className="px-2 py-0.5 bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 rounded text-[11px]">
                        الحصة {alert.periodNumber}
                      </span>
                      <span>{alert.className}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      المادة: <strong className="text-slate-800 dark:text-slate-200">{alert.subject}</strong>
                    </p>
                    {alert.absentTeacherName && (
                      <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                        المعلم الغائب: {alert.absentTeacherName}
                      </p>
                    )}
                  </div>

                  {alert.absentTeacherId && (
                    <button
                      onClick={() => handleSelectAbsentTeacher(alert.absentTeacherId!)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-lg shrink-0 transition-all shadow-2xs"
                    >
                      تحديد وتكليف
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Main Grid Section: Assignment Workflow */}
      {isHoliday ? (
        <div className="p-12 text-center flex flex-col items-center justify-center bg-emerald-50/50 rounded-2xl border border-emerald-200">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
            <Calendar className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-slate-800 mb-2">إجازة رسمية: {currentHoliday?.title}</h3>
          <p className="text-sm text-slate-500 max-w-md">
            التاريخ المحدد يقع ضمن الإجازات الرسمية المعتمدة في التقويم المدرسي. لا حاجة لإسناد حصص انتظار في هذا اليوم.
          </p>
        </div>
      ) : (
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Column 1: Absent Teacher Picker & Options */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="border-b border-slate-100 pb-3">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <UserX className="w-4 h-4 text-rose-500" />
              <span>1. تحديد المعلم الغائب</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">اختر المعلم الغائب للاطلاع على جدول حصصه اليومية</p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">المعلم الغائب:</label>
              <select
                value={selectedAbsentTeacherId}
                onChange={(e) => handleSelectAbsentTeacher(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
                id="select-absent-teacher"
              >
                <option value="">-- اختر المعلم الغائب --</option>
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
                <option value="استئذان طارئ">استئذان طارئ / شخصي</option>
                <option value="غياب بدون عذر">غياب بدون عذر</option>
                <option value="مهمة رسمية خارجي">مهمة رسمية / دورة تدريبية</option>
                <option value="تأخير صباحي">تأخير صباحي</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1">ملاحظات الإسناد (اختياري):</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="أكتب أي تعليمات خاصة للبديل..."
                rows={2}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-500 resize-none"
              />
            </div>
          </div>

          {selectedAbsentTeacher && (
            <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl text-xs text-rose-900 space-y-1">
              <p className="font-bold flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                <span>المعلم المحدد: {selectedAbsentTeacher.name}</span>
              </p>
              <p className="text-slate-600">التخصص: {selectedAbsentTeacher.subject}</p>
              <p className="text-slate-600">
                عدد الحصص المسجلة يوم ({DAYS_MAP[selectedDay]?.ar}):{' '}
                <strong className="text-rose-700 font-bold">{absentTeacherSlots.length} حصة</strong>
              </p>
            </div>
          )}
        </div>

        {/* Column 2 & 3: Period Coverage Workflow & Recommendation */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
          <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                <span>2. حصص المعلم الغائب وتحديد البدلاء المناسبين</span>
              </h3>
              <p className="text-xs text-slate-500 mt-1">اختر المعلم الشاغر المتاح لكل حصة لإسناد الانتظار له فوراً</p>
            </div>
          </div>

          {!selectedAbsentTeacherId ? (
            <div className="p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl space-y-3">
              <UserX className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-xs text-slate-600 font-medium">الرجاء اختيار المعلم الغائب من القائمة الجانبية لبدء إسناد الحصص</p>
            </div>
          ) : absentTeacherSlots.length === 0 ? (
            <div className="p-8 text-center bg-slate-50 rounded-2xl border border-slate-200">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
              <p className="text-xs font-bold text-slate-800">لا يوجد حصص مسجلة للمعلم ({selectedAbsentTeacher?.name}) يوم {DAYS_MAP[selectedDay]?.ar}</p>
              <p className="text-[11px] text-slate-500 mt-1">المعلم لا يملك أي جدول دراسي في هذا اليوم المحدد.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {absentTeacherSlots.map(slot => {
                const availableCandidates = getAvailableSubstituteCandidates(slot.periodNumber, slot.subject);
                const existingAssignment = todaysAssignments.find(
                  a => a.absentTeacherId === selectedAbsentTeacherId && a.periodNumber === slot.periodNumber
                );

                return (
                  <div 
                    key={slot.id} 
                    className={`p-4 rounded-xl border transition-all ${
                      existingAssignment
                        ? 'bg-emerald-50/40 border-emerald-200/80'
                        : 'bg-white border-slate-200 hover:border-emerald-300'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 bg-slate-900 text-white rounded-lg text-xs font-bold">
                          الحصة {slot.periodNumber}
                        </span>
                        <span className="font-bold text-slate-900 text-sm">{slot.className}</span>
                        <span className="text-xs text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full font-semibold">
                          {slot.subject}
                        </span>
                      </div>

                      {existingAssignment ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="bg-emerald-600 text-white font-bold px-3 py-1 rounded-lg flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>تم إسناد البديل: {existingAssignment.substituteTeacherName}</span>
                          </span>
                          <button
                            onClick={() => onDeleteSubstituteAssignment(existingAssignment.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-100 rounded-lg transition-colors"
                            title="إلغاء الإسناد"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-amber-700 font-bold bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg flex items-center gap-1 w-fit">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          <span>تطلب إسناد (شاغرة)</span>
                        </span>
                      )}
                    </div>

                    {!existingAssignment && (
                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                          <span>المعلمون المتاحون بدون حصة (الحصة {slot.periodNumber}):</span>
                          <span className="text-emerald-700">{availableCandidates.length} معلم متاح</span>
                        </div>

                        {availableCandidates.length === 0 ? (
                          <p className="text-xs text-rose-500 bg-rose-50 p-2.5 rounded-xl border border-rose-100">
                            لا يوجد معلمون متاحون فرغى في الحصة {slot.periodNumber}. جميع المعلمين مرتبطون بحصص.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                            {availableCandidates.map((candidate, candidateIndex) => {
                              const candidateSubstituteCount = todaysAssignments.filter(
                                a => a.substituteTeacherId === candidate.id
                              ).length;
                              const isSameSubject = candidate.subject === slot.subject;
                              const hasSupervision = supervisionDuties
                                .filter(d => d.day === selectedDay)
                                .flatMap(d => d.assignedEmployees.map(e => e.employeeId))
                                .includes(candidate.id);
                              
                              const isTopRecommendation = candidateIndex === 0;

                              return (
                                <div
                                  key={candidate.id}
                                  className={`p-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between text-xs transition-all gap-2 sm:gap-0 ${
                                    isTopRecommendation 
                                      ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400' 
                                      : isSameSubject
                                        ? 'bg-emerald-50/30 border-emerald-100'
                                        : hasSupervision
                                          ? 'bg-rose-50/50 border-rose-100 opacity-75'
                                          : 'bg-slate-50 border-slate-200/80'
                                  }`}
                                >
                                  <div>
                                    <p className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                      <span>{candidate.name}</span>
                                      {isTopRecommendation && (
                                        <span className="bg-amber-400 text-slate-900 text-[9px] px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                                          <Sparkles className="w-2.5 h-2.5" /> الخيار الأفضل
                                        </span>
                                      )}
                                      {isSameSubject && !isTopRecommendation && (
                                        <span className="bg-emerald-600 text-white text-[9px] px-1.5 py-0.5 rounded font-bold">
                                          نفس التخصص
                                        </span>
                                      )}
                                      {hasSupervision && (
                                        <span className="bg-rose-500 text-white text-[9px] px-1.5 py-0.5 rounded font-bold">
                                          لديه مناوبة اليوم
                                        </span>
                                      )}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-1">
                                      {candidate.subject} • (حالة التغطية اليوم: {candidateSubstituteCount} حصص)
                                    </p>
                                  </div>

                                  <button
                                    onClick={() => handleAssignSubstitute(slot, candidate)}
                                    className={`px-3 py-1.5 font-bold rounded-lg text-xs transition-colors flex items-center justify-center gap-1 sm:w-auto w-full ${
                                      isTopRecommendation
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                                        : 'bg-slate-900 hover:bg-emerald-600 text-white'
                                    }`}
                                  >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>إسناد</span>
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
      )}

      {/* Log Section: Daily Assigned Substitute Periods Log */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              <span>سجل حصص الانتظار والتغطية اليومية ({selectedDate})</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">كشف حصص التغطية المسندة لليوم المحدد</p>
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
            <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-700">لم يتم إسناد أي حصص انتظار لهذا اليوم بعد</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="p-3 rounded-r-xl border-b border-slate-800">الحصة</th>
                  <th className="p-3 border-b border-slate-800">الفصل الدراسي</th>
                  <th className="p-3 border-b border-slate-800">المعلم الغائب</th>
                  <th className="p-3 border-b border-slate-800">المعلم البديل (المكلف)</th>
                  <th className="p-3 border-b border-slate-800">سبب الغياب</th>
                  <th className="p-3 border-b border-slate-800">الملاحظات</th>
                  <th className="p-3 rounded-l-xl border-b border-slate-800 text-center print:hidden">إجراءات</th>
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
                      <td className={`p-3 font-bold ${a.isPending ? 'text-rose-600 animate-pulse' : 'text-emerald-800'}`}>{a.substituteTeacherName}</td>
                      <td className="p-3 text-slate-600">{a.absenceReason || 'غير محدد'}</td>
                      <td className="p-3 text-slate-500 italic max-w-xs truncate">{a.notes || '-'}</td>
                      <td className="p-3 text-center print:hidden">
                        <div className="flex items-center justify-center gap-1">
                          {a.isPending && (
                            <button
                              onClick={() => {
                                handleSelectAbsentTeacher(a.absentTeacherId);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold transition-colors"
                              title="إسناد معلم بديل"
                            >
                              إسناد
                            </button>
                          )}
                          {!a.isPending && (
                            <>
                              <button
                                onClick={() => handleSendWhatsApp(a)}
                                className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                                title="إرسال عبر الواتساب"
                              >
                                <MessageCircle className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handlePrintSlip(a)}
                                className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="طباعة إشعار إسناد"
                              >
                                <Printer className="w-4 h-4" />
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

      {/* Printable Slip Layout for individual assignments (Hidden on screen) */}
      {printedSlipAssignment && (
        <div className="hidden print:block p-8 border-2 border-slate-900 rounded-2xl space-y-6">
          <div className="text-center border-b border-slate-300 pb-4">
            <h1 className="text-xl font-bold">{settings.schoolName}</h1>
            <h2 className="text-lg font-bold text-emerald-800 mt-1">إشعار تكليف بحصة انتظار / تغطية</h2>
            <p className="text-xs text-slate-500">التاريخ: {printedSlipAssignment.date} | اليوم: {DAYS_MAP[printedSlipAssignment.day]?.ar}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm border p-4 rounded-xl bg-slate-50">
            <div>
              <span className="text-slate-500">المعلم المكلف بالبدائل:</span>
              <p className="font-bold text-lg text-slate-900">{printedSlipAssignment.substituteTeacherName}</p>
            </div>
            <div>
              <span className="text-slate-500">بدلاً من المعلم الغائب:</span>
              <p className="font-bold text-lg text-rose-800">{printedSlipAssignment.absentTeacherName}</p>
            </div>
            <div>
              <span className="text-slate-500">رقم الحصة:</span>
              <p className="font-bold text-slate-900">الحصة {printedSlipAssignment.periodNumber}</p>
            </div>
            <div>
              <span className="text-slate-500">الصف / الفصل:</span>
              <p className="font-bold text-slate-900">{printedSlipAssignment.className}</p>
            </div>
            <div>
              <span className="text-slate-500">المادة:</span>
              <p className="font-bold text-slate-900">{printedSlipAssignment.subject}</p>
            </div>
            <div>
              <span className="text-slate-500">سبب الغياب:</span>
              <p className="font-bold text-slate-900">{printedSlipAssignment.absenceReason || 'غياب معلم'}</p>
            </div>
          </div>

          {printedSlipAssignment.notes && (
            <div className="p-3 border rounded-xl bg-slate-100 text-xs">
              <span className="font-bold block">ملاحظات التكليف:</span>
              <p>{printedSlipAssignment.notes}</p>
            </div>
          )}

          <div className="pt-8 flex justify-between text-xs text-center border-t border-slate-200">
            <div>
              <p className="font-bold mb-8">توقيع المعلم المكلف</p>
              <p>.......................................</p>
            </div>
            <div>
              <p className="font-bold mb-8">توقيع وكيل الشؤون المدرسية</p>
              <p>.......................................</p>
            </div>
            <div>
              <p className="font-bold mb-8">اعتماد مدير المدرسة</p>
              <p>.......................................</p>
            </div>
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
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
