import React, { useState, useEffect, useMemo } from 'react';
import { 
  Timer, AlertCircle, CheckCheck, UserRoundCheck, CalendarRange, Filter, PlusCircle, 
  FileSpreadsheet, Search, ShieldAlert, Check, X, FileText, Printer, UserRoundX, AlertTriangle, LogOut,
  Sparkles, Scale, BookOpen, UserRoundPlus, MessageSquare, Clock, PhoneCall, Trash2
} from 'lucide-react';
import { 
  MorningAttendanceRecord, 
  Employee, 
  SchoolSettings, 
  DelayReasonCategory, 
  AttendanceStatus,
  TimetableSlot,
  SubstituteAssignment,
  SupervisionDuty,
  DayOfWeek,
  IssuedNotice
} from '../types';
import { useSharedState } from '../hooks/useSharedState';
import { getPendingNotices } from '../utils/lateness';
import { REASON_LABELS, STATUS_LABELS, calculateDelayMinutes, formatMinutes, exportToCSV, getDualDateString, isTeacherRole, DAYS_MAP, to12h } from '../utils/helpers';
import { triggerPrint, openStyledPrintWindow } from '../utils/printService';
import { getLateEmployeesOnDate, openSmsComposer, buildLateTodaySmsBody } from '../utils/sms';
import { PrintPreviewModal } from './PrintPreviewModal';
import { DualDateInput } from './DualDateInput';
import { EmployeeSearchSelect, sortEmployeesByName } from './EmployeeSearchSelect';
import { FormalNoticeModal } from './FormalNoticeModal';
import { TFormatNoticeModal, TNoticeItem } from './TFormatNoticeModal';
import { DuplicateRecordsModal } from './DuplicateRecordsModal';
import { TrashModal } from './TrashModal';
import type { TrashItem } from '../hooks/useAttendanceStore';
import { findDuplicateGroups, findSameDayRecord, AUTO_DEPARTURE_REASON } from '../utils/attendanceMerge';
import { executeSmartOneClickSubstitution } from '../utils/smartSubstitutionService';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from 'recharts';

interface MorningDelayTrackerProps {
  attendanceRecords: MorningAttendanceRecord[];
  employees: Employee[];
  settings: SchoolSettings;
  supervisionDuties?: SupervisionDuty[];
  timetableSlots?: TimetableSlot[];
  substituteAssignments?: SubstituteAssignment[];
  onAddRecord: (record: Omit<MorningAttendanceRecord, 'id'>) => void;
  onUpdateRecord: (record: MorningAttendanceRecord) => void;
  onDeleteRecord: (recordId: string) => void;
  onNavigateToSubstitutes?: (absentTeacherId?: string) => void;
  onAddMultipleSubstituteAssignments?: (assignments: Omit<SubstituteAssignment, 'id' | 'createdAt'>[]) => void;
  onUpdateSettings?: (settings: SchoolSettings) => void;
  onResolveDuplicates?: (resolutions: { kept: MorningAttendanceRecord; removeIds: string[] }[]) => void;
  trash?: { items: TrashItem[]; restore: (ids: string[]) => void; deletePermanently: (ids: string[]) => void };
}

export const MorningDelayTracker: React.FC<MorningDelayTrackerProps> = ({
  attendanceRecords,
  employees,
  settings,
  supervisionDuties = [],
  timetableSlots = [],
  substituteAssignments = [],
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onNavigateToSubstitutes,
  onAddMultipleSubstituteAssignments,
  onUpdateSettings,
  onResolveDuplicates,
  trash,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'gate_entry' | 'history' | 'stats'>('gate_entry');
  const [chartMonth, setChartMonth] = useState<string>(todayStr.substring(0, 7));
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isStatsPrintModalOpen, setIsStatsPrintModalOpen] = useState(false);
  const [noticeRecord, setNoticeRecord] = useState<MorningAttendanceRecord | null>(null);
  const [isFormalNoticeOpen, setIsFormalNoticeOpen] = useState(false);
  const [formalNoticeEmployeeId, setFormalNoticeEmployeeId] = useState<string | undefined>(undefined);
  const [formalNoticeType, setFormalNoticeType] = useState<'warning' | 'deduction' | 'general' | 'no_checkout' | undefined>(undefined);
  const [formalNoticePeriod, setFormalNoticePeriod] = useState<'month' | 'all' | undefined>(undefined);

  // الموظفون الذين تجاوزوا 3 ساعات (لفت نظر) أو 7 ساعات (حسم) ولم يصدر لهم الخطاب بعد
  const [issuedNotices] = useSharedState<IssuedNotice[]>('issuedNotices', () => []);
  const pendingNotices = useMemo(
    () => getPendingNotices(employees, attendanceRecords, issuedNotices),
    [employees, attendanceRecords, issuedNotices]
  );
  const [showAllPending, setShowAllPending] = useState(false);

  // موظفون لديهم أكثر من سجل في نفس اليوم (للمراجعة اليدوية، بلا حذف تلقائي)
  const duplicateGroups = useMemo(() => findDuplicateGroups(attendanceRecords), [attendanceRecords]);
  const [isDuplicatesOpen, setIsDuplicatesOpen] = useState(false);
  const [isTrashOpen, setIsTrashOpen] = useState(false);

  // period: 'all' عندما يُبنى الخطاب على التأخير التراكمي (كامل السجل)
  const openFormalNotice = (empId?: string, type?: 'warning' | 'deduction' | 'general' | 'no_checkout', period?: 'month' | 'all') => {
    setFormalNoticeEmployeeId(empId);
    setFormalNoticeType(type);
    setFormalNoticePeriod(period);
    setIsFormalNoticeOpen(true);
  };

  const getDayFromDate = (dateStr: string): DayOfWeek => {
    const d = new Date(dateStr);
    const days: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
    const dayIndex = d.getDay();
    if (dayIndex >= 0 && dayIndex <= 4) {
      return days[dayIndex];
    }
    return 'Sunday';
  };

  // Substitute prompt state when teacher is absent or late
  const [substitutePromptTeacher, setSubstitutePromptTeacher] = useState<{
    employee: Employee;
    status: AttendanceStatus;
    slots: TimetableSlot[];
    day: DayOfWeek;
  } | null>(null);

  // T-Format Notice Modal State
  const [isTModalOpen, setIsTModalOpen] = useState(false);
  const [tNoticesQueue, setTNoticesQueue] = useState<TNoticeItem[]>([]);

  const checkAndPromptSubstitute = (emp: Employee, status: AttendanceStatus) => {
    if (!isTeacherRole(emp.role) || !timetableSlots || timetableSlots.length === 0) return;
    const dayOfWeek = getDayFromDate(selectedDate);
    const teacherSlots = timetableSlots.filter(s => s.employeeId === emp.id && s.day === dayOfWeek);
    if (teacherSlots.length > 0) {
      setSubstitutePromptTeacher({
        employee: emp,
        status,
        slots: teacherSlots,
        day: dayOfWeek,
      });
    }
  };

  const handleExecutePromptSubstitute = () => {
    if (!substitutePromptTeacher || !timetableSlots) return;
    const { employee, status, slots, day } = substitutePromptTeacher;
    const reason = status === 'absent' ? 'تسجيل غياب في الحضور الصباحي' : 'تسجيل تأخير صباحي';

    const result = executeSmartOneClickSubstitution(
      slots,
      selectedDate,
      day,
      employee.id,
      employee.name,
      reason,
      'إسناد ذكي تلقائي عند رصد الحضور',
      settings.schoolName,
      employees,
      timetableSlots,
      substituteAssignments || [],
      supervisionDuties || [],
      attendanceRecords
    );

    if (result.newAssignments.length > 0) {
      if (onAddMultipleSubstituteAssignments) {
        onAddMultipleSubstituteAssignments(result.newAssignments);
      } else {
        // Fallback if not provided
        result.newAssignments.forEach(a => {
          // Pass down via parent if available
        });
      }
      setTNoticesQueue(result.notifications.map(n => ({
        assignment: n.assignment,
        substituteTeacher: n.substituteTeacher,
        absentTeacher: employee,
        customTMessage: n.tMessageText,
      })));
      setIsTModalOpen(true);
    } else {
      alert('لم يتوفر معلمون شاغرون لتغطية هذه الحصص، يرجى مراجعة جدول الانتظار.');
    }

    setSubstitutePromptTeacher(null);
  };

  // Single Entry Form Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingRecord, setEditingRecord] = useState<MorningAttendanceRecord | null>(null);

  const [formData, setFormData] = useState({
    date: todayStr,
    employeeId: employees[0]?.id || '',
    arrivalTime: settings.morningStartTime || '07:00',
    departureTime: '',
    status: 'late' as AttendanceStatus,
    reasonCategory: 'traffic' as DelayReasonCategory,
    reasonDetails: '',
    isApproved: true,
  });

  // Auto Departure Feedback Notification
  const [autoDepartureSuccessMsg, setAutoDepartureSuccessMsg] = useState<string | null>(null);

  // Calculate stats
  const selectedDateRecords = attendanceRecords.filter(r => r.date === selectedDate);

  // رسالة نصية للمسجل عليهم تأخير (بدون عذر) في التاريخ المختار
  const handleSmsLateOnSelectedDate = () => {
    const lateEmps = getLateEmployeesOnDate(employees, attendanceRecords, selectedDate);
    if (lateEmps.length === 0) {
      alert('لا يوجد موظفون مسجل عليهم تأخير في هذا التاريخ.');
      return;
    }
    const withPhone = lateEmps.filter(e => e.phone);
    if (withPhone.length === 0) {
      alert('المتأخرون في هذا التاريخ ليس لديهم أرقام جوال مسجلة.');
      return;
    }
    const missing = lateEmps.length - withPhone.length;
    if (missing > 0) {
      alert(`سيتم فتح رسالة لـ ${withPhone.length} موظف. يوجد ${missing} متأخر بدون رقم جوال مسجل.`);
    }
    openSmsComposer(withPhone.map(e => e.phone as string), buildLateTodaySmsBody(selectedDate, settings.schoolName));
  };
  const lateTodayCount = selectedDateRecords.filter(r => r.status === 'late' || r.status === 'excused').length;
  const onTimeTodayCount = selectedDateRecords.filter(r => r.status === 'on_time').length;
  const noCheckoutTodayCount = selectedDateRecords.filter(r => r.status === 'no_checkout' || r.hasNoCheckout).length;

  // Count unrecorded checkouts today (employees without checkout time and not absent)
  // (من سُجِّل عليه "عدم انصراف" لا يُحسب هنا لأنه مستثنى من الانصراف التلقائي)
  const unrecordedTodayEmployees = employees.filter(emp => {
    if (emp.status === 'inactive') return false;
    const mine = attendanceRecords.filter(r => r.date === selectedDate && r.employeeId === emp.id);
    if (mine.length === 0) return true;
    if (mine.some(r => r.status === 'no_checkout' || r.status === 'absent')) return false;
    return mine.some(r => !r.departureTime || r.departureTime.trim() === '');
  });
  const unrecordedDeparturesTodayCount = unrecordedTodayEmployees.length;

  const currentMonth = selectedDate.substring(0, 7); // YYYY-MM
  const monthlyRecords = attendanceRecords.filter(r => r.date.startsWith(currentMonth));
  const monthlyLateMinutes = monthlyRecords.reduce((acc, r) => acc + r.delayMinutes, 0);

  // Quick Gate Check-in handler
  const handleQuickRegister = (
    employee: Employee, 
    arrivalTimeStr: string, 
    status: AttendanceStatus, 
    reasonCategory: DelayReasonCategory, 
    reasonDetails: string, 
    isApproved: boolean,
    departureTimeStr?: string
  ) => {
    const delayMins = calculateDelayMinutes(arrivalTimeStr, settings.morningStartTime);

    // السجل الموجود لنفس اليوم من نفس النوع فقط (سجل الحضور لا يُكتب فوق سجل عدم الانصراف والعكس)
    const existing = findSameDayRecord(attendanceRecords, selectedDate, employee.id, status);

    let finalStatus: AttendanceStatus = status;
    if (status === 'absent' || status === 'no_checkout') {
      finalStatus = status;
    } else {
      finalStatus = delayMins > settings.lateGracePeriodMinutes ? (status === 'on_time' ? 'late' : status) : 'on_time';
    }

    const defaultDep = settings.defaultDepartureTime || '13:00';
    let calculatedDepartureTime = '';
    if (departureTimeStr !== undefined) {
      calculatedDepartureTime = departureTimeStr;
    } else if (existing?.departureTime) {
      calculatedDepartureTime = existing.departureTime;
    } else if (finalStatus === 'no_checkout') {
      calculatedDepartureTime = defaultDep;
    }

    const payload: Omit<MorningAttendanceRecord, 'id'> = {
      date: selectedDate,
      employeeId: employee.id,
      employeeName: employee.name,
      arrivalTime: arrivalTimeStr,
      departureTime: calculatedDepartureTime,
      scheduledTime: settings.morningStartTime,
      status: finalStatus,
      delayMinutes: (finalStatus === 'on_time' || finalStatus === 'absent') 
        ? 0 
        : (finalStatus === 'no_checkout' ? (delayMins > settings.lateGracePeriodMinutes ? delayMins : 0) : delayMins),
      reasonCategory,
      reasonDetails,
      isApproved,
      hasNoCheckout: finalStatus === 'no_checkout',
    };

    if (existing) {
      onUpdateRecord({ ...existing, ...payload });
    } else {
      onAddRecord(payload);
    }

    if (finalStatus === 'absent' || finalStatus === 'late') {
      checkAndPromptSubstitute(employee, finalStatus);
    }
  };

  // Bulk Apply Automatic Departure (1:00 PM / customizable) to all unrecorded employees
  const handleApplyAutoDepartureToAllUnrecorded = () => {
    const defaultDep = settings.defaultDepartureTime || '13:00';
    let updatedCount = 0;

    employees.filter(emp => emp.status !== 'inactive').forEach(emp => {
      // من سُجِّل عليه "عدم انصراف" لا يُسجَّل له انصراف
      if (attendanceRecords.some(r => r.date === selectedDate && r.employeeId === emp.id && r.status === 'no_checkout')) return;
      const existing = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === emp.id);
      if (existing) {
        if (existing.status !== 'absent' && !existing.departureTime) {
          handleQuickRegister(
            emp,
            existing.arrivalTime || (settings.morningStartTime || '07:00'),
            existing.status,
            existing.reasonCategory,
            existing.reasonDetails || AUTO_DEPARTURE_REASON,
            existing.isApproved,
            defaultDep
          );
          updatedCount++;
        }
      } else {
        // من لم يُسجَّل عليه شيء: انصراف تلقائي بدون مخالفة.
        // "عدم الانصراف" يُسجَّل يدوياً فقط لمن يحدده المستخدم.
        handleQuickRegister(
          emp,
          settings.morningStartTime || '07:00',
          'on_time',
          'other',
          AUTO_DEPARTURE_REASON,
          true,
          defaultDep
        );
        updatedCount++;
      }
    });

    setAutoDepartureSuccessMsg(`تم بنجاح تطبيق وقت الانصراف التلقائي (${to12h(defaultDep)}) على ${updatedCount} موظف لم يسجلوا انصراف. يمكنك تعديل وقت أي موظف في أي وقت.`);
    setTimeout(() => {
      setAutoDepartureSuccessMsg(null);
    }, 5000);
  };

  const handleOpenAddModal = () => {
    setEditingRecord(null);
    setFormData({
      date: selectedDate,
      employeeId: sortEmployeesByName(employees)[0]?.id || '',
      arrivalTime: settings.morningStartTime || '07:00',
      departureTime: settings.defaultDepartureTime || '13:00',
      status: 'late',
      reasonCategory: 'traffic',
      reasonDetails: '',
      isApproved: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenAddNoCheckoutModal = () => {
    setEditingRecord(null);
    setFormData({
      date: selectedDate,
      employeeId: sortEmployeesByName(employees)[0]?.id || '',
      arrivalTime: settings.morningStartTime || '07:00',
      departureTime: settings.defaultDepartureTime || '13:00',
      status: 'no_checkout',
      reasonCategory: 'other',
      reasonDetails: 'لم يتم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام الرسمي',
      isApproved: false,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (record: MorningAttendanceRecord) => {
    setEditingRecord(record);
    setFormData({
      date: record.date,
      employeeId: record.employeeId,
      arrivalTime: record.arrivalTime,
      departureTime: record.departureTime || (record.status === 'no_checkout' ? (settings.defaultDepartureTime || '13:00') : ''),
      status: record.status,
      reasonCategory: record.reasonCategory,
      reasonDetails: record.reasonDetails || '',
      isApproved: record.isApproved,
    });
    setIsModalOpen(true);
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find(e => e.id === formData.employeeId);
    if (!emp) return;

    const delayMins = calculateDelayMinutes(formData.arrivalTime, settings.morningStartTime);

    const finalDelay = (formData.status === 'on_time' || formData.status === 'absent')
      ? 0
      : (formData.status === 'no_checkout' ? (delayMins > settings.lateGracePeriodMinutes ? delayMins : 0) : delayMins);

    const payload: Omit<MorningAttendanceRecord, 'id'> = {
      date: formData.date,
      employeeId: formData.employeeId,
      employeeName: emp.name,
      arrivalTime: formData.arrivalTime,
      departureTime: formData.departureTime,
      scheduledTime: settings.morningStartTime,
      status: formData.status,
      delayMinutes: finalDelay,
      reasonCategory: formData.reasonCategory,
      reasonDetails: formData.reasonDetails,
      isApproved: formData.isApproved,
      hasNoCheckout: formData.status === 'no_checkout',
    };

    if (editingRecord) {
      onUpdateRecord({ ...editingRecord, ...payload });
    } else {
      onAddRecord(payload);
    }

    if (formData.status === 'absent' || formData.status === 'late') {
      checkAndPromptSubstitute(emp, formData.status);
    }

    setIsModalOpen(false);
  };

  const handleExportCSV = () => {
    const rows = attendanceRecords.map(r => ({
      'التاريخ': r.date,
      'اسم الموظف': r.employeeName,
      'وقت الدوام المعتمد': r.scheduledTime,
      'وقت الوصول الفعلي': r.arrivalTime,
      'وقت الانصراف': r.departureTime 
        ? `${to12h(r.departureTime)} ${r.status === 'no_checkout' ? '(تلقائي)' : ''}`.trim()
        : (r.status === 'no_checkout' ? `لم يسجل (تلقائي ${to12h(settings.defaultDepartureTime || '13:00')})` : '-'),
      'دقائق التأخير': r.delayMinutes,
      'الحالة': STATUS_LABELS[r.status]?.label || r.status,
      'سبب التأخير': REASON_LABELS[r.reasonCategory] || r.reasonCategory,
      'تفاصيل العذر والملاحظات': r.reasonDetails || '-',
      'قبول العذر': r.isApproved ? 'مقبول' : 'غير مقبول',
    }));
    exportToCSV(`سجل_الحضور_والتأخير_${selectedDate}.csv`, rows);
  };

  const filteredHistory = attendanceRecords.filter(r => {
    const matchesSearch = r.employeeName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || r.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const { chartData, allStatsData } = React.useMemo(() => {
    const monthRecords = attendanceRecords.filter(r => r.date.startsWith(chartMonth));
    const stats: Record<string, { employeeName: string; totalDelay: number; delayCount: number; noCheckoutCount: number }> = {};
    
    monthRecords.forEach(r => {
      if (!stats[r.employeeId]) {
        stats[r.employeeId] = { employeeName: r.employeeName, totalDelay: 0, delayCount: 0, noCheckoutCount: 0 };
      }
      if (r.delayMinutes > 0) {
        stats[r.employeeId].totalDelay += r.delayMinutes;
        stats[r.employeeId].delayCount += 1;
      }
      if (r.status === 'no_checkout' || r.hasNoCheckout) {
        stats[r.employeeId].noCheckoutCount += 1;
      }
    });

    const sortedStats = Object.values(stats)
      .filter(s => s.totalDelay > 0 || s.noCheckoutCount > 0)
      .sort((a, b) => b.totalDelay - a.totalDelay || b.noCheckoutCount - a.noCheckoutCount);

    return {
      allStatsData: sortedStats,
      chartData: sortedStats.slice(0, 10)
    };
  }, [attendanceRecords, chartMonth]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats Overview */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden">
        {/* شريط العنوان */}
        <div className="relative px-5 sm:px-6 pt-5 pb-4 bg-gradient-to-l from-emerald-50/80 via-white to-white dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-amber-300 flex items-center justify-center shrink-0 shadow-md">
                <Timer className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  سجل ومتابعة الحضور والتأخير والانصراف
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xl leading-relaxed">
                  توثيق وقت الحضور الفعلي والانصراف، تسجيل حالات عدم تسجيل الانصراف، واحتساب دقائق التأخير والغياب.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 px-3 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs shadow-2xs">
              <CalendarRange className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="font-bold text-slate-700 dark:text-slate-200">تاريخ التسجيل:</span>
              <DualDateInput compact value={selectedDate} onChange={setSelectedDate} />
            </div>
          </div>
        </div>

        {/* شريط الإجراءات: الأساسية يميناً، والتصدير والطباعة يساراً */}
        <div className="px-5 sm:px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="add-delay-record-btn"
              onClick={handleOpenAddModal}
              className="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm shadow-emerald-900/20"
            >
              <PlusCircle className="w-4 h-4 text-white" />
              <span>تسجيل حالة تأخير</span>
            </button>

            <button
              id="add-no-checkout-record-btn"
              onClick={handleOpenAddNoCheckoutModal}
              className="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm shadow-emerald-900/20"
            >
              <LogOut className="w-4 h-4 text-white" />
              <span>تسجيل عدم انصراف</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="sms-late-today-btn"
              onClick={handleSmsLateOnSelectedDate}
              className="h-9 px-3 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-900 rounded-xl font-semibold text-xs flex items-center gap-1.5"
              title="فتح رسالة نصية للموظفين المسجل عليهم تأخير في التاريخ المختار"
            >
              <PhoneCall className="w-4 h-4" />
              <span>SMS للمتأخرين</span>
            </button>

            <button
              onClick={handleExportCSV}
              className="h-9 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>تصدير Excel</span>
            </button>

            <button
              onClick={() => setIsPrintModalOpen(true)}
              className="h-9 px-3 bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-white rounded-xl font-semibold text-xs flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-4 h-4 text-amber-300" />
              <span>طباعة السجل (PDF)</span>
            </button>

            {trash && (
              <button
                onClick={() => setIsTrashOpen(true)}
                className="h-9 px-3 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-semibold text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700"
                title="سجلات محذوفة يمكن استرجاعها خلال 30 يوماً"
              >
                <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                <span>سلة المحذوفات{trash.items.length > 0 ? ` (${trash.items.length})` : ''}</span>
              </button>
            )}
          </div>
        </div>
        {isTrashOpen && trash && (
          <TrashModal
            items={trash.items}
            onClose={() => setIsTrashOpen(false)}
            onRestore={trash.restore}
            onDeletePermanently={trash.deletePermanently}
          />
        )}

        <div className="p-5 sm:p-6 space-y-4">
        {/* تنبيه السجلات المكررة لنفس الموظف في نفس اليوم */}
        {onResolveDuplicates && duplicateGroups.length > 0 && (
          <div role="alert" className="rounded-2xl border p-3.5 flex flex-wrap items-center justify-between gap-2 bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-bold text-sm">يوجد {duplicateGroups.length} حالة لموظف بسجلين متعارضين في نفس اليوم</p>
                <p className="mt-0.5">راجعها واختر السجل الصحيح حتى تكون التقارير دقيقة.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsDuplicatesOpen(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700"
            >
              مراجعة السجلات المكررة
            </button>
          </div>
        )}
        {isDuplicatesOpen && onResolveDuplicates && (
          <DuplicateRecordsModal
            groups={duplicateGroups}
            onClose={() => setIsDuplicatesOpen(false)}
            onResolve={onResolveDuplicates}
          />
        )}

        {/* تنبيه تجاوز حدود التأخير التراكمي */}
        {pendingNotices.length > 0 && (() => {
          const deductions = pendingNotices.filter(p => p.type === 'deduction').length;
          const warnings = pendingNotices.length - deductions;
          const visible = showAllPending ? pendingNotices : pendingNotices.slice(0, 4);
          return (
            <div
              role="alert"
              className={`rounded-2xl border p-3.5 space-y-2.5 ${deductions > 0 ? 'bg-rose-50 border-rose-200 dark:bg-rose-950/30 dark:border-rose-900' : 'bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900'}`}
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className={`w-5 h-5 shrink-0 mt-0.5 ${deductions > 0 ? 'text-rose-600' : 'text-amber-600'}`} />
                <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  <p className="font-bold text-sm">تنبيه: موظفون تجاوزوا حد التأخير ولم يصدر لهم خطاب</p>
                  <p className="mt-0.5">
                    {deductions > 0 && <span className="font-bold text-rose-700 dark:text-rose-300">{deductions} يستحقون الحسم (7 ساعات فأكثر)</span>}
                    {deductions > 0 && warnings > 0 && <span> · </span>}
                    {warnings > 0 && <span className="font-bold text-amber-800 dark:text-amber-300">{warnings} يستحقون لفت النظر (3 ساعات فأكثر)</span>}
                  </p>
                </div>
              </div>
              <div className="divide-y divide-black/5 dark:divide-white/10 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-black/5 dark:border-white/10">
                {visible.map(p => (
                  <div key={p.employee.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{p.employee.name}</p>
                      <p className="text-[11px] text-slate-500">مجموع التأخير: {formatMinutes(p.totalMinutes)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openFormalNotice(p.employee.id, p.type, 'all')}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-white transition-colors ${p.type === 'deduction' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-700'}`}
                    >
                      {p.type === 'deduction' ? 'إصدار خطاب حسم' : 'إصدار لفت نظر'}
                    </button>
                  </div>
                ))}
              </div>
              {pendingNotices.length > 4 && (
                <button
                  type="button"
                  onClick={() => setShowAllPending(v => !v)}
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline"
                >
                  {showAllPending ? 'عرض أقل' : `عرض الكل (${pendingNotices.length})`}
                </button>
              )}
            </div>
          );
        })()}

        {/* بطاقات المؤشرات */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: `حالات التأخير بتاريخ (${getDualDateString(selectedDate)})`, value: `${lateTodayCount} موظفين`, Icon: Timer, tone: 'amber' },
            { label: 'الحضور المنضبط اليوم', value: `${onTimeTodayCount} موظف`, Icon: CheckCheck, tone: 'emerald' },
            { label: 'عدم تسجيل الانصراف اليوم', value: `${noCheckoutTodayCount} موظف`, Icon: LogOut, tone: 'purple' },
            { label: 'مجموع دقائق التأخير هذا الشهر', value: formatMinutes(monthlyLateMinutes), Icon: ShieldAlert, tone: 'rose' },
          ].map(({ label, value, Icon, tone }) => {
            const toneCls: Record<string, { bar: string; icon: string }> = {
              amber: { bar: 'bg-amber-400', icon: 'bg-amber-50 text-amber-600 ring-amber-200/70 dark:bg-amber-950/50 dark:text-amber-300 dark:ring-amber-900' },
              emerald: { bar: 'bg-emerald-500', icon: 'bg-emerald-50 text-emerald-700 ring-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900' },
              purple: { bar: 'bg-purple-500', icon: 'bg-purple-50 text-purple-600 ring-purple-200/70 dark:bg-purple-950/50 dark:text-purple-300 dark:ring-purple-900' },
              rose: { bar: 'bg-rose-500', icon: 'bg-rose-50 text-rose-600 ring-rose-200/70 dark:bg-rose-950/50 dark:text-rose-300 dark:ring-rose-900' },
            };
            const t = toneCls[tone];
            return (
              <div key={label} className="relative bg-slate-50/70 dark:bg-slate-800/50 p-3.5 sm:p-4 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 overflow-hidden">
                <span className={`absolute top-0 right-0 h-1 w-full ${t.bar} opacity-80`} aria-hidden="true" />
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium leading-snug">{label}</p>
                  <span className={`w-9 h-9 rounded-xl ring-1 flex items-center justify-center shrink-0 ${t.icon}`}>
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                </div>
                <p className="mt-2 text-lg sm:text-xl font-bold text-slate-900 dark:text-white font-mono">{value}</p>
              </div>
            );
          })}
        </div>
        </div>
      </div>

      {/* Tabs bar: Gate Entry Mode vs History Archive */}
      <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 ring-1 ring-slate-200/70 dark:ring-slate-700 overflow-x-auto no-scrollbar whitespace-nowrap">
        <button
          id="gate-mode-tab"
          onClick={() => setActiveTab('gate_entry')}
          className={`px-4 py-2 font-bold text-xs rounded-xl whitespace-nowrap ${
            activeTab === 'gate_entry'
              ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-white shadow-sm ring-1 ring-slate-200/80 dark:ring-slate-600'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          رصد البوابة الصباحي السريع (قائمة الموظفين)
        </button>

        <button
          id="history-archive-tab"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 font-bold text-xs rounded-xl whitespace-nowrap ${
            activeTab === 'history'
              ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-white shadow-sm ring-1 ring-slate-200/80 dark:ring-slate-600'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          أرشيف سجل التأخيرات الموثقة ({attendanceRecords.length})
        </button>

        <button
          id="stats-tab"
          onClick={() => setActiveTab('stats')}
          className={`px-4 py-2 font-bold text-xs rounded-xl whitespace-nowrap ${
            activeTab === 'stats'
              ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-white shadow-sm ring-1 ring-slate-200/80 dark:ring-slate-600'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          إحصائيات التأخير
        </button>

        <button
          onClick={() => openFormalNotice()}
          className="mr-auto shrink-0 px-4 py-2 font-bold text-xs rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 shadow-sm"
          title="إصدار خطاب لفت نظر رسمي أو إشعار حسم معتمد وجاهز للطباعة"
        >
          <AlertTriangle className="w-4 h-4 text-white" />
          <span>إصدار لفت نظر جاهز</span>
        </button>
      </div>

      {/* Auto Departure Success Notification */}
      {autoDepartureSuccessMsg && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 px-4 py-3 rounded-2xl flex items-center justify-between shadow-xs animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-2.5 text-xs font-bold">
            <CheckCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{autoDepartureSuccessMsg}</span>
          </div>
          <button
            onClick={() => setAutoDepartureSuccessMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Interactive Customizable Arrival & Departure Controls Banner - Unified Colors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: Arrival Time */}
        <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <Timer className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    وقت الوصول الافتراضي (الصباحي)
                  </h4>
                  <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs font-bold rounded-md border border-emerald-200 dark:border-emerald-800">
                    قابل للتعديل المباشر
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  الوقت الأساسي لبدء الطابور: <strong className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">{settings.morningStartTime || '07:00'} ص</strong> (مهلة {settings.lateGracePeriodMinutes} دقائق)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl px-2.5 py-1 shadow-xs">
              <input
                type="time"
                value={settings.morningStartTime || '07:00'}
                onChange={(e) => {
                  if (onUpdateSettings && e.target.value) {
                    onUpdateSettings({ ...settings, morningStartTime: e.target.value });
                  }
                }}
                className="font-bold font-mono text-sm text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                title="تعديل وقت الوصول الافتراضي لجميع الموظفين"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-emerald-200/50 dark:border-emerald-800/30">
            <span className="text-xs text-slate-500 ml-1">تحديد سريع:</span>
            {[
              { val: '07:00', label: '07:00 ص (الافتراضي)' },
              { val: '06:45', label: '06:45 ص' },
              { val: '07:15', label: '07:15 ص' },
              { val: '07:30', label: '07:30 ص' },
            ].map((preset) => (
              <button
                key={preset.val}
                type="button"
                onClick={() => {
                  if (onUpdateSettings) {
                    onUpdateSettings({ ...settings, morningStartTime: preset.val });
                  }
                }}
                className={`px-2.5 py-1 text-xs rounded-lg font-mono font-medium transition-colors border ${
                  (settings.morningStartTime || '07:00') === preset.val
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Card 2: Automatic Customizable Departure Time - Unified Emerald Palette */}
        <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/40 rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                <LogOut className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                    وقت الانصراف التلقائي (لمن لم يسجل انصراف)
                  </h4>
                  <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 text-xs font-bold rounded-md border border-emerald-200 dark:border-emerald-800">
                    تلقائي وقابل للتعديل
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  الوقت التلقائي المعتمد: <strong className="text-emerald-700 dark:text-emerald-400 font-mono font-bold">{to12h(settings.defaultDepartureTime || '13:00')}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 rounded-xl px-2.5 py-1 shadow-xs">
              <input
                type="time"
                value={settings.defaultDepartureTime || '13:00'}
                onChange={(e) => {
                  if (onUpdateSettings && e.target.value) {
                    onUpdateSettings({ ...settings, defaultDepartureTime: e.target.value });
                  }
                }}
                className="font-bold font-mono text-sm text-slate-900 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer"
                title="تعديل وقت الانصراف التلقائي لجميع الموظفين"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-emerald-200/50 dark:border-emerald-800/30">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs text-slate-500 ml-1">تحديد سريع:</span>
              {[
                { val: '13:00', label: '01:00 م (الافتراضي)' },
                { val: '13:15', label: '01:15 م' },
                { val: '13:30', label: '01:30 م' },
                { val: '12:45', label: '12:45 م' },
                { val: '14:00', label: '02:00 م' },
              ].map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => {
                    if (onUpdateSettings) {
                      onUpdateSettings({ ...settings, defaultDepartureTime: preset.val });
                    }
                  }}
                  className={`px-2 py-0.5 text-xs rounded-lg font-mono font-medium transition-colors border ${
                    (settings.defaultDepartureTime || '13:00') === preset.val
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleApplyAutoDepartureToAllUnrecorded}
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs cursor-pointer mr-auto md:mr-0"
              title="تطبيق وقت الانصراف التلقائي على جميع من لم يسجل انصراف اليوم دفعة واحدة"
            >
              <Clock className="w-3.5 h-3.5 text-white" />
              <span>تطبيق {to12h(settings.defaultDepartureTime || '13:00')} لغير المنصرفين ({unrecordedDeparturesTodayCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode 1: Gate Entry Quick Monitoring */}
      {activeTab === 'gate_entry' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                قائمة الحضور والتأخير اليومي - {getDualDateString(selectedDate)}
              </h3>
              <p className="text-xs text-slate-500">
                الوقت الرسمي المحدد لبداية الطابور: <strong className="text-emerald-700">{settings.morningStartTime || '07:00'} صباحاً</strong> (مهلة {settings.lateGracePeriodMinutes} دقائق)
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="بحث..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pr-9 pl-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {employees
              .filter(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()))
              .map(emp => {
                const record = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === emp.id);
                const currentArrTime = record ? record.arrivalTime : (settings.morningStartTime || '07:00');
                const isLate = record ? (record.status === 'late' || record.status === 'excused') : false;

                return (
                  <div key={emp.id} className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 flex items-center justify-center font-bold text-sm`}>
                        {emp.name.charAt(0)}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{emp.name}</h4>
                        <p className="text-xs text-slate-500 font-medium">{emp.subject}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      {/* Arrival Time Input */}
                      <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                        <Timer className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-slate-500 font-medium">وصول:</span>
                        <input
                          type="time"
                          defaultValue={currentArrTime}
                          onBlur={e => {
                            const timeVal = e.target.value;
                            const mins = calculateDelayMinutes(timeVal, settings.morningStartTime);
                            const newStatus: AttendanceStatus = record?.status === 'no_checkout' 
                              ? 'no_checkout' 
                              : (record?.status === 'absent' ? 'absent' : (mins > settings.lateGracePeriodMinutes ? 'late' : 'on_time'));
                            handleQuickRegister(
                              emp,
                              timeVal,
                              newStatus,
                              record?.reasonCategory || 'traffic',
                              record?.reasonDetails || '',
                              record?.isApproved ?? true,
                              record?.departureTime
                            );
                          }}
                          className="font-bold text-slate-900 bg-transparent focus:outline-none"
                        />
                      </div>

                      {/* Departure Time Input */}
                      <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
                        <LogOut className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-slate-500 font-medium">انصراف:</span>
                        <input
                          type="time"
                          key={`${emp.id}-${record?.departureTime || ''}-${record?.status || ''}`}
                          defaultValue={record?.departureTime || (record?.status === 'no_checkout' ? (settings.defaultDepartureTime || '13:00') : '')}
                          onBlur={e => {
                            const depVal = e.target.value;
                            const currentArr = record?.arrivalTime || (settings.morningStartTime || '07:00');
                            const mins = calculateDelayMinutes(currentArr, settings.morningStartTime);
                            // If departure time is provided, switch out of no_checkout unless marked absent
                            let newStatus: AttendanceStatus = record?.status || 'on_time';
                            if (depVal && newStatus === 'no_checkout') {
                              newStatus = mins > settings.lateGracePeriodMinutes ? 'late' : 'on_time';
                            }
                            handleQuickRegister(
                              emp,
                              currentArr,
                              newStatus,
                              record?.reasonCategory || 'traffic',
                              record?.reasonDetails || '',
                              record?.isApproved ?? true,
                              depVal
                            );
                          }}
                          placeholder={settings.defaultDepartureTime || '13:00'}
                          className="font-bold text-slate-900 bg-transparent focus:outline-none w-20"
                          title={`وقت الانصراف (الافتراضي ${to12h(settings.defaultDepartureTime || '13:00')} قابل للتعديل)`}
                        />
                        {/* Quick 1-click apply default departure time */}
                        {(!record?.departureTime || record?.status === 'no_checkout') && (
                          <button
                            type="button"
                            onClick={() => {
                              const currentArr = record?.arrivalTime || (settings.morningStartTime || '07:00');
                              const autoDep = settings.defaultDepartureTime || '13:00';
                              handleQuickRegister(
                                emp,
                                currentArr,
                                record?.status || 'on_time',
                                record?.reasonCategory || 'other',
                                record?.reasonDetails || 'انصراف تلقائي معتمد',
                                record?.isApproved ?? true,
                                autoDep
                              );
                            }}
                            className="text-[10px] bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold px-1.5 py-0.5 rounded transition-colors shrink-0 border border-emerald-200"
                            title="تعيين وقت الانصراف التلقائي (01:00 م)"
                          >
                            ضبط {settings.defaultDepartureTime || '13:00'} م
                          </button>
                        )}
                      </div>

                      {/* Status Indicator */}
                      {record ? (
                        <div className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 border ${STATUS_LABELS[record.status]?.bg || 'bg-slate-50'} ${STATUS_LABELS[record.status]?.text || 'text-slate-700'} ${STATUS_LABELS[record.status]?.border || 'border-slate-200'}`}>
                          {record.status === 'on_time' && <CheckCheck className="w-3.5 h-3.5" />}
                          {record.status === 'late' && <AlertCircle className="w-3.5 h-3.5" />}
                          {record.status === 'no_checkout' && <LogOut className="w-3.5 h-3.5" />}
                          {record.status === 'absent' && <UserRoundX className="w-3.5 h-3.5" />}
                          {record.status === 'excused' && <ShieldAlert className="w-3.5 h-3.5" />}
                          <span>{STATUS_LABELS[record.status]?.label || record.status}</span>
                          {record.delayMinutes > 0 && (
                            <span className="bg-amber-200/80 text-amber-900 text-[10px] px-1.5 py-0.2 rounded-md font-mono">
                              +{record.delayMinutes} د
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 bg-slate-100 px-3 py-1 rounded-xl font-medium">
                          لم يسجل بعد
                        </span>
                      )}

                      {/* Quick Absence Toggle Button */}
                      <button
                        type="button"
                        onClick={() => {
                          const isCurrentlyAbsent = record?.status === 'absent';
                          handleQuickRegister(
                            emp,
                            isCurrentlyAbsent ? (settings.morningStartTime || '07:00') : '00:00',
                            isCurrentlyAbsent ? 'on_time' : 'absent',
                            record?.reasonCategory || 'other',
                            isCurrentlyAbsent ? '' : 'تسجيل غياب اليوم',
                            false,
                            isCurrentlyAbsent ? record?.departureTime : ''
                          );
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                          record?.status === 'absent'
                            ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                            : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                        }`}
                        title={record?.status === 'absent' ? 'إلغاء الغياب' : 'تسجيل غياب اليوم للتنبيه الفوري'}
                      >
                        <UserRoundX className="w-3.5 h-3.5" />
                        <span>{record?.status === 'absent' ? 'غائب اليوم' : 'تسجيل غياب'}</span>
                      </button>

                      {/* Quick No-Checkout Toggle Button */}
                      <button
                        type="button"
                        onClick={() => {
                          const isCurrentlyNoCheckout = record?.status === 'no_checkout' || record?.hasNoCheckout;
                          handleQuickRegister(
                            emp,
                            record?.arrivalTime || (settings.morningStartTime || '07:00'),
                            isCurrentlyNoCheckout ? 'on_time' : 'no_checkout',
                            record?.reasonCategory || 'other',
                            isCurrentlyNoCheckout ? '' : 'لم يتم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام (انصراف تلقائي 01:00 م)',
                            false,
                            isCurrentlyNoCheckout ? '' : (record?.departureTime || settings.defaultDepartureTime || '13:00')
                          );
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                          record?.status === 'no_checkout'
                            ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                            : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200'
                        }`}
                        title={record?.status === 'no_checkout' ? 'إلغاء حالة عدم تسجيل الانصراف' : 'تسجيل حالة عدم تسجيل انصراف اليوم (مع وقت تلقائي 01:00 م)'}
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{record?.status === 'no_checkout' ? 'لم يسجل انصراف' : 'عدم تسجيل انصراف'}</span>
                      </button>

                      {/* Notice button for unrecorded checkout */}
                      {record?.status === 'no_checkout' && (
                        <button
                          type="button"
                          onClick={() => openFormalNotice(emp.id, 'no_checkout')}
                          className="px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors shadow-2xs cursor-pointer"
                          title="إصدار خطاب لفت نظر وزاري لعدم تسجيل الانصراف"
                        >
                          <FileText className="w-3.5 h-3.5 text-emerald-600" />
                          <span>لفت نظر</span>
                        </button>
                      )}

                      {/* Quick Edit Trigger */}
                      {record && (
                        <button
                          onClick={() => handleOpenEditModal(record)}
                          className="text-xs text-slate-600 hover:text-slate-900 font-semibold underline flex items-center gap-1"
                          title="تعديل التفاصيل أو العذر"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>تفاصيل</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Mode 2: History & Archive */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Filters Bar */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-emerald-600 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="البحث باسم الموظف..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pr-10 pl-4 py-2 bg-white border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">الحالة:</span>
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 font-bold"
              >
                <option value="all">جميع الحالات</option>
                <option value="late">تأخير صباحي</option>
                <option value="no_checkout">عدم تسجيل انصراف</option>
                <option value="on_time">حضور منتظم</option>
                <option value="excused">بعذر رسمي</option>
                <option value="absent">غياب اليوم</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="p-3">التاريخ</th>
                  <th className="p-3">الموظف</th>
                  <th className="p-3">الحالة</th>
                  <th className="p-3">وقت الوصول</th>
                  <th className="p-3">وقت الانصراف</th>
                  <th className="p-3">مقدار التأخير</th>
                  <th className="p-3">تفاصيل وملاحظات</th>
                  <th className="p-3 text-center">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map(record => {
                  const totalDelay = attendanceRecords
                    .filter(r => r.employeeId === record.employeeId)
                    .reduce((sum, r) => sum + r.delayMinutes, 0);
                  const isDeduction = totalDelay >= 420; // 7 hours: حسم
                  const isNotice = totalDelay >= 180 && totalDelay < 420; // 3 hours: لفت نظر
                  const canTakeAction = totalDelay >= 180;

                  return (
                  <tr key={record.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-bold text-slate-800 font-mono">{record.date}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{record.employeeName}</span>
                        {isDeduction && (
                          <button
                            onClick={() => openFormalNotice(record.employeeId, 'deduction', 'all')}
                            className="flex items-center gap-1 px-2 py-1 bg-rose-100 text-rose-700 hover:bg-rose-200 rounded-lg text-xs font-bold transition-colors"
                            title={`تجاوز التأخير 7 ساعات (الإجمالي: ${Math.floor(totalDelay / 60)} س و ${totalDelay % 60} د) - انقر لإصدار إشعار حسم`}
                          >
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>حسم (7 س)</span>
                          </button>
                        )}
                        {isNotice && (
                          <button
                            onClick={() => openFormalNotice(record.employeeId, 'warning', 'all')}
                            className="flex items-center gap-1 px-2 py-1 bg-amber-100 text-amber-700 hover:bg-amber-200 rounded-lg text-xs font-bold transition-colors"
                            title={`تجاوز التأخير 3 ساعات (الإجمالي: ${Math.floor(totalDelay / 60)} س و ${totalDelay % 60} د) - انقر لإصدار لفت نظر`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>لفت نظر (3 س)</span>
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg font-bold text-[11px] border ${STATUS_LABELS[record.status]?.bg || 'bg-slate-50'} ${STATUS_LABELS[record.status]?.text || 'text-slate-700'} ${STATUS_LABELS[record.status]?.border || 'border-slate-200'}`}>
                        {record.status === 'no_checkout' && <LogOut className="w-3 h-3" />}
                        {record.status === 'on_time' && <CheckCheck className="w-3 h-3" />}
                        {record.status === 'late' && <AlertCircle className="w-3 h-3" />}
                        {record.status === 'absent' && <UserRoundX className="w-3 h-3" />}
                        <span>{STATUS_LABELS[record.status]?.label || record.status}</span>
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-700">{to12h(record.arrivalTime)}</td>
                    <td className="p-3 font-mono text-slate-700">
                      {record.departureTime ? (
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold">{to12h(record.departureTime)}</span>
                          {record.status === 'no_checkout' && (
                            <span className="text-[10px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-sans font-bold">
                              تلقائي
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                          لم يسجل
                        </span>
                      )}
                    </td>
                    <td className="p-3 font-bold">
                      {record.delayMinutes > 0 ? (
                        <span className="text-amber-700 font-mono">+{record.delayMinutes} دقيقة</span>
                      ) : (
                        <span className="text-emerald-700">لا يوجد</span>
                      )}
                    </td>
                    <td className="p-3 text-slate-500 max-w-xs truncate">{record.reasonDetails || '-'}</td>
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => canTakeAction && openFormalNotice(record.employeeId, totalDelay >= 420 ? 'deduction' : 'warning', 'all')}
                          className={`p-1 rounded ${totalDelay >= 420 ? 'hover:bg-rose-100 text-rose-600' : totalDelay >= 180 ? 'hover:bg-amber-100 text-amber-600' : 'text-slate-300 cursor-not-allowed'}`}
                          title={totalDelay >= 420 ? "إصدار إشعار حسم (تجاوز 7 ساعات)" : totalDelay >= 180 ? "إصدار إشعار لفت نظر (تجاوز 3 ساعات)" : `إجمالي التأخير لم يبلغ 3 ساعات (الإجمالي: ${Math.floor(totalDelay / 60)} ساعة و ${totalDelay % 60} دقيقة)`}
                          disabled={!canTakeAction}
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleOpenEditModal(record)}
                          className="p-1 hover:bg-slate-200 rounded text-slate-600"
                          title="تعديل السجل"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => onDeleteRecord(record.id)}
                          className="p-1 hover:bg-rose-100 rounded text-rose-600"
                          title={trash ? 'حذف (يُنقل إلى سلة المحذوفات)' : 'حذف'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )})}
              </tbody>
            </table>
          </div>

          {filteredHistory.length === 0 && (
            <div className="p-8 text-center text-slate-400 text-xs">
              لا توجد سجلاّت مطابقة لمعايير البحث.
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Stats */}
      {activeTab === 'stats' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
            <h3 className="font-bold text-slate-900 text-sm">
              إحصائيات التأخير وعدم تسجيل الانصراف
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 font-medium">الشهر:</span>
              <input
                type="month"
                value={chartMonth}
                onChange={e => setChartMonth(e.target.value)}
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700"
              />
              <button
                onClick={() => setIsStatsPrintModalOpen(true)}
                className="p-1.5 hover:bg-slate-200 bg-white border border-slate-200 text-slate-600 rounded-lg transition-colors"
                title="طباعة التقرير"
              >
                <Printer className="w-4 h-4 text-emerald-600" />
              </button>
            </div>
          </div>
          
          <div className="p-6">
            {chartData.length > 0 ? (
              <div className="space-y-8">
                <div className="h-80 w-full" dir="ltr">
                  <h4 className="text-center font-bold text-slate-700 mb-4 text-sm" dir="rtl">إجمالي دقائق التأخير (أعلى 10)</h4>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                      <XAxis 
                        dataKey="employeeName" 
                        angle={-45} 
                        textAnchor="end" 
                        height={60} 
                        tick={{ fontSize: 10, fill: '#64748b' }} 
                      />
                      <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                      <RechartsTooltip 
                        contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                        formatter={(value: number) => [`${value} دقيقة`, 'إجمالي التأخير']}
                      />
                      <Bar dataKey="totalDelay" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* All Employees Total Delays Table */}
                <div className="mt-8 border-t border-slate-200 pt-6">
                  <h4 className="font-bold text-slate-900 mb-4 text-sm">تفاصيل إجمالي التأخير وحالات عدم الانصراف لجميع الموظفين ({chartMonth})</h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-3">م</th>
                          <th className="p-3">اسم الموظف</th>
                          <th className="p-3 text-center">مرات التأخير</th>
                          <th className="p-3 text-center">عدم تسجيل انصراف</th>
                          <th className="p-3 text-center">إجمالي الدقائق</th>
                          <th className="p-3 text-center">إجمالي الساعات</th>
                          <th className="p-3 text-center w-1/4">مؤشر التأخير التراكمي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {allStatsData.map((stat, index) => {
                          const percentage = Math.min((stat.totalDelay / 420) * 100, 100);
                          return (
                          <tr key={stat.employeeName} className="hover:bg-slate-50 transition-colors">
                            <td className="p-3 text-slate-500 font-medium w-10 text-center">{index + 1}</td>
                            <td className="p-3 font-bold text-slate-800">{stat.employeeName}</td>
                            <td className="p-3 text-center font-mono bg-slate-50/50">{stat.delayCount}</td>
                            <td className="p-3 text-center font-mono">
                              {stat.noCheckoutCount > 0 ? (
                                <span className="bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded-full">
                                  {stat.noCheckoutCount}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="p-3 text-center font-bold text-amber-700">{stat.totalDelay} د</td>
                            <td className="p-3 text-center font-bold text-rose-700">
                              {Math.floor(stat.totalDelay / 60)} س و {stat.totalDelay % 60} د
                            </td>
                            <td className="p-3 align-middle">
                              <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden flex">
                                <div 
                                  className={`h-2.5 rounded-full transition-all ${
                                    stat.totalDelay >= 420 ? 'bg-rose-600' : stat.totalDelay >= 180 ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`} 
                                  style={{ width: `${percentage}%` }}
                                ></div>
                              </div>
                              <div className="text-[10px] text-center mt-1 text-slate-500">
                                {stat.totalDelay >= 420 ? 'بلغ 7 ساعات (حسم)' : stat.totalDelay >= 180 ? 'بلغ 3 ساعات (لفت نظر)' : 'ضمن الحد المقبول'}
                              </div>
                            </td>
                          </tr>
                        )})}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                لا توجد بيانات للشهر المحدد.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Single Delay Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                {formData.status === 'no_checkout' ? (
                  <>
                    <LogOut className="w-5 h-5 text-emerald-600" />
                    <span>{editingRecord ? 'تعديل حالة عدم الانصراف' : 'تسجيل حالة عدم تسجيل انصراف'}</span>
                  </>
                ) : (
                  <>
                    <Timer className="w-5 h-5 text-emerald-600" />
                    <span>{editingRecord ? 'تعديل سجل الحضور' : 'تسجيل حالة حضور / تأخير'}</span>
                  </>
                )}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">التاريخ *</label>
                  <DualDateInput
                    required
                    value={formData.date}
                    onChange={date => setFormData({ ...formData, date })}
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">وقت الوصول الفعلي *</label>
                  <input
                    type="time"
                    required
                    value={formData.arrivalTime}
                    onChange={e => setFormData({ ...formData, arrivalTime: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-medium text-slate-700">وقت الانصراف (قابل للتعديل)</label>
                  <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-bold border border-emerald-200">
                    تلقائي: {settings.defaultDepartureTime || '13:00'} م
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={formData.departureTime}
                    onChange={e => setFormData({ ...formData, departureTime: e.target.value })}
                    placeholder={settings.defaultDepartureTime || '13:00'}
                    className="flex-1 p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, departureTime: settings.defaultDepartureTime || '13:00' })}
                    className="px-3 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition-colors border border-emerald-600 shrink-0 shadow-xs"
                    title="تعيين الوقت التلقائي (01:00 م)"
                  >
                    ضبط 01:00 م
                  </button>
                </div>
                {formData.status === 'no_checkout' && (
                  <p className="text-[11px] text-emerald-700 mt-1 font-medium">
                    💡 الحالة محددة كـ "عدم تسجيل انصراف" - تم اعتماد وقت الانصراف التلقائي ({formData.departureTime || settings.defaultDepartureTime || '13:00'} م) ويمكنك تعديله لأي وقت.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الموظف *</label>
                <EmployeeSearchSelect
                  employees={employees}
                  value={formData.employeeId}
                  onChange={employeeId => setFormData({ ...formData, employeeId })}
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">حالة الحضور والانصراف</label>
                <select
                  value={formData.status}
                  onChange={e => {
                    const newStatus = e.target.value as AttendanceStatus;
                    const autoDep = settings.defaultDepartureTime || '13:00';
                    setFormData({
                      ...formData,
                      status: newStatus,
                      departureTime: newStatus === 'no_checkout'
                        ? (formData.departureTime || autoDep)
                        : formData.departureTime,
                      reasonDetails: newStatus === 'no_checkout' && !formData.reasonDetails 
                        ? 'لم يتم توثيق أو تسجيل بصمة الانصراف بنهاية الدوام' 
                        : formData.reasonDetails
                    });
                  }}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                >
                  <option value="late">تأخير صباحي</option>
                  <option value="no_checkout">عدم تسجيل انصراف</option>
                  <option value="excused">تأخير بعذر رسمي</option>
                  <option value="on_time">منتظم</option>
                  <option value="absent">غياب اليوم</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">تفاصيل العذر أو الملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="مثال: مراجعة مستشفى / خروج دون تسجيل بصمة الانصراف..."
                  value={formData.reasonDetails}
                  onChange={e => setFormData({ ...formData, reasonDetails: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-xl font-medium"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className={`px-5 py-2 text-white rounded-xl font-medium shadow-sm transition-colors ${
                    formData.status === 'no_checkout' 
                      ? 'bg-purple-600 hover:bg-purple-700' 
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  حفظ السجل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stats Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isStatsPrintModalOpen}
        onClose={() => setIsStatsPrintModalOpen(false)}
        title="تقرير إجمالي تأخير الموظفين"
        subtitle={`الشهر: ${chartMonth}`}
        settings={settings}
        orientation="portrait"
      >
        <div className="space-y-4">
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border text-center">م</th>
                <th className="p-2 border">اسم الموظف</th>
                <th className="p-2 border text-center">مرات التأخير</th>
                <th className="p-2 border text-center">عدم تسجيل انصراف</th>
                <th className="p-2 border text-center">إجمالي الدقائق</th>
                <th className="p-2 border text-center">إجمالي الساعات</th>
                <th className="p-2 border text-center w-32">مؤشر التأخير التراكمي</th>
              </tr>
            </thead>
            <tbody>
              {allStatsData.length > 0 ? (
                allStatsData.map((stat, index) => {
                  const percentage = Math.min((stat.totalDelay / 420) * 100, 100);
                  return (
                  <tr key={stat.employeeName}>
                    <td className="p-2 border text-center">{index + 1}</td>
                    <td className="p-2 border font-bold">{stat.employeeName}</td>
                    <td className="p-2 border text-center">{stat.delayCount}</td>
                    <td className="p-2 border text-center font-bold text-purple-800">{stat.noCheckoutCount || 0}</td>
                    <td className="p-2 border text-center font-bold text-amber-700">{stat.totalDelay} د</td>
                    <td className="p-2 border text-center font-bold text-rose-700">
                      {Math.floor(stat.totalDelay / 60)} س و {stat.totalDelay % 60} د
                    </td>
                    <td className="p-2 border align-middle">
                      <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden flex">
                        <div 
                          className={`h-1.5 rounded-full ${
                            stat.totalDelay >= 420 ? 'bg-rose-600' : stat.totalDelay >= 180 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`} 
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                      <div className="text-[8px] text-center mt-0.5 text-slate-500">
                        {stat.totalDelay >= 420 ? 'بلغ 7 ساعات (حسم)' : stat.totalDelay >= 180 ? 'بلغ 3 ساعات (لفت نظر)' : 'ضمن الحد المقبول'}
                      </div>
                    </td>
                  </tr>
                )})
              ) : (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400 font-bold">لا توجد بيانات للشهر المحدد.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="سجل الحضور والتأخير والانصراف للموظفين"
        subtitle={`التاريخ: ${getDualDateString(selectedDate)}`}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-4">
          {(() => {
            // تحويل الوقت إلى نظام 12 ساعة مع ص/م (مثل 13:15 ← 01:15 م)
            const to12h = (t?: string) => {
              if (!t) return '';
              const [hh, mm] = t.split(':').map(Number);
              if (isNaN(hh) || isNaN(mm)) return t;
              const period = hh >= 12 ? 'م' : 'ص';
              const h12 = hh % 12 === 0 ? 12 : hh % 12;
              return `${String(h12).padStart(2, '0')}:${String(mm).padStart(2, '0')} ${period}`;
            };
            const cell = 'px-2 py-1.5 border border-slate-300 align-middle';
            const head = 'px-2 py-2 border border-slate-300 bg-slate-100 text-slate-800 font-bold text-center whitespace-nowrap';
            return (
              <table className="w-full text-right border-collapse text-[11px] leading-snug" style={{ tableLayout: 'fixed' }}>
                <colgroup>
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '20%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '11%' }} />
                  <col style={{ width: '21%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th className={head}>التاريخ</th>
                    <th className={head}>اسم الموظف</th>
                    <th className={head}>الحضور المعتمد</th>
                    <th className={head}>الوصول الفعلي</th>
                    <th className={head}>وقت الانصراف</th>
                    <th className={head}>دقائق التأخير</th>
                    <th className={head}>الحالة</th>
                    <th className={head}>تفاصيل وملاحظات</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.length > 0 ? (
                    filteredHistory.map((record, idx) => {
                      const isLate = record.delayMinutes > 0;
                      const status = STATUS_LABELS[record.status];
                      return (
                        <tr key={record.id} className={idx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}>
                          <td className={`${cell} text-center whitespace-nowrap font-mono text-slate-700`}>{record.date.replace(/-/g, '/')}</td>
                          <td className={`${cell} font-bold text-slate-900`}>{record.employeeName}</td>
                          <td className={`${cell} text-center whitespace-nowrap font-mono text-slate-700`}>{to12h(record.scheduledTime)}</td>
                          <td className={`${cell} text-center whitespace-nowrap font-mono font-bold ${isLate ? 'text-amber-700' : 'text-slate-900'}`}>{to12h(record.arrivalTime)}</td>
                          <td className={`${cell} text-center font-mono text-slate-700`}>
                            {record.departureTime
                              ? <span className="whitespace-nowrap">{to12h(record.departureTime)}{record.status === 'no_checkout' ? ' (تلقائي)' : ''}</span>
                              : (record.status === 'no_checkout' ? `لم يسجل (تلقائي ${to12h(settings.defaultDepartureTime || '13:00')})` : '—')}
                          </td>
                          <td className={`${cell} text-center ${isLate ? 'font-bold text-rose-700' : 'text-slate-400'}`}>
                            {isLate ? formatMinutes(record.delayMinutes) : '—'}
                          </td>
                          <td className={`${cell} text-center font-bold ${status?.text || 'text-slate-700'}`}>{status?.label || record.status}</td>
                          <td className={`${cell} text-slate-600`}>{record.reasonDetails || '—'}</td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="p-4 border border-slate-300 text-center text-slate-400 font-bold">لا توجد سجلات مطابقة.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            );
          })()}
        </div>
      </PrintPreviewModal>

      {/* Warning Notice Modal (Isolated for CSS Print) */}
      {noticeRecord && (
        (() => {
          const noticeTotalDelay = attendanceRecords
            .filter(r => r.employeeId === noticeRecord.employeeId)
            .reduce((sum, r) => sum + r.delayMinutes, 0);
          const isDeduction = noticeTotalDelay >= 420;
            
          return (
        <div id="warning-notice-modal" className="fixed inset-0 z-[999] flex items-center justify-center bg-slate-900/80 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Header / Action Bar (Hidden on Print) */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center sticky top-0 z-10 print-hidden-bar">
              <h3 className="font-bold text-slate-800">
                {isDeduction ? 'إشعار حسم لتجاوز 7 ساعات تأخير' : 'إشعار لفت نظر لتجاوز 3 ساعات تأخير'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const printContent = document.getElementById('warning-notice-modal-content');
                    if (printContent) {
                      const printWindow = openStyledPrintWindow({
                        title: isDeduction ? 'إشعار حسم لتجاوز ساعات التأخير' : 'إشعار لفت نظر لتجاوز ساعات التأخير',
                        bodyHtml: printContent.innerHTML,
                        pageCss: '@page { size: A4 portrait; margin: 1cm; }',
                        width: 800,
                        height: 900,
                      });
                      if (!printWindow) {
                        alert('الرجاء السماح بالنوافذ المنبثقة (Pop-ups) لطباعة الإشعار.');
                        return;
                      }
                    }
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold flex items-center gap-2 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  طباعة الإشعار
                </button>
                <button
                  onClick={() => setNoticeRecord(null)}
                  className="p-2 text-slate-500 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable Content */}
            <div id="warning-notice-modal-content" className="p-8 md:p-12 bg-white space-y-8 warning-notice-body">
              
              {/* Official Header */}
              <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
                <div className="space-y-1 font-bold text-slate-800 text-sm">
                  <p>المملكة العربية السعودية</p>
                  <p>وزارة التعليم</p>
                  <p>المدرسة: {settings.schoolName}</p>
                </div>
                <div className="text-center">
                  {settings.logoUrl && (
                    <img src={settings.logoUrl} alt="الشعار" className="h-16 mx-auto object-contain mb-2" />
                  )}
                </div>
                <div className="space-y-1 font-bold text-slate-800 text-sm text-left">
                  <p>التاريخ: {getDualDateString(noticeRecord.date)}</p>
                  <p>الموضوع: {isDeduction ? 'إشعار حسم لتجاوز 7 ساعات تأخير' : 'لفت نظر لتجاوز 3 ساعات تأخير'}</p>
                </div>
              </div>

              {/* Title */}
              <div className="text-center space-y-2 pb-4">
                <h2 className="text-2xl font-bold text-slate-900 border-b-2 border-slate-900 inline-block pb-2">
                  {isDeduction ? 'إشعار حسم لتجاوز ساعات التأخير (7 ساعات)' : 'إشعار لفت نظر لتجاوز ساعات التأخير (3 ساعات)'}
                </h2>
              </div>
              
              <div className="space-y-6 text-slate-900 text-lg leading-relaxed">
                <p className="font-bold">المكرم / {noticeRecord.employeeName} <span className="mr-4 text-slate-600 font-normal">المحترم،</span></p>
                
                <p>السلام عليكم ورحمة الله وبركاته،</p>
                
                <p className="text-justify leading-loose">
                  {isDeduction ? (
                    <>
                      نظراً لتجاوزكم الحد النظامي المسموح به للتأخير الصباحي وبلوغ مجموع ساعات التأخير التراكمي <span className="font-bold px-1">{Math.floor(noticeTotalDelay / 60)} ساعة و {noticeTotalDelay % 60} دقيقة</span> خلال الفترة الماضية (بلوغ 7 ساعات فأكثر والموجبة للحسم النظامي)، 
                      حيث كان آخر تأخير مسجل في يوم <span className="font-bold px-1">{getDualDateString(noticeRecord.date)}</span>.
                    </>
                  ) : (
                    <>
                      نظراً لتجاوزكم الحد المسموح به للتأخير الصباحي وبلوغ مجموع ساعات التأخير التراكمي <span className="font-bold px-1">{Math.floor(noticeTotalDelay / 60)} ساعة و {noticeTotalDelay % 60} دقيقة</span> خلال الفترة الماضية (بلوغ 3 ساعات والموجبة للفت النظر)، 
                      حيث كان آخر تأخير مسجل في يوم <span className="font-bold px-1">{getDualDateString(noticeRecord.date)}</span>.
                    </>
                  )}
                </p>

                <p className="text-justify leading-loose">
                  {isDeduction ? (
                    <>
                      عليه، نود إحاطتكم بأنه سيتم استكمال الإجراءات النظامية المعتمدة بالحسم وفقاً للأنظمة واللوائح الوزارية المنظمة للانضباط الوظيفي، ونأمل منكم التقيد التام بمواعيد الدوام الرسمي.
                    </>
                  ) : (
                    <>
                      عليه، نأمل منكم الحرص والالتزام بمواعيد الدوام الرسمي وفقاً للأنظمة والتعليمات المنظمة لذلك، وتفادي تكرار ذلك مستقبلاً لضمان سير العملية التعليمية والإدارية وتجنب الإجراءات النظامية المترتبة عند بلوغ 7 ساعات (الحسم).
                    </>
                  )}
                </p>

                <p>وتقبلوا تحياتنا،،،</p>
              </div>

              <div className="flex justify-between items-end pt-20">
                <div className="text-center w-1/2">
                  <p className="font-bold text-slate-900 mb-10">توقيع الموظف بالعلم</p>
                  <div className="border-b-2 border-slate-400 border-dashed w-1/2 mx-auto"></div>
                </div>
                <div className="text-center w-1/2">
                  <p className="font-bold text-slate-900 mb-10">مدير المدرسة</p>
                  <p className="font-bold text-slate-900">{settings.principalName || '....................'}</p>
                </div>
              </div>

            </div>
          </div>
        </div>
        );
        })()
      )}

      {/* Ready-Made Formal Notice Modal */}
      <FormalNoticeModal
        isOpen={isFormalNoticeOpen}
        onClose={() => setIsFormalNoticeOpen(false)}
        employees={employees}
        attendanceRecords={attendanceRecords}
        settings={settings}
        defaultEmployeeId={formalNoticeEmployeeId}
        defaultNoticeType={formalNoticeType}
        selectedMonth={selectedDate.substring(0, 7)}
        defaultPeriod={formalNoticePeriod}
      />

      {/* Instant Smart Substitute Prompt Modal on Absence/Late */}
      {substitutePromptTeacher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col" dir="rtl">
            <div className="p-4 bg-gradient-to-l from-emerald-800 to-emerald-950 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 font-bold">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white">الاستبدال الذكي الفوري (بنقرة واحدة)</h3>
                  <p className="text-[11px] text-emerald-200">
                    رصد {substitutePromptTeacher.status === 'absent' ? 'غياب' : 'تأخر'} معلم لديه جدول حصص اليوم
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSubstitutePromptTeacher(null)}
                className="p-1 text-slate-400 hover:text-white rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs space-y-1">
                <p className="font-bold text-amber-900 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    تم رصد المعلم ({substitutePromptTeacher.employee.name}) كـ &quot;{STATUS_LABELS[substitutePromptTeacher.status]?.label}&quot; اليوم ({DAYS_MAP[substitutePromptTeacher.day]?.ar}).
                  </span>
                </p>
                <p className="text-amber-800 text-[11px]">
                  المعلم لديه ({substitutePromptTeacher.slots.length}) حصص مجدولة بحاجة إلى تغطية عاجلة.
                </p>
              </div>

              {/* Slots preview */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 block">الحصص المتأثرة:</span>
                <div className="grid grid-cols-2 gap-2">
                  {substitutePromptTeacher.slots.map(s => (
                    <div key={s.id} className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                      <span className="font-bold text-slate-900">الحصة {s.periodNumber}</span> - <span className="text-slate-700">{s.className}</span>
                      <p className="text-[10px] text-emerald-700 font-semibold">{s.subject}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600 space-y-1">
                <p className="font-bold text-slate-800 flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-emerald-600" />
                  <span>التوزيع الذكي لرصيد الاحتياط بالتساوي:</span>
                </p>
                <p className="text-[11px]">
                  سيقوم النظام تلقائياً باختيار أفضل المعلمين الشاغرين في تلك الحصص مع مراعاة التساوي في الرصيد وتوليد إشعار T فوري.
                </p>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => {
                  const empId = substitutePromptTeacher.employee.id;
                  setSubstitutePromptTeacher(null);
                  if (onNavigateToSubstitutes) {
                    onNavigateToSubstitutes(empId);
                  }
                }}
                className="px-3 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold transition-colors"
              >
                جدول الانتظار اليدوي
              </button>

              <button
                onClick={handleExecutePromptSubstitute}
                className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-md transition-all"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>⚡ الاستبدال الذكي بنقرة واحدة فوراً</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* T-Format Notice Modal for instant messaging */}
      <TFormatNoticeModal
        isOpen={isTModalOpen}
        onClose={() => setIsTModalOpen(false)}
        notices={tNoticesQueue}
        settings={settings}
        title="⚡ تم اعتماد البديل بنجاح (رسالة T الفورية)"
      />
    </div>
  );
};
