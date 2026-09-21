import React, { useState, useEffect } from 'react';
import { 
  BarChart3, FileSpreadsheet, Printer, Users, Clock, AlertCircle, Award, CheckCircle2, PieChart,
  SlidersHorizontal, ArrowUp, ArrowDown, Eye, EyeOff, RotateCcw, X, GripVertical, Check, Sparkles, ShieldCheck, FileText,
  LogOut, UserX, UserCheck, AlertTriangle, Search, Filter, Share2, MessageSquare, CalendarRange, Timer, ShieldAlert, CheckCheck,
  ChevronRight, ChevronLeft, Calendar as CalendarIcon, ExternalLink, HelpCircle, PhoneCall, Building2, HeartPulse, Stethoscope, Briefcase
} from 'lucide-react';
import { Employee, TimetableSlot, MorningAttendanceRecord, SchoolSettings, SupervisionDuty } from '../types';
import { ROLE_LABELS, REASON_LABELS, formatMinutes, exportToCSV, getDualDateStringWithDay, getDualDateString } from '../utils/helpers';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';
import { motion, AnimatePresence } from 'motion/react';

export interface WidgetItem {
  id: string;
  title: string;
  description: string;
  visible: boolean;
  category: string;
}

const DEFAULT_WIDGETS: WidgetItem[] = [
  {
    id: 'stats_overview',
    title: 'مؤشرات الانضباط والجاهزية العامة',
    description: 'بطاقات ملخصة لعدد الموظفين، نسبة الانضباط، وإجمالي الحصص.',
    visible: true,
    category: 'إحصائيات سريعة',
  },
  {
    id: 'daily_no_checkout',
    title: 'متابعة عدم تسجيل الانصراف اليومي',
    description: 'حصر الموظفين الذين لم يسجلوا وقت الانصراف اليوم والتنبيهات المباشرة.',
    visible: true,
    category: 'الحضور والانصراف',
  },
  {
    id: 'teacher_load',
    title: 'تقرير توزيع نصاب الحصص الأسبوعي للمعلمين',
    description: 'متابعة عدد الحصص المسندة لكل معلم مقارنة بالنصاب المسموح.',
    visible: true,
    category: 'الجدول والنصاب',
  },
  {
    id: 'monthly_delays',
    title: 'تقرير التأخير الصباحي التراكمي والتجاوزات',
    description: 'جدول تفصيلي بدقائق التأخير وحالة تجاوز الحد الشهري المسموح.',
    visible: true,
    category: 'الحضور والتأخير',
  },
  {
    id: 'reason_distribution',
    title: 'توزيع أسباب التأخير الصباحي',
    description: 'رسم بياني تحليلي لأسباب عدم الانضباط الصباحي والنسب المئوية.',
    visible: true,
    category: 'تحليلات وبيانات',
  },
  {
    id: 'honors_card',
    title: 'لوحة التكريم والشركاء الأكثر انضباطاً',
    description: 'قائمة المعلمين المتميزين بالالتزام التام بدون أي تأخيرات.',
    visible: true,
    category: 'التكريم والتميز',
  },
];

const LOCAL_STORAGE_KEY = 'school_dashboard_widgets_v2';

interface ReportsAndStatsProps {
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  attendanceRecords: MorningAttendanceRecord[];
  settings: SchoolSettings;
  supervisionDuties?: SupervisionDuty[];
  onAddRecord?: (newRecordData: Omit<MorningAttendanceRecord, 'id'>) => void;
  onUpdateRecord?: (updatedRecord: MorningAttendanceRecord) => void;
}

export const ReportsAndStats: React.FC<ReportsAndStatsProps> = ({
  employees,
  timetableSlots,
  attendanceRecords,
  settings,
  onAddRecord,
  onUpdateRecord,
}) => {
  const todayStr = new Date().toISOString().substring(0, 10);
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().substring(0, 7));
  const [selectedDailyDate, setSelectedDailyDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'monthly_delays' | 'daily_no_checkout' | 'monthly_no_checkout' | 'monthly_report' | 'dashboard'>('monthly_delays');
  const [noCheckoutViewMode, setNoCheckoutViewMode] = useState<'monthly' | 'daily'>('daily');
  const [delayFilter, setDelayFilter] = useState<'all' | 'critical' | 'within_limit'>('all');
  const [noCheckoutFilter, setNoCheckoutFilter] = useState<'all' | 'no_checkout' | 'attended_no_checkout' | 'not_registered' | 'checked_out' | 'absent'>('all');
  const [monthlyNoCheckoutFilter, setMonthlyNoCheckoutFilter] = useState<'all' | 'violators' | 'repeat' | 'compliant'>('all');
  const [monthlySearchTerm, setMonthlySearchTerm] = useState<string>('');
  const [monthlyRoleFilter, setMonthlyRoleFilter] = useState<string>('all');
  const [dailySearchQuery, setDailySearchQuery] = useState<string>('');
  const [dailyRoleFilter, setDailyRoleFilter] = useState<'all' | 'teachers' | 'admins'>('all');
  
  // Dedicated Monthly Morning Delay Filters:
  const [delayDeptFilter, setDelayDeptFilter] = useState<string>('all');
  const [delaySeverityFilter, setDelaySeverityFilter] = useState<'all' | 'critical' | 'has_delay' | 'compliant'>('all');
  const [delaySearchQuery, setDelaySearchQuery] = useState<string>('');
  
  const [printType, setPrintType] = useState<'monthly_delays' | 'monthly_no_checkout' | 'daily_no_checkout' | 'monthly_comprehensive'>('monthly_delays');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);
  const [copiedNoticeEmployeeId, setCopiedNoticeEmployeeId] = useState<string | null>(null);
  const [quickCheckoutModalEmployee, setQuickCheckoutModalEmployee] = useState<Employee | null>(null);
  const [quickCheckoutTime, setQuickCheckoutTime] = useState<string>(settings.officialCheckoutTime || settings.departureTime || '13:30');

  // Advanced Monthly Report Filter States:
  const [monthlyReportDeptFilter, setMonthlyReportDeptFilter] = useState<string>('all');
  const [monthlyReportAbsenceFilter, setMonthlyReportAbsenceFilter] = useState<string>('all');
  const [monthlyReportSearchQuery, setMonthlyReportSearchQuery] = useState<string>('');
  const [monthlyReportSortBy, setMonthlyReportSortBy] = useState<'name' | 'absentDays' | 'lateMinutes' | 'noCheckout'>('name');
  const [monthlyReportSortOrder, setMonthlyReportSortOrder] = useState<'asc' | 'desc'>('asc');

  // Load saved widget state from localStorage or use defaults
  const [widgets, setWidgets] = useState<WidgetItem[]>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed: WidgetItem[] = JSON.parse(saved);
        // Merge with defaults to ensure any new widget IDs exist
        const merged = DEFAULT_WIDGETS.map(def => {
          const found = parsed.find(p => p.id === def.id);
          return found ? { ...def, visible: found.visible } : def;
        });
        // Sort according to saved order
        const savedIds = parsed.map(p => p.id);
        merged.sort((a, b) => {
          const indexA = savedIds.indexOf(a.id);
          const indexB = savedIds.indexOf(b.id);
          if (indexA !== -1 && indexB !== -1) return indexA - indexB;
          return 0;
        });
        return merged;
      }
    } catch (e) {
      console.error('Failed to parse dashboard widgets config', e);
    }
    return DEFAULT_WIDGETS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(widgets));
    } catch (e) {
      console.error('Failed to save dashboard widgets config', e);
    }
  }, [widgets]);

  const toggleWidgetVisibility = (id: string) => {
    setWidgets(prev => prev.map(w => w.id === id ? { ...w, visible: !w.visible } : w));
  };

  const moveWidget = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= widgets.length) return;
    const updated = [...widgets];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setWidgets(updated);
  };

  const resetToDefaultWidgets = () => {
    setWidgets(DEFAULT_WIDGETS);
  };

  const filteredRecords = attendanceRecords.filter(r => r.date.startsWith(selectedMonth));

  // Employee delay aggregates for selected month
  const allEmployeeDelayStats = employees.map(emp => {
    const records = filteredRecords.filter(r => r.employeeId === emp.id);
    const lateRecords = records.filter(r => r.status === 'late' || r.status === 'excused');
    const totalMins = lateRecords.reduce((acc, r) => acc + r.delayMinutes, 0);
    const assignedSlots = timetableSlots.filter(s => s.employeeId === emp.id).length;

    return {
      employee: emp,
      totalLateDays: lateRecords.length,
      totalLateMinutes: totalMins,
      assignedSlots,
    };
  });

  // Compliant employees (0 delays)
  const compliantEmployees = allEmployeeDelayStats.filter(s => s.totalLateMinutes === 0);
  
  // Only show employees with delays in the tables
  const employeeDelayStats = allEmployeeDelayStats.filter(s => s.totalLateMinutes > 0);

  // Reason Distribution
  const reasonCounts: Record<string, number> = {};
  filteredRecords.forEach(r => {
    if (r.delayMinutes > 0) {
      reasonCounts[r.reasonCategory] = (reasonCounts[r.reasonCategory] || 0) + 1;
    }
  });

  const totalDelaysCount = Object.values(reasonCounts).reduce((a, b) => a + b, 0);

  // Daily attendance evaluation for unrecorded checkout report
  const dailyAttendanceForDate = attendanceRecords.filter(r => r.date === selectedDailyDate);

  const evaluatedDailyEmployees = employees.map(emp => {
    const record = dailyAttendanceForDate.find(r => r.employeeId === emp.id);
    const assignedSlotsToday = timetableSlots.filter(s => s.employeeId === emp.id);

    let checkoutStatus: 'no_checkout' | 'checked_out' | 'absent' | 'not_registered';
    let statusLabel = '';
    let arrivalTime = record?.arrivalTime || '-';
    let departureTime = record?.departureTime || '-';
    let note = record?.reasonDetails || '';

    if (!record) {
      checkoutStatus = 'not_registered';
      statusLabel = 'لم يتم تسجيل الحضور أو الانصراف';
    } else if (record.status === 'absent') {
      checkoutStatus = 'absent';
      statusLabel = 'غائب اليوم';
      note = record.reasonDetails || 'غياب موثق';
    } else if (record.status === 'no_checkout' || record.hasNoCheckout) {
      checkoutStatus = 'no_checkout';
      statusLabel = 'لم يسجل انصراف';
      departureTime = 'لم يسجل';
      note = record.reasonDetails || 'حاضر صباحاً - لم يوثق بصمة/توقيع الانصراف';
    } else if (record.departureTime && record.departureTime.trim() !== '') {
      checkoutStatus = 'checked_out';
      statusLabel = 'تم تسجيل الانصراف';
      departureTime = record.departureTime;
    } else {
      // Checked in with arrival time or status on_time / late / excused, but no departure time
      checkoutStatus = 'no_checkout';
      statusLabel = 'لم يسجل انصراف';
      departureTime = 'لم يسجل';
      note = record.reasonDetails || 'حاضر صباحاً - لم يسجل الانصراف بنهاية الدوام';
    }

    const isTeacher = emp.role === 'teacher' || emp.role === 'supervisor' || emp.role === 'teacher_m' || emp.role === 'teacher_f';

    return {
      employee: emp,
      record,
      checkoutStatus,
      statusLabel,
      arrivalTime,
      departureTime,
      note,
      isTeacher,
      assignedSlotsCount: assignedSlotsToday.length,
    };
  });

  // Calculate daily summary metrics
  const totalEmployeesCount = employees.length;
  const attendedDailyEmployees = evaluatedDailyEmployees.filter(e => e.record && e.record.status !== 'absent');
  const attendedCount = attendedDailyEmployees.length;
  const checkedOutCount = evaluatedDailyEmployees.filter(e => e.checkoutStatus === 'checked_out').length;
  const attendedNoCheckoutCount = evaluatedDailyEmployees.filter(e => e.checkoutStatus === 'no_checkout').length;
  const notRegisteredCount = evaluatedDailyEmployees.filter(e => e.checkoutStatus === 'not_registered').length;
  const totalWithoutCheckoutCount = attendedNoCheckoutCount + notRegisteredCount;
  const absentCount = evaluatedDailyEmployees.filter(e => e.checkoutStatus === 'absent').length;
  const complianceRate = attendedCount > 0 ? Math.round((checkedOutCount / attendedCount) * 100) : 0;

  // Available dates with attendance records in the database
  const datesWithRecords = Array.from(new Set(attendanceRecords.map(r => r.date))).filter(Boolean).sort().reverse();

  // For the today alert badge in tab:
  const todayRecords = attendanceRecords.filter(r => r.date === todayStr);
  const todayNoCheckoutEmployeesCount = employees.filter(emp => {
    const rec = todayRecords.find(r => r.employeeId === emp.id);
    if (!rec) return false;
    if (rec.status === 'absent') return false;
    if (rec.status === 'no_checkout' || rec.hasNoCheckout) return true;
    if (!rec.departureTime || rec.departureTime.trim() === '') return true;
    return false;
  }).length;

  // Filtered daily employees based on user selection & search
  const filteredDailyEmployees = evaluatedDailyEmployees.filter(item => {
    // Status filter
    if (noCheckoutFilter === 'all') {
      // Show all employees
    } else if (noCheckoutFilter === 'no_checkout') {
      // Show anyone who has NOT recorded departure (both attended without checkout and unrecorded)
      if (item.checkoutStatus !== 'no_checkout' && item.checkoutStatus !== 'not_registered') return false;
    } else if (noCheckoutFilter === 'attended_no_checkout') {
      // Only those who were logged present in morning but missed departure
      if (item.checkoutStatus !== 'no_checkout') return false;
    } else if (noCheckoutFilter === 'not_registered') {
      // Only those not recorded for today
      if (item.checkoutStatus !== 'not_registered') return false;
    } else if (noCheckoutFilter === 'checked_out') {
      if (item.checkoutStatus !== 'checked_out') return false;
    } else if (noCheckoutFilter === 'absent') {
      if (item.checkoutStatus !== 'absent') return false;
    }

    // Role filter
    if (dailyRoleFilter === 'teachers' && !item.isTeacher) return false;
    if (dailyRoleFilter === 'admins' && item.isTeacher) return false;

    // Search query
    if (dailySearchQuery.trim()) {
      const q = dailySearchQuery.trim().toLowerCase();
      const matchName = item.employee.name.toLowerCase().includes(q);
      const matchId = item.employee.nationalId?.toLowerCase().includes(q);
      const matchSubject = item.employee.subject?.toLowerCase().includes(q);
      if (!matchName && !matchId && !matchSubject) return false;
    }

    return true;
  });

  // Monthly comprehensive analysis for unrecorded checkout
  const monthlyNoCheckoutStats = employees.map(emp => {
    const monthRecords = attendanceRecords.filter(r => 
      r.date.startsWith(selectedMonth) && 
      r.employeeId === emp.id
    );

    // Present days in school
    const attendedRecords = monthRecords.filter(r => r.status !== 'absent');
    const absentRecords = monthRecords.filter(r => r.status === 'absent');

    // Present in morning but did not register departure
    const missedCheckoutRecords = attendedRecords.filter(r => 
      r.status === 'no_checkout' || 
      r.hasNoCheckout || 
      (!r.departureTime || r.departureTime.trim() === '')
    );

    const missedCheckoutDates = missedCheckoutRecords.map(r => r.date).sort();
    const missedCheckoutCount = missedCheckoutDates.length;
    const attendedDays = attendedRecords.length;
    const checkedOutDays = Math.max(0, attendedDays - missedCheckoutCount);
    const complianceRate = attendedDays > 0 
      ? Math.round((checkedOutDays / attendedDays) * 100) 
      : (monthRecords.length === 0 ? 100 : 0);

    const isTeacher = emp.role === 'teacher' || emp.role === 'supervisor' || emp.role === 'teacher_m' || emp.role === 'teacher_f';

    let administrativeStatus: 'compliant' | 'warning' | 'repeat_violation' | 'critical';
    let statusLabel = '';
    if (missedCheckoutCount === 0) {
      administrativeStatus = 'compliant';
      statusLabel = 'منضبط بالانصراف';
    } else if (missedCheckoutCount <= 2) {
      administrativeStatus = 'warning';
      statusLabel = 'تنبيه إداري أول';
    } else if (missedCheckoutCount <= 4) {
      administrativeStatus = 'repeat_violation';
      statusLabel = 'مخالفة متكررة (إنذار)';
    } else {
      administrativeStatus = 'critical';
      statusLabel = 'مساءلة إدارية';
    }

    return {
      employee: emp,
      monthRecords,
      attendedDays,
      absentDays: absentRecords.length,
      missedCheckoutCount,
      missedCheckoutDates,
      checkedOutDays,
      complianceRate,
      administrativeStatus,
      statusLabel,
      isTeacher,
    };
  });

  const monthlyActiveSchoolDates = Array.from(
    new Set(attendanceRecords.filter(r => r.date.startsWith(selectedMonth)).map(r => r.date))
  ).sort();
  const monthlyTotalIncidents = monthlyNoCheckoutStats.reduce((acc, s) => acc + s.missedCheckoutCount, 0);
  const monthlyViolatorsCount = monthlyNoCheckoutStats.filter(s => s.missedCheckoutCount > 0).length;
  const monthlyRepeatCount = monthlyNoCheckoutStats.filter(s => s.missedCheckoutCount >= 2).length;
  const monthlyCompliantCount = monthlyNoCheckoutStats.filter(s => s.missedCheckoutCount === 0).length;
  const monthlyTotalAttendedDays = monthlyNoCheckoutStats.reduce((acc, s) => acc + s.attendedDays, 0);
  const monthlyTotalCheckedOutDays = monthlyNoCheckoutStats.reduce((acc, s) => acc + s.checkedOutDays, 0);
  const monthlyOverallCompliance = monthlyTotalAttendedDays > 0 
    ? Math.round((monthlyTotalCheckedOutDays / monthlyTotalAttendedDays) * 100) 
    : 100;

  const currentDailyMonth = selectedDailyDate.substring(0, 7);
  const monthlyNoCheckoutViolations = monthlyNoCheckoutStats
    .filter(s => s.missedCheckoutCount > 0)
    .map(s => ({
      employee: s.employee,
      count: s.missedCheckoutCount,
      dates: s.missedCheckoutDates,
    }))
    .sort((a, b) => b.count - a.count);

  const filteredMonthlyEmployees = monthlyNoCheckoutStats.filter(item => {
    // Status filter
    if (monthlyNoCheckoutFilter === 'violators') {
      if (item.missedCheckoutCount === 0) return false;
    } else if (monthlyNoCheckoutFilter === 'repeat') {
      if (item.missedCheckoutCount < 2) return false;
    } else if (monthlyNoCheckoutFilter === 'compliant') {
      if (item.missedCheckoutCount > 0) return false;
    }

    // Role filter
    if (monthlyRoleFilter === 'TEACHER' && !item.isTeacher) return false;
    if (monthlyRoleFilter === 'ADMIN' && item.isTeacher) return false;
    if (monthlyRoleFilter === 'PRINCIPAL' && item.employee.role !== 'principal') return false;
    if (monthlyRoleFilter.startsWith('subject:')) {
      const targetSub = monthlyRoleFilter.replace('subject:', '');
      if (item.employee.subject !== targetSub) return false;
    }

    // Search query
    if (monthlySearchTerm.trim()) {
      const q = monthlySearchTerm.trim().toLowerCase();
      const matchName = item.employee.name.toLowerCase().includes(q);
      const matchId = item.employee.nationalId?.toLowerCase().includes(q);
      const matchSubject = item.employee.subject?.toLowerCase().includes(q);
      if (!matchName && !matchId && !matchSubject) return false;
    }

    return true;
  });

  // Unique Departments and Specializations derived from employees
  const availableDepartments = React.useMemo(() => {
    const depts = new Set<string>();
    employees.forEach(emp => {
      if (emp.subject && emp.subject.trim()) {
        depts.add(emp.subject.trim());
      }
    });
    return Array.from(depts).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [employees]);

  // Comprehensive Monthly Stats per Employee (Attendance, Delays, Absences & No Checkouts)
  const monthlyComprehensiveStats = React.useMemo(() => {
    return employees.map(emp => {
      const records = filteredRecords.filter(r => r.employeeId === emp.id);

      // Attendance
      const presentRecords = records.filter(r => r.status !== 'absent');
      const attendedDays = presentRecords.length;

      // Absences
      const absentRecords = records.filter(r => r.status === 'absent');
      const absentDays = absentRecords.length;

      // Excused vs Unexcused Absences
      const excusedAbsentRecords = absentRecords.filter(r => r.isApproved === true);
      const unexcusedAbsentRecords = absentRecords.filter(r => r.isApproved === false);

      // Categorized Absences by Reason
      const sickLeaveRecords = absentRecords.filter(
        r => r.reasonCategory === 'health' || (r.reasonDetails && r.reasonDetails.includes('مرض'))
      );
      const emergencyLeaveRecords = absentRecords.filter(
        r => r.reasonCategory === 'family' || (r.reasonDetails && r.reasonDetails.includes('اضطرار'))
      );
      const officialDutyRecords = absentRecords.filter(
        r => r.reasonCategory === 'official_permission' || 
             (r.reasonDetails && (r.reasonDetails.includes('رسمي') || r.reasonDetails.includes('مهمة') || r.reasonDetails.includes('إذن')))
      );
      const otherAbsenceRecords = absentRecords.filter(
        r => !sickLeaveRecords.includes(r) && !emergencyLeaveRecords.includes(r) && !officialDutyRecords.includes(r)
      );

      // Morning Delays
      const lateRecords = records.filter(r => r.status === 'late' || (r.status === 'excused' && (r.delayMinutes || 0) > 0));
      const totalLateDays = lateRecords.length;
      const totalLateMinutes = lateRecords.reduce((acc, r) => acc + (r.delayMinutes || 0), 0);
      const isCriticalLate = totalLateMinutes >= 420; // 7 hours (formal warning threshold)

      // Missed Checkouts
      const missedCheckoutRecords = presentRecords.filter(
        r => r.status === 'no_checkout' || r.hasNoCheckout || (!r.departureTime || r.departureTime.trim() === '')
      );
      const missedCheckoutCount = missedCheckoutRecords.length;

      // Assigned Timetable Slots
      const assignedSlots = timetableSlots.filter(s => s.employeeId === emp.id).length;

      // Role check
      const isTeacher = emp.role === 'teacher' || emp.role === 'teacher_m' || emp.role === 'teacher_f' || emp.role === 'supervisor';
      const isAdmin = emp.role === 'admin' || emp.role === 'admin_m' || emp.role === 'admin_f' || emp.role === 'technician';
      const isManagement = emp.role === 'principal' || emp.role === 'admin';

      const isFullyCompliant = absentDays === 0 && totalLateMinutes === 0 && missedCheckoutCount === 0;

      return {
        employee: emp,
        records,
        attendedDays,
        absentDays,
        excusedAbsentCount: excusedAbsentRecords.length,
        unexcusedAbsentCount: unexcusedAbsentRecords.length,
        absentDates: absentRecords.map(r => r.date).sort(),
        excusedDates: excusedAbsentRecords.map(r => r.date).sort(),
        unexcusedDates: unexcusedAbsentRecords.map(r => r.date).sort(),
        sickLeaveCount: sickLeaveRecords.length,
        emergencyLeaveCount: emergencyLeaveRecords.length,
        officialDutyCount: officialDutyRecords.length,
        otherAbsenceCount: otherAbsenceRecords.length,
        totalLateDays,
        totalLateMinutes,
        isCriticalLate,
        missedCheckoutCount,
        assignedSlots,
        isTeacher,
        isAdmin,
        isManagement,
        isFullyCompliant,
      };
    });
  }, [employees, filteredRecords, timetableSlots]);

  // Filtered Monthly Report Employees based on advanced filters
  const filteredMonthlyReportEmployees = React.useMemo(() => {
    return monthlyComprehensiveStats.filter(stat => {
      // 1. Department / Role Filter:
      if (monthlyReportDeptFilter === 'all') {
        // pass
      } else if (monthlyReportDeptFilter === 'teachers') {
        if (!stat.isTeacher) return false;
      } else if (monthlyReportDeptFilter === 'admins') {
        if (!stat.isAdmin && stat.employee.role !== 'principal') return false;
      } else if (monthlyReportDeptFilter === 'management') {
        if (stat.employee.role !== 'principal' && !stat.isAdmin) return false;
      } else if (monthlyReportDeptFilter.startsWith('subject:')) {
        const targetSub = monthlyReportDeptFilter.replace('subject:', '');
        if (stat.employee.subject !== targetSub) return false;
      }

      // 2. Absence & Discipline Filter:
      if (monthlyReportAbsenceFilter === 'all') {
        // pass
      } else if (monthlyReportAbsenceFilter === 'has_absence') {
        if (stat.absentDays === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'excused_absence') {
        if (stat.excusedAbsentCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'unexcused_absence') {
        if (stat.unexcusedAbsentCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'sick_leave') {
        if (stat.sickLeaveCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'emergency_leave') {
        if (stat.emergencyLeaveCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'official_duty') {
        if (stat.officialDutyCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'has_delay') {
        if (stat.totalLateMinutes === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'critical_delay') {
        if (!stat.isCriticalLate) return false;
      } else if (monthlyReportAbsenceFilter === 'has_no_checkout') {
        if (stat.missedCheckoutCount === 0) return false;
      } else if (monthlyReportAbsenceFilter === 'perfect_attendance') {
        if (!stat.isFullyCompliant) return false;
      }

      // 3. Search query:
      if (monthlyReportSearchQuery.trim()) {
        const q = monthlyReportSearchQuery.trim().toLowerCase();
        const matchName = stat.employee.name.toLowerCase().includes(q);
        const matchId = stat.employee.nationalId?.toLowerCase().includes(q);
        const matchSub = stat.employee.subject?.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchSub) return false;
      }

      return true;
    }).sort((a, b) => {
      if (monthlyReportSortBy === 'absentDays') {
        return monthlyReportSortOrder === 'desc' 
          ? b.absentDays - a.absentDays 
          : a.absentDays - b.absentDays;
      }
      if (monthlyReportSortBy === 'lateMinutes') {
        return monthlyReportSortOrder === 'desc' 
          ? b.totalLateMinutes - a.totalLateMinutes 
          : a.totalLateMinutes - b.totalLateMinutes;
      }
      if (monthlyReportSortBy === 'noCheckout') {
        return monthlyReportSortOrder === 'desc' 
          ? b.missedCheckoutCount - a.missedCheckoutCount 
          : a.missedCheckoutCount - b.missedCheckoutCount;
      }
      return monthlyReportSortOrder === 'desc' 
        ? b.employee.name.localeCompare(a.employee.name, 'ar') 
        : a.employee.name.localeCompare(b.employee.name, 'ar');
    });
  }, [monthlyComprehensiveStats, monthlyReportDeptFilter, monthlyReportAbsenceFilter, monthlyReportSearchQuery, monthlyReportSortBy, monthlyReportSortOrder]);

  // Aggregate monthly stats for KPIs
  const totalMonthEmployees = employees.length;
  const totalMonthAttendedDays = monthlyComprehensiveStats.reduce((acc, s) => acc + s.attendedDays, 0);
  const totalMonthAbsences = monthlyComprehensiveStats.reduce((acc, s) => acc + s.absentDays, 0);
  const totalExcusedAbsences = monthlyComprehensiveStats.reduce((acc, s) => acc + s.excusedAbsentCount, 0);
  const totalUnexcusedAbsences = monthlyComprehensiveStats.reduce((acc, s) => acc + s.unexcusedAbsentCount, 0);
  const totalMonthLateMinutes = monthlyComprehensiveStats.reduce((acc, s) => acc + s.totalLateMinutes, 0);
  const totalMonthLateDays = monthlyComprehensiveStats.reduce((acc, s) => acc + s.totalLateDays, 0);
  const totalMonthNoCheckoutDays = monthlyComprehensiveStats.reduce((acc, s) => acc + s.missedCheckoutCount, 0);
  const totalExceededSevenHours = monthlyComprehensiveStats.filter(s => s.isCriticalLate).length;
  const totalFullyCompliant = monthlyComprehensiveStats.filter(s => s.isFullyCompliant).length;
  const totalWithAbsence = monthlyComprehensiveStats.filter(s => s.absentDays > 0).length;
  const totalWithNoCheckout = monthlyComprehensiveStats.filter(s => s.missedCheckoutCount > 0).length;

  // Dedicated Filtered Monthly Morning Delay Employees
  const filteredDelayEmployees = React.useMemo(() => {
    return monthlyComprehensiveStats.filter(stat => {
      // 1. Dept filter
      if (delayDeptFilter === 'teachers' && !stat.isTeacher) return false;
      if (delayDeptFilter === 'admins' && !stat.isAdmin) return false;
      if (delayDeptFilter === 'management' && !stat.isManagement) return false;
      if (delayDeptFilter.startsWith('subject:')) {
        const targetSub = delayDeptFilter.replace('subject:', '');
        if (stat.employee.subject !== targetSub) return false;
      }

      // 2. Severity filter
      if (delaySeverityFilter === 'critical' && !stat.isCriticalLate) return false;
      if (delaySeverityFilter === 'has_delay' && stat.totalLateMinutes === 0) return false;
      if (delaySeverityFilter === 'compliant' && stat.totalLateMinutes > 0) return false;

      // 3. Search query
      if (delaySearchQuery.trim()) {
        const q = delaySearchQuery.trim().toLowerCase();
        const matchName = stat.employee.name.toLowerCase().includes(q);
        const matchId = stat.employee.nationalId?.toLowerCase().includes(q);
        const matchSubject = stat.employee.subject?.toLowerCase().includes(q);
        if (!matchName && !matchId && !matchSubject) return false;
      }

      return true;
    }).sort((a, b) => b.totalLateMinutes - a.totalLateMinutes);
  }, [monthlyComprehensiveStats, delayDeptFilter, delaySeverityFilter, delaySearchQuery]);

  const totalDelayEmployeesWithDelay = monthlyComprehensiveStats.filter(s => s.totalLateMinutes > 0).length;
  const totalDelayMinutesSum = monthlyComprehensiveStats.reduce((acc, s) => acc + s.totalLateMinutes, 0);
  const totalCriticalDelayCount = monthlyComprehensiveStats.filter(s => s.isCriticalLate).length;
  const totalZeroDelayCount = monthlyComprehensiveStats.filter(s => s.totalLateMinutes === 0).length;

  const handleExportComprehensiveMonthlyReport = () => {
    const rows = filteredMonthlyReportEmployees.map((stat, idx) => ({
      'م': idx + 1,
      'اسم الموظف': stat.employee.name,
      'السجل المدني': stat.employee.nationalId || '-',
      'المسمى الوظيفي': ROLE_LABELS[stat.employee.role] || stat.employee.role,
      'القسم / التخصص': stat.employee.subject || '-',
      'أيام الحضور': stat.attendedDays,
      'إجمالي أيام الغياب': stat.absentDays,
      'غياب بعذر مقبول': stat.excusedAbsentCount,
      'غياب بدون عذر': stat.unexcusedAbsentCount,
      'إجازات مرضية': stat.sickLeaveCount,
      'إجازات اضطرارية': stat.emergencyLeaveCount,
      'مهمة رسمية / إذن': stat.officialDutyCount,
      'مجموع عدد أيام التأخير الصباحي': stat.totalLateDays,
      'مجموع دقائق التأخير الصباحي': stat.totalLateMinutes,
      'ساعات ودقائق التأخير': formatMinutes(stat.totalLateMinutes),
      'تجاوز 7 ساعات': stat.isCriticalLate ? 'نعم (متجاوز)' : 'لا',
      'مجموع عدد أيام عدم تسجيل الانصراف': stat.missedCheckoutCount,
      'الحالة الإدارية': stat.isFullyCompliant 
        ? 'منضبط 100%' 
        : stat.unexcusedAbsentCount > 0 
        ? 'غياب بدون عذر (مساءلة)' 
        : stat.isCriticalLate 
        ? 'تجاوز 7 ساعات (إنذار)' 
        : stat.absentDays > 0 
        ? 'غياب بعذر مقبول' 
        : 'تأخيرات اعتيادية',
      'شهر التقرير': selectedMonth,
    }));
    exportToCSV(`التقرير_الشهري_الشامل_للانضباط_والغياب_${selectedMonth}.csv`, rows);
  };

  const handleExportDelayReport = () => {
    const rows = filteredDelayEmployees.map((stat, idx) => ({
      'م': idx + 1,
      'اسم الموظف': stat.employee.name,
      'السجل المدني': stat.employee.nationalId || '-',
      'المسمى الوظيفي': ROLE_LABELS[stat.employee.role] || stat.employee.role,
      'القسم / التخصص': stat.employee.subject || '-',
      'أيام الحضور بالشهر': stat.attendedDays,
      'أيام التأخير الصباحي': stat.totalLateDays,
      'مجموع دقائق التأخير': stat.totalLateMinutes,
      'ساعات ودقائق التأخير': formatMinutes(stat.totalLateMinutes),
      'تجاوز 7 ساعات (420 دقيقة)': stat.isCriticalLate ? 'نعم (متجاوز - إنذار رسمي)' : 'لا',
      'الحالة النظامية': stat.isCriticalLate ? 'تجاوز 7 ساعات (مساءلة)' : stat.totalLateMinutes > 0 ? 'تأخير اعتيادي' : 'منضبط تماماً',
      'شهر التقرير': selectedMonth,
    }));
    exportToCSV(`تقرير_التأخير_الصباحي_الشهري_${selectedMonth}.csv`, rows);
  };

  const handleCopyDelayNotice = (stat: typeof monthlyComprehensiveStats[0]) => {
    const text = `المكرم/ة: ${stat.employee.name} المحترم/ة
إدارة مدرسة: ${settings.schoolName || 'المدرسة'}
السلام عليكم ورحمة الله وبركاته،
نفيدكم بأنه تم رصد تأخركم الصباحي لشهر (${selectedMonth}) بمجموع (${stat.totalLateMinutes}) دقيقة (${formatMinutes(stat.totalLateMinutes)}) موزعة على (${stat.totalLateDays}) أيام.
${stat.isCriticalLate ? 'تنبيه إداري: لقد بلغ مجموع التأخر الصباحي 7 ساعات فأكثر (420 دقيقة) مما يترتب عليه تطبيق الإجراءات والمساءلة النظامية وفق لائحة تقويم الأداء وقواعد الدوام الرسمي.' : 'نأمل الحرص على الالتزام بمواعيد الحضور الصباحي المبكر دعماً لانضباط اليوم الدراسي.'}
شاكرين ومقدرين حسن تعاونكم.`;
    navigator.clipboard.writeText(text);
    setCopiedNoticeEmployeeId(stat.employee.id);
    setTimeout(() => setCopiedNoticeEmployeeId(null), 3000);
  };

  const handleExportNoCheckoutReport = () => {
    const rows = filteredDailyEmployees.map((item, idx) => ({
      'م': idx + 1,
      'اسم الموظف': item.employee.name,
      'السجل المدني': item.employee.nationalId || '-',
      'المسمى الوظيفي': ROLE_LABELS[item.employee.role] || item.employee.role,
      'المادة / التخصص': item.employee.subject || '-',
      'وقت الحضور الصباحي': item.arrivalTime,
      'وقت الانصراف': item.departureTime,
      'حالة الانصراف': item.statusLabel,
      'الملاحظات': item.note || '-',
      'تاريخ التقرير': selectedDailyDate,
    }));
    exportToCSV(`تقرير_حصر_عدم_تسجيل_الانصراف_${selectedDailyDate}.csv`, rows);
  };

  const handleExportMonthlyNoCheckoutReport = () => {
    const rows = filteredMonthlyEmployees.map((item, idx) => ({
      'م': idx + 1,
      'اسم الموظف': item.employee.name,
      'السجل المدني': item.employee.nationalId || '-',
      'المسمى الوظيفي': ROLE_LABELS[item.employee.role] || item.employee.role,
      'المادة / التخصص': item.employee.subject || '-',
      'أيام الحضور بالشهر': item.attendedDays,
      'مرات عدم تسجيل الانصراف': item.missedCheckoutCount,
      'تواريخ عدم تسجيل الانصراف': item.missedCheckoutDates.join(' ; '),
      'نسبة الالتزام بالانصراف': `${item.complianceRate}%`,
      'الحالة النظامية': item.statusLabel,
      'شهر التقرير': selectedMonth,
    }));
    exportToCSV(`تقرير_حصر_عدم_تسجيل_الانصراف_الشهري_${selectedMonth}.csv`, rows);
  };

  const handleCopyNotice = (emp: Employee) => {
    const text = `المكرم/ة: ${emp.name} المحترم/ة
إدارة مدرسة: ${settings.schoolName || 'المدرسة'}
السلام عليكم ورحمة الله وبركاته،
نفيدكم بأنه لم يتم رصد تسجيل بصمة/توقيع انصرافكم ليوم (${selectedDailyDate}).
نأمل التكرم بمراجعة إدارة المدرسة وإفادة الشؤون الإدارية لتوثيق الانصراف نظامياً حرصاً على اكتمال سجلاتكم الوظيفية.
شاكرين ومقدرين حسن تعاونكم.`;
    navigator.clipboard.writeText(text);
    setCopiedNoticeEmployeeId(emp.id);
    setTimeout(() => setCopiedNoticeEmployeeId(null), 3000);
  };

  const handleCopyMonthlyNotice = (item: typeof monthlyNoCheckoutStats[0]) => {
    const datesStr = item.missedCheckoutDates.length > 0 ? item.missedCheckoutDates.join('، ') : 'لا يوجد';
    const text = `المكرم/ة: ${item.employee.name} المحترم/ة
إدارة مدرسة: ${settings.schoolName || 'المدرسة'}
السلام عليكم ورحمة الله وبركاته،
نفيدكم بصدور بيان حصر عدم تسجيل الانصراف لشهر (${selectedMonth}).
حيث تم رصد عدم توثيق الانصراف لعدد (${item.missedCheckoutCount}) مرات خلال الشهر في التواريخ التالية:
[ ${datesStr} ]
نأمل التكرم بمراجعة إدارة المدرسة وإفادة الشؤون الإدارية لتسوية السجلات واستكمال التوثيق نظامياً حرصاً على اكتمال سجلاتكم الوظيفية.
شاكرين ومقدرين حسن تعاونكم.`;
    navigator.clipboard.writeText(text);
    setCopiedNoticeEmployeeId(item.employee.id);
    setTimeout(() => setCopiedNoticeEmployeeId(null), 3000);
  };

  const handlePrintMonthlyDelays = () => {
    setPrintType('monthly_delays');
    setIsPrintModalOpen(true);
  };

  const handlePrint = () => {
    setPrintType('monthly_delays');
    setIsPrintModalOpen(true);
  };

  const handlePrintDailyNoCheckout = () => {
    setPrintType('daily_no_checkout');
    setIsPrintModalOpen(true);
  };

  const handlePrintMonthlyNoCheckout = () => {
    setPrintType('monthly_no_checkout');
    setIsPrintModalOpen(true);
  };

  const handlePrintMonthlyComprehensive = () => {
    setPrintType('monthly_comprehensive');
    setIsPrintModalOpen(true);
  };

  const handleDateShift = (deltaDays: number) => {
    const d = new Date(selectedDailyDate);
    d.setDate(d.getDate() + deltaDays);
    setSelectedDailyDate(d.toISOString().substring(0, 10));
  };

  const handleMonthShift = (deltaMonths: number) => {
    const [yStr, mStr] = selectedMonth.split('-');
    const curYear = parseInt(yStr, 10);
    const curMonth = parseInt(mStr, 10) - 1;
    const d = new Date(curYear, curMonth + deltaMonths, 1);
    const newY = d.getFullYear();
    const newM = String(d.getMonth() + 1).padStart(2, '0');
    setSelectedMonth(`${newY}-${newM}`);
  };

  const handleQuickConfirmCheckout = (emp: Employee, depTime: string) => {
    const existing = dailyAttendanceForDate.find(r => r.employeeId === emp.id);
    if (existing && onUpdateRecord) {
      onUpdateRecord({
        ...existing,
        departureTime: depTime,
        status: existing.status === 'no_checkout' ? 'on_time' : existing.status,
        hasNoCheckout: false,
      });
    } else if (onAddRecord) {
      onAddRecord({
        date: selectedDailyDate,
        employeeId: emp.id,
        employeeName: emp.name,
        arrivalTime: settings.morningStartTime || '07:15',
        departureTime: depTime,
        scheduledTime: settings.morningStartTime || '07:15',
        status: 'on_time',
        delayMinutes: 0,
        reasonCategory: 'traffic',
        isApproved: true,
        hasNoCheckout: false,
      });
    }
    setQuickCheckoutModalEmployee(null);
  };

  const handleSeedDailySampleRecords = () => {
    if (!onAddRecord) return;
    const sampleEmployees = employees.slice(0, 12);
    sampleEmployees.forEach((emp, i) => {
      const existing = attendanceRecords.find(r => r.date === selectedDailyDate && r.employeeId === emp.id);
      if (existing) return;
      if (i < 5) {
        // Checked out
        onAddRecord({
          date: selectedDailyDate,
          employeeId: emp.id,
          employeeName: emp.name,
          arrivalTime: '07:10',
          departureTime: '13:30',
          scheduledTime: settings.morningStartTime || '07:15',
          status: 'on_time',
          delayMinutes: 0,
          reasonCategory: 'traffic',
          isApproved: true,
          hasNoCheckout: false,
        });
      } else if (i < 9) {
        // Present, but unrecorded checkout
        onAddRecord({
          date: selectedDailyDate,
          employeeId: emp.id,
          employeeName: emp.name,
          arrivalTime: '07:15',
          departureTime: '',
          scheduledTime: settings.morningStartTime || '07:15',
          status: 'no_checkout',
          delayMinutes: 0,
          reasonCategory: 'other',
          reasonDetails: 'حاضر صباحاً - لم يوثق بصمة أو توقيع الانصراف بنهاية الدوام',
          isApproved: false,
          hasNoCheckout: true,
        });
      } else {
        // Absent
        onAddRecord({
          date: selectedDailyDate,
          employeeId: emp.id,
          employeeName: emp.name,
          arrivalTime: '-',
          departureTime: '',
          scheduledTime: settings.morningStartTime || '07:15',
          status: 'absent',
          delayMinutes: 0,
          reasonCategory: 'health',
          reasonDetails: 'إجازة مرضية موثقة ومعتمدة',
          isApproved: true,
          hasNoCheckout: false,
        });
      }
    });
  };

  // Render individual widget component based on ID
  const renderWidgetContent = (widgetId: string) => {
    switch (widgetId) {
      case 'stats_overview':
        return (
          <div key="stats_overview" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي الكادر</p>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{employees.length} موظف</h3>
              </div>
            </div>

            <div className="bg-amber-50/70 dark:bg-amber-950/30 p-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/60 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">مجموع أيام التأخير</p>
                <h3 className="text-base font-black text-amber-900 dark:text-amber-200 font-mono mt-0.5">
                  {totalMonthLateDays} <span className="text-xs font-normal">يوم</span>
                </h3>
                <p className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">({totalMonthLateMinutes} دقيقة)</p>
              </div>
            </div>

            <div className="bg-purple-50/70 dark:bg-purple-950/30 p-3.5 rounded-2xl border border-purple-200 dark:border-purple-800/60 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-purple-800 dark:text-purple-300">مجموع أيام عدم الانصراف</p>
                <h3 className="text-base font-black text-purple-900 dark:text-purple-200 font-mono mt-0.5">
                  {totalMonthNoCheckoutDays} <span className="text-xs font-normal">يوم</span>
                </h3>
                <p className="text-[10px] text-purple-700 dark:text-purple-400 font-medium">حالات رصد الانصراف</p>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">الحصص المسندة</p>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{timetableSlots.length} حصة</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">المنضبطون تماماً (100%)</p>
                <h3 className="text-base font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">{compliantEmployees.length} معلم</h3>
              </div>
            </div>
          </div>
        );

      case 'daily_no_checkout': {
        const missingCheckoutToday = evaluatedDailyEmployees.filter(e => e.checkoutStatus === 'no_checkout');

        return (
          <div key="daily_no_checkout" className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60 flex items-center justify-center text-purple-700 dark:text-purple-400 shrink-0">
                  <LogOut className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">متابعة عدم تسجيل الانصراف اليومي</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    تاريخ اليوم: {getDualDateString(selectedDailyDate)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                  missingCheckoutToday.length > 0
                    ? 'bg-purple-50 text-purple-700 border border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                }`}>
                  {missingCheckoutToday.length > 0 ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-purple-600" />
                      <span>{missingCheckoutToday.length} لم يسجلوا انصراف</span>
                    </>
                  ) : (
                    <>
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>جميع الحاضرين وثقوا الانصراف</span>
                    </>
                  )}
                </span>
                <button
                  id="btn-open-daily-no-checkout-tab"
                  onClick={() => setActiveTab('daily_no_checkout')}
                  className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <span>عرض التقرير المفصل</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60">
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">الحاضرون اليوم</p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5">{attendedCount} موظف</p>
              </div>
              <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-xl border border-emerald-100 dark:border-emerald-900/50">
                <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">مسجلو الانصراف</p>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">{checkedOutCount} موظف</p>
              </div>
              <div className="p-3 bg-purple-50/60 dark:bg-purple-950/40 rounded-xl border border-purple-200 dark:border-purple-800/60">
                <p className="text-[10px] font-semibold text-purple-700 dark:text-purple-300 font-bold">غير مسجلي الانصراف</p>
                <p className="text-base font-bold text-purple-700 dark:text-purple-300 mt-0.5">{missingCheckoutToday.length} موظف</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700/60">
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">نسبة التوثيق</p>
                <p className="text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">{complianceRate}%</p>
              </div>
            </div>

            {/* Mini List of Non-Checkouts */}
            {missingCheckoutToday.length > 0 ? (
              <div className="border border-slate-100 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="bg-slate-50 dark:bg-slate-800/80 px-3 py-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 flex justify-between">
                  <span>الموظفون غير المسجلين للانصراف اليوم ({missingCheckoutToday.length})</span>
                  <span>وقت الحضور الصباحي</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
                  {missingCheckoutToday.slice(0, 5).map(item => (
                    <div key={item.employee.id} className="p-3 flex items-center justify-between hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-lg bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 flex items-center justify-center text-xs font-bold">
                          {item.employee.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.employee.name}</p>
                          <p className="text-[10px] text-slate-500">{item.employee.subject || ROLE_LABELS[item.employee.role]}</p>
                        </div>
                      </div>
                      <div className="text-left flex items-center gap-2">
                        <span className="text-xs font-mono text-slate-600 dark:text-slate-400 font-semibold">{item.arrivalTime}</span>
                        <span className="px-2 py-0.5 rounded-md bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300 text-[10px] font-bold">
                          لم ينصرف
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-4 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-xl border border-emerald-100 dark:border-emerald-900/40 flex items-center gap-3">
                <CheckCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  سجل الانصراف مكتمل! جميع من حضروا اليوم قاموا بتسجيل انصرافهم بنجاح.
                </p>
              </div>
            )}
          </div>
        );
      }

      case 'teacher_load':
        return (
          <div key="teacher_load" className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>تقرير توزيع نصاب الحصص الأسبوعي للمعلمين</span>
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {employees
                .filter(e => e.role === 'teacher' || e.role === 'supervisor')
                .map(emp => {
                  const assigned = timetableSlots.filter(s => s.employeeId === emp.id).length;
                  const max = emp.maxPeriodsPerWeek || 1;
                  const percent = Math.round((assigned / max) * 100);

                  return (
                    <div key={emp.id} className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2">
                      <div className="flex justify-between items-start">
                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-slate-100">{emp.name}</h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{emp.subject}</p>
                        </div>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                          {assigned} / {max} حصة
                        </span>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">نسبة الاكتمال:</span>
                          <span className="font-bold text-slate-700 dark:text-slate-300">{percent}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${
                              percent > 100 ? 'bg-rose-500' : percent === 100 ? 'bg-emerald-500' : 'bg-blue-500'
                            }`}
                            style={{ width: `${Math.min(percent, 100)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        );

      case 'monthly_delays':
        return (
          <div key="monthly_delays" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>تقرير التأخير الصباحي التراكمي لشهر ({selectedMonth})</span>
              </h3>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3">الموظف</th>
                    <th className="p-3">المسمى والتخصص</th>
                    <th className="p-3">عدد مرات التأخير</th>
                    <th className="p-3">إجمالي الدقائق</th>
                    <th className="p-3">حالة الانضباط</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employeeDelayStats
                  .filter(stat => {
                    if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                    if (delayFilter === 'within_limit') return stat.totalLateMinutes < 420;
                    return true;
                  })
                  .map(stat => {
                    const isCritical = stat.totalLateMinutes >= 420;
                    return (
                    <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50 dark:bg-rose-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                      <td className={`p-3 font-bold ${isCritical ? 'text-rose-900 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100'}`}>{stat.employee.name}</td>
                      <td className={`p-3 ${isCritical ? 'text-rose-700 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`}>
                        {ROLE_LABELS[stat.employee.role]} • {stat.employee.subject}
                      </td>
                      <td className={`p-3 font-bold font-mono ${isCritical ? 'text-rose-800 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'}`}>
                        {stat.totalLateDays} يوم
                      </td>
                      <td className={`p-3 font-bold font-mono ${isCritical ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {formatMinutes(stat.totalLateMinutes)}
                      </td>
                      <td className="p-3">
                        {isCritical ? (
                          <span className="bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <AlertCircle className="w-3 h-3" />
                            تجاوز 7 ساعات (إنذار)
                          </span>
                        ) : stat.totalLateMinutes === 0 ? (
                          <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <Award className="w-3 h-3" />
                            منضبط تماماً
                          </span>
                        ) : (
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full text-[10px] font-bold w-fit block">
                            لديه تأخيرات
                          </span>
                        )}
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'reason_distribution':
        return (
          <div key="reason_distribution" className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <PieChart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>توزيع أسباب التأخير الصباحي</span>
            </h3>

            {totalDelaysCount > 0 ? (
              <div className="space-y-3">
                {Object.entries(reasonCounts).map(([catKey, count]) => {
                  const label = REASON_LABELS[catKey as keyof typeof REASON_LABELS] || catKey;
                  const percentage = Math.round((count / totalDelaysCount) * 100);

                  return (
                    <div key={catKey} className="space-y-1 text-xs">
                      <div className="flex justify-between font-medium">
                        <span className="text-slate-700 dark:text-slate-300">{label}</span>
                        <span className="font-bold text-slate-900 dark:text-slate-100">{count} حالات ({percentage}%)</span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">لا توجد حالات تأخير مسجلة لهذا الشهر لمقارنة الأسباب.</p>
            )}
          </div>
        );

      case 'honors_card':
        return (
          <div key="honors_card" className="bg-gradient-to-br from-emerald-900 via-slate-900 to-emerald-950 print:bg-none print:bg-white print:text-slate-900 text-white p-6 rounded-2xl border border-emerald-800/50 print:border-slate-300 shadow-lg space-y-4">
            <div className="flex items-center justify-between border-b border-emerald-800/60 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-sm text-emerald-100 print:text-slate-900">لوحة التميز والانضباط الصباحي</h3>
              </div>
              <span className="text-[11px] bg-emerald-500/20 text-emerald-300 print:bg-slate-100 print:text-slate-700 px-3 py-1 rounded-full border border-emerald-500/30 print:border-slate-300 font-semibold">
                شهر: {selectedMonth}
              </span>
            </div>

            {compliantEmployees.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                {compliantEmployees.slice(0, 6).map(stat => (
                  <div key={stat.employee.id} className="bg-white/10 backdrop-blur-xs p-3.5 rounded-xl border border-white/10 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0 font-bold text-xs">
                      🥇
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-white print:text-slate-900">{stat.employee.name}</h4>
                      <p className="text-[10px] text-emerald-300 print:text-slate-600 mt-0.5">{stat.employee.subject || ROLE_LABELS[stat.employee.role]}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">لا توجد سجلات كافية بعد لإظهار لوحة التميز.</p>
            )}
          </div>
        );

      default:
        return null;
    }
  };

  const visibleWidgets = widgets.filter(w => w.visible);

  return (
    <div className="space-y-6">

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto whitespace-nowrap print:hidden">
        <button
          id="tab-monthly-delays"
          onClick={() => setActiveTab('monthly_delays')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'monthly_delays'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>التقرير الشهري للتأخير الصباحي</span>
          {totalCriticalDelayCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs" title="تجاوز 7 ساعات">
              {totalCriticalDelayCount}
            </span>
          )}
        </button>

        <button
          id="tab-daily-no-checkout"
          onClick={() => {
            setActiveTab('daily_no_checkout');
            setNoCheckoutViewMode('daily');
          }}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'daily_no_checkout'
              ? 'bg-purple-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <LogOut className="w-4 h-4" />
          <span>عدم تسجيل الانصراف (يومي)</span>
          {totalWithoutCheckoutCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white shadow-xs">
              {totalWithoutCheckoutCount}
            </span>
          )}
        </button>

        <button
          id="tab-monthly-no-checkout"
          onClick={() => {
            setActiveTab('monthly_no_checkout');
            setNoCheckoutViewMode('monthly');
          }}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'monthly_no_checkout'
              ? 'bg-indigo-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <CalendarRange className="w-4 h-4" />
          <span>عدم تسجيل الانصراف (شهري)</span>
          {monthlyViolatorsCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white shadow-xs">
              {monthlyViolatorsCount}
            </span>
          )}
        </button>

        <button
          id="tab-monthly-report"
          onClick={() => setActiveTab('monthly_report')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'monthly_report'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>التقرير الشهري الشامل (دوام وغياب)</span>
        </button>

        <button
          id="tab-dashboard"
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'dashboard'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>لوحة الإحصائيات الشاملة</span>
        </button>
      </div>

      {activeTab === 'dashboard' && (
        <div className="space-y-6 animate-fade-in">
          {/* Top Banner & Control Bar */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:mb-6 print:border-slate-300">
        <div>
          <h2 className="text-[12px] leading-[20px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            التقارير والإحصائيات التحليلية
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            متابعة أنصبة المعلمين، إحصائيات التأخير الشهري، وأسباب عدم الانضباط الصباحي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <span className="font-bold text-slate-700 dark:text-slate-300">شهر التقرير:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={e => setSelectedMonth(e.target.value)}
              className="bg-transparent font-bold text-emerald-800 dark:text-emerald-400 focus:outline-none"
            />
          </div>

          <button
            id="customize-dashboard-btn"
            onClick={() => setIsCustomizing(true)}
            className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 text-emerald-800 dark:text-emerald-300 rounded-xl font-bold text-xs flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-800/80 transition-colors shadow-2xs"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>تخصيص اللوحة</span>
          </button>

          <button
            onClick={handleExportDelayReport}
            className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-medium text-xs flex items-center gap-2 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>تصدير التقرير</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 shadow-xs transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة التقرير</span>
          </button>
        </div>
      </div>

      {/* Dynamic Widgets Layout */}
      {visibleWidgets.length > 0 ? (
        <div className="space-y-6">
          {widgets.map(widget => {
            if (!widget.visible) return null;
            return (
              <motion.div
                key={widget.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
              >
                {renderWidgetContent(widget.id)}
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-12 text-center space-y-3">
          <EyeOff className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm">تم إخفاء جميع عناصر لوحة التحكم</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            لقد قمت بإخفاء كافة التقارير والأدوات. انقر على زر "تخصيص اللوحة" لإعادة إظهار الأدوات المطلوبة.
          </p>
          <button
            onClick={resetToDefaultWidgets}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs inline-flex items-center gap-2 shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة التعيين للافتراضي</span>
          </button>
        </div>
      )}

      {/* Customize Widgets Modal */}
      <AnimatePresence>
        {isCustomizing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                    <SlidersHorizontal className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">تخصيص عناصر لوحة التحكم والتقارير</h3>
                    <p className="text-[11px] text-slate-400">إعادة ترتيب الأدوات أو إخفاء التقارير غير المستخدمة بسهولة</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsCustomizing(false)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body: Widget Items List */}
              <div className="p-5 overflow-y-auto space-y-3 flex-1 bg-slate-50 dark:bg-slate-950/50">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pb-1">
                  <span>الأدوات المتاحة ({widgets.length})</span>
                  <button
                    onClick={resetToDefaultWidgets}
                    className="text-emerald-700 dark:text-emerald-400 hover:underline font-bold flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>إعادة ضبط الترتيب للافتراضي</span>
                  </button>
                </div>

                <div className="space-y-2.5">
                  {widgets.map((widget, index) => (
                    <div
                      key={widget.id}
                      className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                        widget.visible
                          ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 shadow-2xs'
                          : 'bg-slate-100/70 dark:bg-slate-900/40 border-slate-200/50 dark:border-slate-800/40 opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3 print:hidden">
                        <div className="flex flex-col gap-1 text-slate-400 shrink-0">
                          <button
                            disabled={index === 0}
                            onClick={() => moveWidget(index, 'up')}
                            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 dark:text-slate-300 transition-colors"
                            title="تحريك للأعلى"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            disabled={index === widgets.length - 1}
                            onClick={() => moveWidget(index, 'down')}
                            className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md disabled:opacity-30 disabled:hover:bg-transparent text-slate-600 dark:text-slate-300 transition-colors"
                            title="تحريك للأسفل"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">{widget.title}</h4>
                            <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded-full">
                              {widget.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{widget.description}</p>
                        </div>
                      </div>

                      <button
                        onClick={() => toggleWidgetVisibility(widget.id)}
                        className={`p-2 rounded-xl border shrink-0 transition-colors font-bold text-xs flex items-center gap-1.5 ${
                          widget.visible
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {widget.visible ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>ظاهر</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>مخفي</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0">
                <button
                  onClick={() => setIsCustomizing(false)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-xs"
                >
                  <Check className="w-4 h-4" />
                  <span>حفظ وإغلاق</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>


        </div>
      )}

      {/* 1. Dedicated Monthly Morning Delay Report Tab */}
      {activeTab === 'monthly_delays' && (
        <div className="space-y-6 animate-fade-in">
          {/* Header & Month Controller */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                  <Clock className="w-4 h-4" />
                </span>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  التقرير الشهري لحصر التأخير الصباحي والانضباط
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
                <span>فترة التقرير:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  شهر: {selectedMonth} ({getDualDateString(selectedMonth + '-01')})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              {/* Month Navigation */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 gap-1">
                <button
                  type="button"
                  title="الشهر السابق"
                  onClick={() => handleMonthShift(-1)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <input
                  id="input-delay-report-month"
                  type="month"
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                  className="px-2 py-1 bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                />
                <button
                  type="button"
                  title="الشهر التالي"
                  onClick={() => handleMonthShift(1)}
                  className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedMonth(new Date().toISOString().substring(0, 7))}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  الشهر الحالي
                </button>
              </div>

              {/* Action Buttons */}
              <button
                id="btn-export-delays-csv"
                onClick={handleExportDelayReport}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>تصدير Excel (CSV)</span>
              </button>

              <button
                id="btn-print-delays"
                onClick={handlePrintMonthlyDelays}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة كشف التأخير الشهري (PDF)</span>
              </button>
            </div>
          </div>

          {/* Copy feedback toast */}
          {copiedNoticeEmployeeId && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-xl text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <CheckCheck className="w-4 h-4 text-amber-600" />
              <span>تم نسخ نص إشعار التأخير الصباحي إلى الحافظة بنجاح، يمكنك الآن لصقه وإرساله للموظف.</span>
            </div>
          )}

          {/* Morning Delay KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-semibold">إجمالي الكادر المستهدف</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-mono">{employees.length}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">موظفاً مدرجاً بالنظام</p>
            </div>

            <div className="bg-amber-50 dark:bg-amber-950/40 p-4 rounded-2xl border-2 border-amber-300 dark:border-amber-800 shadow-xs">
              <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 mb-1">
                <span className="text-[11px] font-bold">مجموع عدد أيام التأخير</span>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <h3 className="text-2xl font-black text-amber-700 dark:text-amber-300 font-mono">
                {totalMonthLateDays} <span className="text-xs font-bold">يوم تأخير</span>
              </h3>
              <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5 font-bold">
                إجمالي: {formatMinutes(totalDelayMinutesSum)} ({totalDelayMinutesSum} دقيقة)
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-1">
                <span className="text-[11px] font-semibold">المتأخرون صباحاً</span>
                <AlertTriangle className="w-4 h-4 text-amber-500" />
              </div>
              <h3 className="text-xl font-bold text-amber-600 dark:text-amber-400 font-mono">
                {totalDelayEmployeesWithDelay}
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">موظفاً لديهم تأخير ≥ 1 دقيقة</p>
            </div>

            <div className={`p-4 rounded-2xl border shadow-xs ${
              totalCriticalDelayCount > 0 
                ? 'bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-300 dark:border-rose-800' 
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-1">
                <span className="text-[11px] font-bold">تجاوز 7 ساعات تأخير</span>
                <ShieldAlert className="w-4 h-4 text-rose-500" />
              </div>
              <h3 className="text-2xl font-black text-rose-600 dark:text-rose-400 font-mono">
                {totalCriticalDelayCount}
              </h3>
              <p className="text-[10px] text-rose-600/90 dark:text-rose-400/90 mt-0.5 font-bold">
                {totalCriticalDelayCount > 0 ? 'يستوجب المساءلة والحسم' : 'لا يوجد متجاوزون'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1">
                <span className="text-[11px] font-semibold">المنضبطون تماماً</span>
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                {totalZeroDelayCount}
              </h3>
              <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                صفر دقائق تأخير (100% انضباط)
              </p>
            </div>
          </div>

          {/* Filtering and Search Toolbar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                تصفية الحالات:
              </span>

              <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold gap-1">
                <button
                  onClick={() => setDelaySeverityFilter('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    delaySeverityFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  الكل ({employees.length})
                </button>

                <button
                  onClick={() => setDelaySeverityFilter('critical')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                    delaySeverityFilter === 'critical'
                      ? 'bg-rose-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <span>تجاوز 7 ساعات</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                    {totalCriticalDelayCount}
                  </span>
                </button>

                <button
                  onClick={() => setDelaySeverityFilter('has_delay')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                    delaySeverityFilter === 'has_delay'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <span>المتأخرون صباحاً</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                    {totalDelayEmployeesWithDelay}
                  </span>
                </button>

                <button
                  onClick={() => setDelaySeverityFilter('compliant')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                    delaySeverityFilter === 'compliant'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <span>منضبطون 100%</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                    {totalZeroDelayCount}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
              {/* Dept filter */}
              <select
                value={delayDeptFilter}
                onChange={e => setDelayDeptFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              >
                <option value="all">كافة الأقسام والفئات</option>
                <optgroup label="الفئات العامة">
                  <option value="teachers">الكادر التعليمي (المعلمون)</option>
                  <option value="admins">الكادر الإداري</option>
                  <option value="management">الإدارة المدرسية</option>
                </optgroup>
                {availableDepartments.length > 0 && (
                  <optgroup label="الأقسام والتخصصات">
                    {availableDepartments.map(dept => (
                      <option key={`del-dept-${dept}`} value={`subject:${dept}`}>
                        قسم {dept}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              {/* Search */}
              <div className="relative flex-1 md:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="بحث بالاسم، السجل، أو المادة..."
                  value={delaySearchQuery}
                  onChange={e => setDelaySearchQuery(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/30">
              <h3 className="font-bold text-xs text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <span>سجل حصر التأخير الصباحي لشهر ({selectedMonth})</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                  {filteredDelayEmployees.length} موظفاً
                </span>
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                يتم احتساب التأخير التراكمي للصباح فقط
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3 text-center w-12">م</th>
                    <th className="p-3">اسم الموظف</th>
                    <th className="p-3">السجل المدني</th>
                    <th className="p-3">المسمى / القسم</th>
                    <th className="p-3 text-center">أيام الحضور</th>
                    <th className="p-3 text-center">مجموع أيام التأخير الصباحي</th>
                    <th className="p-3 text-center">مجموع الدقائق</th>
                    <th className="p-3 text-center">الساعات والدقائق</th>
                    <th className="p-3 text-center">تجاوز 7 ساعات (420 د)</th>
                    <th className="p-3 text-center">الحالة النظامية</th>
                    <th className="p-3 text-center w-28">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDelayEmployees.length > 0 ? (
                    filteredDelayEmployees.map((stat, idx) => (
                      <tr
                        key={stat.employee.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                          stat.isCriticalLate ? 'bg-rose-50/40 dark:bg-rose-950/20' : ''
                        }`}
                      >
                        <td className="p-3 text-center font-mono font-bold text-slate-400">{idx + 1}</td>
                        <td className="p-3 font-bold text-slate-900 dark:text-slate-100">{stat.employee.name}</td>
                        <td className="p-3 font-mono text-slate-600 dark:text-slate-300">{stat.employee.nationalId || '-'}</td>
                        <td className="p-3">
                          <span className="text-slate-700 dark:text-slate-300">{ROLE_LABELS[stat.employee.role]}</span>
                          {stat.employee.subject && (
                            <span className="text-slate-400 mr-1.5">• {stat.employee.subject}</span>
                          )}
                        </td>
                        <td className="p-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">{stat.attendedDays}</td>
                        <td className="p-3 text-center font-mono font-bold text-amber-700 dark:text-amber-400">
                          {stat.totalLateDays} يوم
                        </td>
                        <td className="p-3 text-center font-mono font-black text-slate-900 dark:text-slate-100">{stat.totalLateMinutes} د</td>
                        <td className="p-3 text-center font-mono font-bold text-amber-800 dark:text-amber-300">{formatMinutes(stat.totalLateMinutes)}</td>
                        <td className="p-3 text-center">
                          {stat.isCriticalLate ? (
                            <span className="px-2 py-0.5 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold text-[11px] border border-rose-200 dark:border-rose-800">
                              نعم (متجاوز 7 س)
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-medium text-[11px]">
                              ضمن الحد
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {stat.isCriticalLate ? (
                            <span className="px-2.5 py-1 rounded-lg bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-200 font-bold text-[10px] flex items-center gap-1 justify-center">
                              <ShieldAlert className="w-3 h-3" />
                              مساءلة وحسم
                            </span>
                          ) : stat.totalLateMinutes > 0 ? (
                            <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 font-bold text-[10px] flex items-center gap-1 justify-center">
                              <AlertTriangle className="w-3 h-3" />
                              تأخير اعتيادي
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold text-[10px] flex items-center gap-1 justify-center">
                              <ShieldCheck className="w-3 h-3" />
                              منضبط 100%
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-center">
                          {stat.totalLateMinutes > 0 ? (
                            <button
                              onClick={() => handleCopyDelayNotice(stat)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 mx-auto transition-all cursor-pointer ${
                                copiedNoticeEmployeeId === stat.employee.id
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                              }`}
                              title="نسخ إشعار التأخير الصباحي للموظف"
                            >
                              {copiedNoticeEmployeeId === stat.employee.id ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>تم النسخ</span>
                                </>
                              ) : (
                                <>
                                  <Share2 className="w-3 h-3" />
                                  <span>نسخ إشعار</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-slate-400 text-[11px]">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-500">
                        لا توجد سجلات مطابقة لخيارات التصفية المحددة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Regulatory Guidelines Card */}
          <div className="bg-amber-50/60 dark:bg-amber-950/20 p-5 rounded-2xl border border-amber-200 dark:border-amber-800/60 shadow-xs space-y-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold text-xs">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>الضوابط النظامية لاحتساب التأخير الصباحي والانضباط الوظيفي</span>
            </div>
            <p className="text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
              وفقاً لقواعد الدوام الرسمي ولائحة تقويم الأداء الصادرة عن وزارة التعليم والموارد البشرية، تُحسب دقائق التأخير الصباحي بعد بداية الاصطفاف الصباحي والحصة الأولى. وتُجمع دقائق التأخير الصباحي تراكمياً للموظف خلال العام الدراسي، وعند بلوغ مجموعها سبع ساعات (420 دقيقة) يتم اتخاذ الإجراءات النظامية وتطبيق الحسم الإداري المناسب مع توثيق ذلك في ملف الموظف.
            </p>
          </div>
        </div>
      )}

      {(activeTab === 'daily_no_checkout' || activeTab === 'monthly_no_checkout') && (
        <div className="space-y-6 animate-fade-in">
          {/* Header & Mode Switcher & Date/Month Controller */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-400 flex items-center justify-center">
                  <LogOut className="w-4 h-4" />
                </span>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                  {((activeTab === 'monthly_no_checkout') || (activeTab === 'daily_no_checkout' && noCheckoutViewMode === 'monthly')) ? 'تقرير حصر عدم تسجيل الانصراف الشهري التراكمي' : 'تقرير حصر عدم تسجيل الانصراف اليومي'}
                </h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-2">
                <span>فترة التقرير:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {((activeTab === 'monthly_no_checkout') || (activeTab === 'daily_no_checkout' && noCheckoutViewMode === 'monthly'))
                    ? `شهر: ${selectedMonth} (${getDualDateString(selectedMonth + '-01')})`
                    : getDualDateStringWithDay(selectedDailyDate)}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              {/* View Mode Toggle: Monthly vs Daily */}
              <div className="flex items-center bg-purple-50 dark:bg-purple-950/60 p-1 rounded-xl border border-purple-200 dark:border-purple-800 text-xs font-bold">
                <button
                  type="button"
                  id="btn-mode-monthly"
                  onClick={() => {
                    setNoCheckoutViewMode('monthly');
                    setActiveTab('monthly_no_checkout');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    ((activeTab === 'monthly_no_checkout') || (activeTab === 'daily_no_checkout' && noCheckoutViewMode === 'monthly'))
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-purple-800 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                  }`}
                >
                  <CalendarRange className="w-3.5 h-3.5" />
                  <span>التقرير الشهري التراكمي</span>
                </button>
                <button
                  type="button"
                  id="btn-mode-daily"
                  onClick={() => {
                    setNoCheckoutViewMode('daily');
                    setActiveTab('daily_no_checkout');
                  }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                    ((activeTab === 'daily_no_checkout' && noCheckoutViewMode === 'daily') || (activeTab === 'daily_no_checkout' && noCheckoutViewMode !== 'monthly'))
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-purple-800 dark:text-purple-300 hover:bg-purple-100 dark:hover:bg-purple-900/40'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>سجل يوم محدد</span>
                </button>
              </div>

              {/* Month or Date Navigation */}
              {noCheckoutViewMode === 'monthly' ? (
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    title="الشهر السابق"
                    onClick={() => handleMonthShift(-1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <input
                    id="input-monthly-no-checkout-month"
                    type="month"
                    value={selectedMonth}
                    onChange={e => setSelectedMonth(e.target.value)}
                    className="px-2 py-1 bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    title="الشهر التالي"
                    onClick={() => handleMonthShift(1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedMonth(new Date().toISOString().substring(0, 7))}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    الشهر الحالي
                  </button>
                </div>
              ) : (
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 gap-1">
                  <button
                    type="button"
                    title="اليوم السابق"
                    onClick={() => handleDateShift(-1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <input
                    id="input-daily-no-checkout-date"
                    type="date"
                    value={selectedDailyDate}
                    onChange={e => setSelectedDailyDate(e.target.value)}
                    className="px-2.5 py-1 bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    title="اليوم التالي"
                    onClick={() => handleDateShift(1)}
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDailyDate(todayStr)}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors"
                  >
                    اليوم
                  </button>
                </div>
              )}

              {/* Action Buttons */}
              <button
                id="btn-export-no-checkout-csv"
                onClick={noCheckoutViewMode === 'monthly' ? handleExportMonthlyNoCheckoutReport : handleExportNoCheckoutReport}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>تصدير Excel</span>
              </button>

              <button
                id="btn-print-no-checkout"
                onClick={noCheckoutViewMode === 'monthly' ? handlePrintMonthlyNoCheckout : handlePrintDailyNoCheckout}
                className="px-4 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة التقرير الرسمي</span>
              </button>
            </div>
          </div>

          {/* Copy feedback toast */}
          {copiedNoticeEmployeeId && (
            <div className="p-3 bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800 rounded-xl text-xs font-bold text-purple-800 dark:text-purple-300 flex items-center gap-2">
              <CheckCheck className="w-4 h-4 text-purple-600" />
              <span>تم نسخ نص إشعار عدم تسجيل الانصراف إلى الحافظة بنجاح، يمكنك الآن لصقه وإرساله للموظف.</span>
            </div>
          )}

          {/* MONTHLY VIEW */}
          {noCheckoutViewMode === 'monthly' && (
            <div className="space-y-6">
              {/* Monthly KPI Summary Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="text-[11px] font-semibold">إجمالي الكادر المدرسي</span>
                    <Users className="w-4 h-4 text-slate-400" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-mono">{employees.length}</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">موظفاً مسجلاً</p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                    <span className="text-[11px] font-semibold">أيام الرصد بالشهر</span>
                    <CalendarRange className="w-4 h-4 text-purple-500" />
                  </div>
                  <h3 className="text-xl font-bold text-purple-600 dark:text-purple-400 font-mono">{monthlyActiveSchoolDates.length}</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">يوماً دراسياً موثقاً</p>
                </div>

                <div className="bg-purple-50 dark:bg-purple-950/40 p-4 rounded-2xl border-2 border-purple-300 dark:border-purple-800 shadow-xs">
                  <div className="flex items-center justify-between text-purple-700 dark:text-purple-300 mb-1">
                    <span className="text-[11px] font-bold">إجمالي حالات عدم الانصراف</span>
                    <AlertTriangle className="w-4 h-4 text-purple-600" />
                  </div>
                  <h3 className="text-2xl font-black text-purple-700 dark:text-purple-300 font-mono">{monthlyTotalIncidents}</h3>
                  <p className="text-[10px] text-purple-600 dark:text-purple-400 mt-0.5 font-bold">
                    حالة موثقة خلال الشهر
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center justify-between text-rose-600 dark:text-rose-400 mb-1">
                    <span className="text-[11px] font-semibold">الموظفون غير الملتزمين</span>
                    <UserX className="w-4 h-4 text-rose-500" />
                  </div>
                  <h3 className="text-xl font-bold text-rose-600 dark:text-rose-400 font-mono">{monthlyViolatorsCount}</h3>
                  <p className="text-[10px] text-rose-600/80 dark:text-rose-400/80 mt-0.5">موظف لديهم حالة واحدة فأكثر</p>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
                  <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1">
                    <span className="text-[11px] font-semibold">نسبة الانضباط بالانصراف</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  </div>
                  <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">{monthlyOverallCompliance}%</h3>
                  <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                    {monthlyCompliantCount} موظفاً ملتزم 100%
                  </p>
                </div>
              </div>

              {/* Filtering and Search Toolbar */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" />
                    تصفية الحالات:
                  </span>

                  <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold gap-1">
                    <button
                      id="btn-monthly-filter-all"
                      onClick={() => setMonthlyNoCheckoutFilter('all')}
                      className={`px-3 py-1.5 rounded-lg transition-all ${
                        monthlyNoCheckoutFilter === 'all'
                          ? 'bg-slate-900 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      الكل ({employees.length})
                    </button>

                    <button
                      id="btn-monthly-filter-violators"
                      onClick={() => setMonthlyNoCheckoutFilter('violators')}
                      className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                        monthlyNoCheckoutFilter === 'violators'
                          ? 'bg-purple-700 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>غير الملتزمين</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                        {monthlyViolatorsCount}
                      </span>
                    </button>

                    <button
                      id="btn-monthly-filter-repeat"
                      onClick={() => setMonthlyNoCheckoutFilter('repeat')}
                      className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                        monthlyNoCheckoutFilter === 'repeat'
                          ? 'bg-rose-700 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>تكرار مرتين فأكثر</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                        {monthlyRepeatCount}
                      </span>
                    </button>

                    <button
                      id="btn-monthly-filter-compliant"
                      onClick={() => setMonthlyNoCheckoutFilter('compliant')}
                      className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                        monthlyNoCheckoutFilter === 'compliant'
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                      }`}
                    >
                      <span>منضبطون 100%</span>
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                        {monthlyCompliantCount}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                  {/* Role & Department filter */}
                  <select
                    id="select-monthly-role-filter"
                    value={monthlyRoleFilter}
                    onChange={e => setMonthlyRoleFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                  >
                    <option value="all">كافة الأقسام والفئات</option>
                    <optgroup label="الفئات العامة">
                      <option value="TEACHER">الكادر التعليمي (المعلمون)</option>
                      <option value="ADMIN">الكادر الإداري</option>
                      <option value="PRINCIPAL">الإدارة المدرسية</option>
                    </optgroup>
                    {availableDepartments.length > 0 && (
                      <optgroup label="الأقسام والتخصصات">
                        {availableDepartments.map(dept => (
                          <option key={`m-dept-${dept}`} value={`subject:${dept}`}>
                            قسم {dept}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  {/* Search input */}
                  <div className="relative flex-1 md:w-60">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      id="input-monthly-no-checkout-search"
                      type="text"
                      placeholder="بحث بالاسم أو السجل..."
                      value={monthlySearchTerm}
                      onChange={e => setMonthlySearchTerm(e.target.value)}
                      className="w-full pl-3 pr-9 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* Monthly Table */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/30">
                  <div className="flex items-center gap-2">
                    <CalendarRange className="w-4 h-4 text-purple-600" />
                    <h3 className="font-extrabold text-sm text-slate-900 dark:text-slate-100">
                      بيان حصر عدم تسجيل الانصراف الشهري للموظفين ({filteredMonthlyEmployees.length} موظفاً)
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    لشهر: <span className="font-bold text-purple-700 dark:text-purple-300">{selectedMonth}</span>
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-700">
                        <th className="p-3 text-center w-12">م</th>
                        <th className="p-3">اسم الموظف</th>
                        <th className="p-3">السجل المدني</th>
                        <th className="p-3">المسمى الوظيفي / التخصص</th>
                        <th className="p-3 text-center">أيام الحضور</th>
                        <th className="p-3 text-center">مجموع أيام عدم تسجيل الانصراف</th>
                        <th className="p-3 text-center min-w-[180px]">تواريخ الأيام غير الموثقة</th>
                        <th className="p-3 text-center min-w-[120px]">نسبة الالتزام</th>
                        <th className="p-3 text-center">الحالة النظامية</th>
                        <th className="p-3 text-center w-36">الإجراءات والمتابعة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredMonthlyEmployees.length > 0 ? (
                        filteredMonthlyEmployees.map((item, idx) => {
                          const isViolator = item.missedCheckoutCount > 0;
                          return (
                            <tr
                              key={item.employee.id}
                              className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${
                                isViolator ? 'bg-purple-50/20 dark:bg-purple-950/10' : ''
                              }`}
                            >
                              <td className="p-3 text-center font-mono font-bold text-slate-500 dark:text-slate-400">
                                {idx + 1}
                              </td>
                              <td className="p-3">
                                <div className="font-bold text-slate-900 dark:text-slate-100">
                                  {item.employee.name}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {item.employee.phone ? item.employee.phone : 'لا يوجد رقم هاتف'}
                                </div>
                              </td>
                              <td className="p-3 font-mono text-slate-600 dark:text-slate-400">
                                {item.employee.nationalId || '-'}
                              </td>
                              <td className="p-3">
                                <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                  {ROLE_LABELS[item.employee.role]}
                                </span>
                                {item.employee.subject && (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                                    {item.employee.subject}
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                                {item.attendedDays} يوماً
                              </td>
                              <td className="p-3 text-center">
                                {item.missedCheckoutCount > 0 ? (
                                  <span className="px-2.5 py-1 rounded-lg text-xs font-black bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                    {item.missedCheckoutCount} {item.missedCheckoutCount === 1 ? 'يوم' : 'أيام'}
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300">
                                    0 (ملتزم تماماً)
                                  </span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                {item.missedCheckoutDates.length > 0 ? (
                                  <div className="flex flex-wrap items-center justify-center gap-1 max-w-xs mx-auto">
                                    {item.missedCheckoutDates.map(dateStr => (
                                      <button
                                        key={dateStr}
                                        type="button"
                                        title={`عرض تفاصيل سجل يوم ${dateStr}`}
                                        onClick={() => {
                                          setSelectedDailyDate(dateStr);
                                          setNoCheckoutViewMode('daily');
                                        }}
                                        className="px-2 py-0.5 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 rounded-md font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300 transition-colors cursor-pointer"
                                      >
                                        {dateStr.substring(5)}
                                      </button>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-slate-400 text-[11px]">-</span>
                                )}
                              </td>
                              <td className="p-3 text-center">
                                <div className="space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-mono font-bold">
                                    <span className="text-slate-600 dark:text-slate-400">{item.complianceRate}%</span>
                                  </div>
                                  <div className="w-24 mx-auto bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                                    <div
                                      className={`h-full rounded-full transition-all ${
                                        item.complianceRate >= 95
                                          ? 'bg-emerald-500'
                                          : item.complianceRate >= 80
                                          ? 'bg-amber-500'
                                          : 'bg-rose-500'
                                      }`}
                                      style={{ width: `${item.complianceRate}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 ${
                                    item.administrativeStatus === 'compliant'
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : item.administrativeStatus === 'warning'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                      : item.administrativeStatus === 'repeat_violation'
                                      ? 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300'
                                      : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                  }`}
                                >
                                  {item.administrativeStatus === 'compliant' && <CheckCircle2 className="w-3 h-3" />}
                                  {item.administrativeStatus === 'warning' && <AlertCircle className="w-3 h-3" />}
                                  {item.administrativeStatus === 'repeat_violation' && <AlertTriangle className="w-3 h-3" />}
                                  {item.administrativeStatus === 'critical' && <ShieldAlert className="w-3 h-3" />}
                                  <span>{item.statusLabel}</span>
                                </span>
                              </td>
                              <td className="p-3 text-center">
                                {isViolator ? (
                                  <div className="flex items-center justify-center gap-1.5">
                                    <button
                                      type="button"
                                      title="نسخ إشعار شهري رسمي للموظف"
                                      onClick={() => handleCopyMonthlyNotice(item)}
                                      className="p-1.5 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/50 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 rounded-lg transition-colors border border-purple-200 dark:border-purple-800 cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                    </button>
                                    {item.employee.phone && (
                                      <a
                                        href={`https://wa.me/${item.employee.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                                          `السلام عليكم ورحمة الله وبركاته، أخي/أختي ${item.employee.name} المحترم،\nنود إحاطتكم بأنه تم رصد عدم تسجيل الانصراف في نظام البصمة خلال شهر ${selectedMonth} لعدد (${item.missedCheckoutCount}) مرات بالتواريخ: (${item.missedCheckoutDates.join('، ')}).\nنرجو الالتزام بتوثيق الانصراف في نهاية ساعات الدوام الرسمي وفقاً لتعليمات ولوائح وزارة التعليم.\nشاكرين ومقدرين حسن تعاونكم وحرصكم.\nإدارة المدرسة`
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title="إرسال إشعار عبر واتساب"
                                        className="p-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 rounded-lg transition-colors border border-emerald-200 dark:border-emerald-800 cursor-pointer"
                                      >
                                        <MessageSquare className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      title="عرض سجل الأيام"
                                      onClick={() => {
                                        if (item.missedCheckoutDates.length > 0) {
                                          setSelectedDailyDate(item.missedCheckoutDates[0]);
                                        }
                                        setNoCheckoutViewMode('daily');
                                      }}
                                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-lg text-[10px] font-bold transition-colors cursor-pointer"
                                    >
                                      عرض الأيام
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[10px]">
                                    سجل ناصع ✓
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={10} className="p-8 text-center text-slate-400">
                            لا توجد بيانات مطابقة لخيارات التصفية المحددة.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Monthly Repetition and Department Analysis */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Department Compliance Card */}
                <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>تحليل الالتزام الوظيفي بالانصراف لشهر ({selectedMonth})</span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                      <span className="text-slate-600 dark:text-slate-300">إجمالي الأيام الموثقة بالشهر:</span>
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{monthlyActiveSchoolDates.length} أيام</span>
                    </div>
                    <div className="flex justify-between items-center p-2 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                      <span className="text-slate-600 dark:text-slate-300">الموظفون الملتزمون بنسبة 100%:</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{monthlyCompliantCount} موظفاً</span>
                    </div>
                    <div className="flex justify-between items-center p-2 rounded-xl bg-purple-50 dark:bg-purple-950/30 text-purple-900 dark:text-purple-200">
                      <span className="font-bold">المخالفات المتكررة (2 فأكثر):</span>
                      <span className="font-mono font-black">{monthlyRepeatCount} موظفاً</span>
                    </div>
                  </div>
                </div>

                {/* Regulatory Guidelines Card */}
                <div className="bg-purple-50/50 dark:bg-purple-950/20 p-5 rounded-2xl border border-purple-200 dark:border-purple-800/60 shadow-xs space-y-2">
                  <div className="flex items-center gap-2 text-purple-900 dark:text-purple-200 font-bold text-xs">
                    <AlertCircle className="w-4 h-4 text-purple-600" />
                    <span>التوجيهات النظامية للموارد البشرية والدوام الرسمي</span>
                  </div>
                  <p className="text-xs text-purple-900/80 dark:text-purple-200/80 leading-relaxed">
                    يُعد توثيق الانصراف في البصمة أو النظام الإلكتروني المعتمد مسؤولية نظامية تقع على عاتق الموظف. في حال تكرار عدم التسجيل لأكثر من مرة دون عذر نظامي مقبول، يلزم توجيه إشعار تنبيه كتابي، مع حفظ البيان في السجل الشهري المعتمد من قبل مدير المدرسة.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* DAILY VIEW */}
          {noCheckoutViewMode === 'daily' && (
            <div className="space-y-6">
              {/* Smart Attendance Date Helper Banner */}
              {dailyAttendanceForDate.length === 0 && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 text-amber-900 dark:text-amber-200">
                    <AlertCircle className="w-5 h-5 text-amber-600 shrink-0" />
                    <div>
                      <p className="font-bold">لا توجد بصمات أو سجلات حضور/انصراف مسجلة لتاريخ اليوم المحدد ({selectedDailyDate}).</p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">يتم عرض كافة منسوبي المدرسة ({employees.length} موظفاً) بحالة غير مرصود لمتابعتهم.</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {datesWithRecords.length > 0 && (
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">تواريخ مسجلة:</span>
                        {datesWithRecords.slice(0, 3).map(d => (
                          <button
                            key={d}
                            onClick={() => setSelectedDailyDate(d)}
                            className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-lg font-mono font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    )}
                    {onAddRecord && (
                      <button
                        onClick={handleSeedDailySampleRecords}
                        className="px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>تعبئة عينة بيانات تجريبية لليوم</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-semibold">إجمالي الكادر</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 font-mono">{totalEmployeesCount}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">كافة الموظفين المعروضين</p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-semibold">الحاضرون اليوم</span>
                <UserCheck className="w-4 h-4 text-blue-500" />
              </div>
              <h3 className="text-xl font-bold text-blue-600 dark:text-blue-400 font-mono">{attendedCount}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">سجلوا حضوراً صباحياً</p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-1">
                <span className="text-[11px] font-semibold">مسجلو الانصراف</span>
                <CheckCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <h3 className="text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">{checkedOutCount}</h3>
              <p className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">موظف وثقوا انصرافهم</p>
            </div>

            <div className="bg-purple-50 dark:bg-purple-950/40 p-4 rounded-2xl border-2 border-purple-300 dark:border-purple-800 shadow-xs">
              <div className="flex items-center justify-between text-purple-700 dark:text-purple-300 mb-1">
                <span className="text-[11px] font-bold">لم يسجلوا انصراف</span>
                <AlertTriangle className="w-4 h-4 text-purple-600" />
              </div>
              <h3 className="text-2xl font-black text-purple-700 dark:text-purple-300 font-mono">{totalWithoutCheckoutCount}</h3>
              <p className="text-[10px] text-purple-600 dark:text-purple-400 mt-0.5 font-bold">
                {attendedNoCheckoutCount} حاضر بدون انصراف {notRegisteredCount > 0 && `• ${notRegisteredCount} غير مرصود`}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-semibold">الغائبون</span>
                <UserX className="w-4 h-4 text-rose-500" />
              </div>
              <h3 className="text-xl font-bold text-rose-600 dark:text-rose-400 font-mono">{absentCount}</h3>
              <p className="text-[10px] text-slate-400 mt-0.5">غياب أو إجازات موثقة</p>
            </div>
          </div>

          {/* Filtering and Search Toolbar */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                تصفية القائمة:
              </span>

              <div className="flex flex-wrap bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold gap-1">
                <button
                  id="btn-filter-all-daily"
                  onClick={() => setNoCheckoutFilter('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutFilter === 'all'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  الكل ({evaluatedDailyEmployees.length})
                </button>

                <button
                  id="btn-filter-no-checkout-all"
                  onClick={() => setNoCheckoutFilter('no_checkout')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    noCheckoutFilter === 'no_checkout'
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <span>لم يسجلوا انصراف</span>
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20">
                    {totalWithoutCheckoutCount}
                  </span>
                </button>

                <button
                  id="btn-filter-attended-no-checkout"
                  onClick={() => setNoCheckoutFilter('attended_no_checkout')}
                  className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                    noCheckoutFilter === 'attended_no_checkout'
                      ? 'bg-purple-900 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  <span>حاضرون لم يسجلوا ({attendedNoCheckoutCount})</span>
                </button>

                <button
                  id="btn-filter-checked-out-only"
                  onClick={() => setNoCheckoutFilter('checked_out')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutFilter === 'checked_out'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
                  }`}
                >
                  مسجلو الانصراف ({checkedOutCount})
                </button>

                <button
                  id="btn-filter-absent-only"
                  onClick={() => setNoCheckoutFilter('absent')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutFilter === 'absent'
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  الغائبون ({absentCount})
                </button>
              </div>

              {/* Role filter */}
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                <button
                  onClick={() => setDailyRoleFilter('all')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${dailyRoleFilter === 'all' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-bold' : 'text-slate-500'}`}
                >
                  كل الكادر
                </button>
                <button
                  onClick={() => setDailyRoleFilter('teachers')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${dailyRoleFilter === 'teachers' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-bold' : 'text-slate-500'}`}
                >
                  معلمون
                </button>
                <button
                  onClick={() => setDailyRoleFilter('admins')}
                  className={`px-2.5 py-1 rounded-lg transition-all ${dailyRoleFilter === 'admins' ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-xs font-bold' : 'text-slate-500'}`}
                >
                  إداريون
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="search-daily-no-checkout"
                type="text"
                placeholder="بحث بالاسم، السجل، أو التخصص..."
                value={dailySearchQuery}
                onChange={e => setDailySearchQuery(e.target.value)}
                className="w-full pl-8 pr-9 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500/30"
              />
              {dailySearchQuery && (
                <button
                  onClick={() => setDailySearchQuery('')}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Main Unrecorded Checkout Report Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  قائمة الموظفين في تقرير الانصراف اليومي
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  (المعروض: <strong className="text-purple-700 dark:text-purple-400">{filteredDailyEmployees.length}</strong> من إجمالي {evaluatedDailyEmployees.length} موظفاً)
                </span>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                نسبة الالتزام بالانصراف: <strong className="font-mono text-purple-700 dark:text-purple-400">{complianceRate}%</strong>
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                    <th className="p-3.5 text-center w-12">م</th>
                    <th className="p-3.5">اسم الموظف</th>
                    <th className="p-3.5">السجل المدني</th>
                    <th className="p-3.5">المسمى الوظيفي والتخصص</th>
                    <th className="p-3.5 text-center">وقت الحضور</th>
                    <th className="p-3.5 text-center">وقت الانصراف</th>
                    <th className="p-3.5 text-center">حالة الانصراف</th>
                    <th className="p-3.5">الملاحظات / سبب عدم التسجيل</th>
                    <th className="p-3.5 text-center print:hidden">إجراء سريع وتنبيه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDailyEmployees.length > 0 ? (
                    filteredDailyEmployees.map((item, index) => {
                      const isNoCheckout = item.checkoutStatus === 'no_checkout';
                      const isCheckedOut = item.checkoutStatus === 'checked_out';
                      const isAbsent = item.checkoutStatus === 'absent';
                      const isNotRegistered = item.checkoutStatus === 'not_registered';

                      return (
                        <tr
                          key={item.employee.id}
                          className={`transition-colors ${
                            isNoCheckout
                              ? 'bg-purple-50/50 dark:bg-purple-950/30 hover:bg-purple-50/80 dark:hover:bg-purple-950/50'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="p-3.5 text-center font-mono font-bold text-slate-400 w-12">
                            {index + 1}
                          </td>
                          <td className="p-3.5">
                            <div className="flex items-center gap-2">
                              <div className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 ${
                                isNoCheckout 
                                  ? 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300' 
                                  : isCheckedOut
                                  ? 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                              }`}>
                                {item.employee.name.charAt(0)}
                              </div>
                              <div>
                                <p className={`font-bold text-sm ${isNoCheckout ? 'text-purple-950 dark:text-purple-200' : 'text-slate-900 dark:text-slate-100'}`}>
                                  {item.employee.name}
                                </p>
                                <p className="text-[10px] text-slate-400 font-mono">
                                  {item.employee.nationalId ? `سجل: ${item.employee.nationalId}` : 'الرقم الوظيفي: -'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="p-3.5 font-mono text-slate-600 dark:text-slate-400">
                            {item.employee.nationalId || '-'}
                          </td>
                          <td className="p-3.5 text-slate-600 dark:text-slate-400">
                            <span className="font-semibold">{ROLE_LABELS[item.employee.role]}</span>
                            {item.employee.subject && <span className="text-slate-400"> • {item.employee.subject}</span>}
                          </td>
                          <td className="p-3.5 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {item.arrivalTime}
                          </td>
                          <td className="p-3.5 text-center font-mono font-semibold">
                            {isNoCheckout ? (
                              <span className="text-purple-700 dark:text-purple-400 font-bold">لم يسجل</span>
                            ) : (
                              <span className="text-slate-700 dark:text-slate-300">{item.departureTime}</span>
                            )}
                          </td>
                          <td className="p-3.5 text-center">
                            <div className="flex justify-center">
                              {isNoCheckout ? (
                                <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-200 dark:border-purple-800 flex items-center gap-1 shadow-xs">
                                  <AlertTriangle className="w-3 h-3 text-purple-600" />
                                  <span>حاضر - لم يسجل انصراف</span>
                                </span>
                              ) : isCheckedOut ? (
                                <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                                  <CheckCheck className="w-3 h-3 text-emerald-600" />
                                  <span>مسجل انصراف</span>
                                </span>
                              ) : isAbsent ? (
                                <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 flex items-center gap-1">
                                  <UserX className="w-3 h-3 text-rose-600" />
                                  <span>غياب موثق</span>
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                  لم يرصد اليوم
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-slate-600 dark:text-slate-400 text-[11px]">
                            {item.note || (isNoCheckout ? 'عدم تسجيل بصمة/توقيع الانصراف بنهاية الدوام' : isNotRegistered ? 'لم يتم رصد بصمة الحضور أو الانصراف اليوم' : '-')}
                          </td>
                          <td className="p-3.5 text-center print:hidden">
                            <div className="flex items-center justify-center gap-1.5">
                              {/* Quick departure logging button */}
                              {(!isCheckedOut && (onUpdateRecord || onAddRecord)) && (
                                <button
                                  type="button"
                                  title="تسجيل وتوثيق وقت الانصراف الآن"
                                  onClick={() => {
                                    setQuickCheckoutModalEmployee(item.employee);
                                    setQuickCheckoutTime(settings.officialCheckoutTime || settings.departureTime || '13:30');
                                  }}
                                  className="px-2 py-1 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 dark:hover:bg-purple-900 text-purple-700 dark:text-purple-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <LogOut className="w-3 h-3" />
                                  <span>تسجيل انصراف</span>
                                </button>
                              )}

                              <button
                                type="button"
                                title="نسخ إشعار التنبيه لعدم تسجيل الانصراف"
                                onClick={() => handleCopyNotice(item.employee)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                <Share2 className="w-3 h-3 text-purple-600" />
                                <span>{copiedNoticeEmployeeId === item.employee.id ? 'تم النسخ!' : 'نسخ إشعار'}</span>
                              </button>

                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(
                                  `المكرم/ة: ${item.employee.name} المحترم/ة\nإدارة مدرسة: ${settings.schoolName || 'المدرسة'}\nالسلام عليكم ورحمة الله وبركاته،\nنفيدكم بأنه لم يتم تسجيل بصمة/توقيع انصرافكم ليوم (${selectedDailyDate}). نأمل مراجعة الإدارة لتوثيق الانصراف نظامياً.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                title="إرسال تنبيه واتساب مباشر"
                                className="p-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 text-emerald-700 dark:text-emerald-300 rounded-lg transition-colors cursor-pointer"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={9} className="p-10 text-center text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-3">
                          <CheckCheck className="w-10 h-10 text-emerald-500" />
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 text-sm">
                              لا توجد سجلات تطابق شروط التصفية الحالية.
                            </p>
                            <p className="text-xs text-slate-400 mt-0.5">
                              قد يكون جميع الموظفين مسجلين أو أن التصفية الحالية تستثنيهم.
                            </p>
                          </div>
                          <button
                            onClick={() => {
                              setNoCheckoutFilter('all');
                              setDailyRoleFilter('all');
                              setDailySearchQuery('');
                            }}
                            className="px-4 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors shadow-xs cursor-pointer"
                          >
                            عرض كافة الموظفين ({evaluatedDailyEmployees.length} موظفاً)
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Monthly Audit: Repeat Unrecorded Checkouts */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-purple-600" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                  سجل التكرار التراكمي لعدم تسجيل الانصراف خلال شهر ({currentDailyMonth})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                متابعة الحالات المتكررة لاتخاذ الإجراءات النظامية
              </span>
            </div>

            {monthlyNoCheckoutViolations.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {monthlyNoCheckoutViolations.map(violation => (
                  <div
                    key={violation.employee.id}
                    className="p-3.5 rounded-xl border border-purple-100 dark:border-purple-900/50 bg-purple-50/30 dark:bg-purple-950/20 flex flex-col justify-between gap-2"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-xs text-slate-900 dark:text-slate-100">{violation.employee.name}</p>
                        <p className="text-[10px] text-slate-500">{violation.employee.subject || ROLE_LABELS[violation.employee.role]}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-200 text-purple-900 dark:bg-purple-900 dark:text-purple-200">
                        {violation.count} {violation.count === 1 ? 'يوم' : 'أيام'}
                      </span>
                    </div>

                    <div className="text-[10px] text-slate-500 dark:text-slate-400 pt-1 border-t border-purple-100/80 dark:border-purple-900/40">
                      <span>تواريخ المخالفة: </span>
                      <span className="font-mono text-purple-700 dark:text-purple-300 font-medium">
                        {violation.dates.slice(0, 3).join(' ، ')}
                        {violation.dates.length > 3 && ` (+${violation.dates.length - 3})`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">
                لا توجد حالات تكرار لعدم تسجيل الانصراف مسجلة خلال هذا الشهر.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )}

      {activeTab === 'monthly_report' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden animate-fade-in">
          {/* Header */}
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-linear-to-b from-slate-50/60 to-white dark:from-slate-800/40 dark:to-slate-900">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="p-2 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                  <FileSpreadsheet className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    التقرير الشهري الشامل لدوام وانضباط الموظفين
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    تحليل ورصد تفصيلي للحضور، الغياب بأنواعه، التأخير الصباحي، وعدم تسجيل الانصراف لكافة الأقسام.
                  </p>
                </div>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
              <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <CalendarRange className="w-4 h-4 text-slate-500 mr-2" />
                <input
                  id="input-monthly-report-month"
                  type="month"
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              <button
                id="btn-export-comprehensive-csv"
                onClick={handleExportComprehensiveMonthlyReport}
                className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors border border-slate-200 dark:border-slate-700 cursor-pointer"
                title="تصدير بيانات التقرير المفلترة إلى ملف إكسل CSV"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>تصدير Excel (CSV)</span>
              </button>

              <button
                id="btn-print-monthly-report"
                onClick={() => {
                  setPrintType('monthly_comprehensive');
                  setIsPrintModalOpen(true);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة أو حفظ كـ PDF</span>
              </button>
            </div>
          </div>

          {/* Statistical Overview KPI Cards */}
          <div className="p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800">
            {/* Card 1: Total Staff */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-bold">إجمالي الكادر</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <div className="text-xl font-black text-slate-900 dark:text-slate-100">
                {totalMonthEmployees}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {availableDepartments.length} أقسام وتخصصات
              </div>
            </div>

            {/* Card 2: Attendance */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-bold">أيام الحضور الموثقة</span>
                <UserCheck className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                {totalMonthAttendedDays} <span className="text-xs font-normal">يوم</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                خلال شهر {selectedMonth}
              </div>
            </div>

            {/* Card 3: Total Absences */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-bold">إجمالي أيام الغياب</span>
                <UserX className="w-4 h-4 text-rose-500" />
              </div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400">
                {totalMonthAbsences} <span className="text-xs font-normal">يوم</span>
              </div>
              <div className="text-[10px] flex items-center gap-1.5 mt-0.5">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">{totalExcusedAbsences} بعذر</span>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="text-rose-600 dark:text-rose-400 font-bold">{totalUnexcusedAbsences} بدون عذر</span>
              </div>
            </div>

            {/* Card 4: Morning Delay Days & Minutes */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 shadow-xs">
              <div className="flex items-center justify-between text-amber-700 dark:text-amber-400 mb-1">
                <span className="text-[11px] font-bold">مجموع أيام التأخير الصباحي</span>
                <Clock className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-xl font-black text-amber-600 dark:text-amber-400">
                {totalMonthLateDays} <span className="text-xs font-normal">يوم تأخير</span>
              </div>
              <div className="text-[10px] text-slate-600 dark:text-slate-300 font-bold mt-0.5">
                {formatMinutes(totalMonthLateMinutes)} ({totalMonthLateMinutes} د)
              </div>
              {totalExceededSevenHours > 0 && (
                <div className="text-[9px] text-rose-600 dark:text-rose-400 font-black mt-0.5">
                  {totalExceededSevenHours} موظف تجاوز 7 ساعات
                </div>
              )}
            </div>

            {/* Card 5: Missed Checkout Days */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-purple-200 dark:border-purple-800/60 shadow-xs">
              <div className="flex items-center justify-between text-purple-700 dark:text-purple-400 mb-1">
                <span className="text-[11px] font-bold">مجموع أيام عدم الانصراف</span>
                <LogOut className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-xl font-black text-purple-700 dark:text-purple-300">
                {totalMonthNoCheckoutDays} <span className="text-xs font-normal">يوم</span>
              </div>
              <div className="text-[10px] text-purple-600 dark:text-purple-400 font-bold mt-0.5">
                {totalWithNoCheckout > 0 ? `${totalWithNoCheckout} موظف لم يوثقوا الانصراف` : 'انضباط تام بالانصراف'}
              </div>
            </div>

            {/* Card 6: 100% Compliant */}
            <div className="bg-white dark:bg-slate-800/80 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
                <span className="text-[11px] font-bold">منضبطون تماماً (100%)</span>
                <Award className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                {totalFullyCompliant} <span className="text-xs font-normal">موظف</span>
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                صفر غياب وتأخير وانصراف
              </div>
            </div>
          </div>

          {/* Advanced Filter Toolbar */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <span className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 ml-1">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-600" />
                  الفلاتر المتقدمة:
                </span>

                {/* 1. Department / Specialization Filter */}
                <div className="flex items-center gap-1.5">
                  <select
                    id="select-monthly-report-dept"
                    value={monthlyReportDeptFilter}
                    onChange={e => setMonthlyReportDeptFilter(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-2xs"
                  >
                    <option value="all">كافة الأقسام والكادر</option>
                    <optgroup label="الفئات العامة">
                      <option value="teachers">الكادر التعليمي (المعلمون)</option>
                      <option value="admins">الكادر الإداري</option>
                      <option value="management">الإدارة المدرسية</option>
                    </optgroup>
                    {availableDepartments.length > 0 && (
                      <optgroup label="الأقسام والتخصصات">
                        {availableDepartments.map(dept => (
                          <option key={`rep-dept-${dept}`} value={`subject:${dept}`}>
                            قسم {dept}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                {/* 2. Absence & Discipline Type Filter */}
                <div className="flex items-center gap-1.5">
                  <select
                    id="select-monthly-report-absence-type"
                    value={monthlyReportAbsenceFilter}
                    onChange={e => setMonthlyReportAbsenceFilter(e.target.value)}
                    className="px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-2xs"
                  >
                    <option value="all">كافة السجلات والحالات</option>
                    <optgroup label="حالات الغياب">
                      <option value="has_absence">أي حالة غياب (إجمالي الغياب ≥ 1)</option>
                      <option value="excused_absence">غياب بعذر مقبول فقط (مرضي / رسمي)</option>
                      <option value="unexcused_absence">غياب بدون عذر (حسم / غير مقبول)</option>
                      <option value="sick_leave">إجازات مرضية</option>
                      <option value="emergency_leave">إجازات اضطرارية</option>
                      <option value="official_duty">مهمة رسمية / إذن رسمي</option>
                    </optgroup>
                    <optgroup label="التأخير والانصراف">
                      <option value="has_delay">لديه تأخير صباحي</option>
                      <option value="critical_delay">متجاوز 7 ساعات تأخير (إنذار)</option>
                      <option value="has_no_checkout">لديه عدم تسجيل انصراف</option>
                    </optgroup>
                    <optgroup label="الانضباط العالي">
                      <option value="perfect_attendance">منضبط تماماً 100% (صفر مخالفات)</option>
                    </optgroup>
                  </select>
                </div>

                {/* 3. Search Box */}
                <div className="relative flex-1 min-w-[200px] max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="input-monthly-report-search"
                    type="text"
                    placeholder="بحث بالاسم، السجل، أو التخصص..."
                    value={monthlyReportSearchQuery}
                    onChange={e => setMonthlyReportSearchQuery(e.target.value)}
                    className="w-full pl-3 pr-8.5 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-300 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 shadow-2xs"
                  />
                  {monthlyReportSearchQuery && (
                    <button
                      onClick={() => setMonthlyReportSearchQuery('')}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Sort Controls */}
              <div className="flex items-center gap-2 self-end lg:self-auto">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">ترتيب:</span>
                <select
                  id="select-monthly-report-sort"
                  value={monthlyReportSortBy}
                  onChange={e => setMonthlyReportSortBy(e.target.value as any)}
                  className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold text-slate-700 dark:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="name">الاسم أبجدياً</option>
                  <option value="absentDays">الأكثر غياباً</option>
                  <option value="lateMinutes">الأكثر تأخيراً</option>
                  <option value="noCheckout">الأكثر تفويتاً للانصراف</option>
                </select>

                <button
                  id="btn-toggle-sort-order"
                  onClick={() => setMonthlyReportSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                  className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  title={monthlyReportSortOrder === 'asc' ? 'ترتيب تصاعدي' : 'ترتيب تنازلي'}
                >
                  {monthlyReportSortOrder === 'asc' ? (
                    <ArrowUp className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Filter Active State / Badges row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-[11px]">
                  تم حصر <strong className="text-emerald-600 dark:text-emerald-400 font-extrabold">{filteredMonthlyReportEmployees.length}</strong> من أصل {employees.length} موظفاً
                </span>

                {monthlyReportDeptFilter !== 'all' && (
                  <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold flex items-center gap-1">
                    <Building2 className="w-3 h-3" />
                    <span>
                      {monthlyReportDeptFilter === 'teachers'
                        ? 'الكادر التعليمي'
                        : monthlyReportDeptFilter === 'admins'
                        ? 'الكادر الإداري'
                        : monthlyReportDeptFilter === 'management'
                        ? 'الإدارة المدرسية'
                        : `قسم ${monthlyReportDeptFilter.replace('subject:', '')}`}
                    </span>
                    <button
                      onClick={() => setMonthlyReportDeptFilter('all')}
                      className="hover:text-emerald-900 dark:hover:text-emerald-100 mr-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {monthlyReportAbsenceFilter !== 'all' && (
                  <span className="bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 px-2.5 py-1 rounded-full border border-purple-200 dark:border-purple-800/60 text-[11px] font-bold flex items-center gap-1">
                    <Filter className="w-3 h-3" />
                    <span>
                      {monthlyReportAbsenceFilter === 'has_absence'
                        ? 'لديه غياب'
                        : monthlyReportAbsenceFilter === 'excused_absence'
                        ? 'غياب بعذر مقبول'
                        : monthlyReportAbsenceFilter === 'unexcused_absence'
                        ? 'غياب بدون عذر'
                        : monthlyReportAbsenceFilter === 'sick_leave'
                        ? 'إجازة مرضية'
                        : monthlyReportAbsenceFilter === 'emergency_leave'
                        ? 'إجازة اضطرارية'
                        : monthlyReportAbsenceFilter === 'official_duty'
                        ? 'مهمة رسمية / إذن'
                        : monthlyReportAbsenceFilter === 'has_delay'
                        ? 'لديه تأخير'
                        : monthlyReportAbsenceFilter === 'critical_delay'
                        ? 'متجاوز 7 ساعات'
                        : monthlyReportAbsenceFilter === 'has_no_checkout'
                        ? 'عدم تسجيل انصراف'
                        : 'منضبط 100%'}
                    </span>
                    <button
                      onClick={() => setMonthlyReportAbsenceFilter('all')}
                      className="hover:text-purple-900 dark:hover:text-purple-100 mr-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}

                {monthlyReportSearchQuery && (
                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-bold flex items-center gap-1">
                    <Search className="w-3 h-3" />
                    <span>بحث: "{monthlyReportSearchQuery}"</span>
                    <button
                      onClick={() => setMonthlyReportSearchQuery('')}
                      className="hover:text-slate-900 dark:hover:text-slate-100 mr-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>

              {(monthlyReportDeptFilter !== 'all' || monthlyReportAbsenceFilter !== 'all' || monthlyReportSearchQuery !== '') && (
                <button
                  id="btn-reset-monthly-report-filters"
                  onClick={() => {
                    setMonthlyReportDeptFilter('all');
                    setMonthlyReportAbsenceFilter('all');
                    setMonthlyReportSearchQuery('');
                  }}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-800 flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>إعادة ضبط كافة الفلاتر</span>
                </button>
              )}
            </div>
          </div>
          
          {/* Main Table */}
          <div className="p-0 overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/90 dark:bg-slate-800/90 font-extrabold text-slate-800 dark:text-slate-200">
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center w-12">م</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700">اسم الموظف</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700">القسم / المسمى الوظيفي</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center">أيام الحضور</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center">أيام وتفاصيل الغياب</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center">مجموع أيام التأخير الصباحي</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center">مجموع أيام عدم تسجيل الانصراف</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center">الحالة الإدارية</th>
                  <th className="p-3.5 border-b border-slate-200 dark:border-slate-700 text-center w-28">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredMonthlyReportEmployees.length > 0 ? (
                  filteredMonthlyReportEmployees.map((stat, index) => {
                    const isCriticalDelay = stat.isCriticalLate;
                    const hasUnexcusedAbsence = stat.unexcusedAbsentCount > 0;
                    const hasExcusedAbsence = stat.excusedAbsentCount > 0;
                    const hasMissedCheckout = stat.missedCheckoutCount > 0;

                    return (
                      <tr 
                        key={`mrep-${stat.employee.id}`} 
                        className={`transition-colors ${
                          hasUnexcusedAbsence || isCriticalDelay
                            ? 'bg-rose-50/50 dark:bg-rose-950/20 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                            : stat.isFullyCompliant
                            ? 'bg-emerald-50/30 dark:bg-emerald-950/10 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        {/* Number */}
                        <td className="p-3.5 text-slate-500 dark:text-slate-400 font-mono font-bold text-center">
                          {index + 1}
                        </td>

                        {/* Employee Name and National ID */}
                        <td className="p-3.5 font-bold">
                          <div className="text-slate-900 dark:text-slate-100 font-extrabold text-[13px]">
                            {stat.employee.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5">
                            {stat.employee.nationalId || '-'}
                          </div>
                        </td>

                        {/* Department / Role */}
                        <td className="p-3.5">
                          <div className="font-bold text-slate-700 dark:text-slate-300">
                            {stat.employee.subject ? `قسم ${stat.employee.subject}` : ROLE_LABELS[stat.employee.role]}
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-slate-500">
                            {ROLE_LABELS[stat.employee.role]}
                            {stat.assignedSlots > 0 && ` • ${stat.assignedSlots} حصة/أسبوع`}
                          </div>
                        </td>

                        {/* Attended Days */}
                        <td className="p-3.5 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
                            {stat.attendedDays} يوم
                          </span>
                        </td>

                        {/* Absence Days & Details */}
                        <td className="p-3.5 text-center">
                          {stat.absentDays === 0 ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold text-[11px] flex items-center justify-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>لا يوجد غياب</span>
                            </span>
                          ) : (
                            <div className="space-y-1">
                              <div className="font-mono font-black text-rose-700 dark:text-rose-400 text-xs">
                                {stat.absentDays} {stat.absentDays === 1 ? 'يوم' : 'أيام'}
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-1">
                                {stat.unexcusedAbsentCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 text-[10px] font-bold">
                                    {stat.unexcusedAbsentCount} بدون عذر
                                  </span>
                                )}
                                {stat.excusedAbsentCount > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200 text-[10px] font-bold">
                                    {stat.excusedAbsentCount} بعذر
                                  </span>
                                )}
                              </div>
                              {stat.sickLeaveCount > 0 && (
                                <div className="text-[9px] text-slate-500 dark:text-slate-400">
                                  مرضي: {stat.sickLeaveCount}
                                </div>
                              )}
                              {stat.emergencyLeaveCount > 0 && (
                                <div className="text-[9px] text-slate-500 dark:text-slate-400">
                                  اضطراري: {stat.emergencyLeaveCount}
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Delays */}
                        <td className="p-3.5 text-center font-mono">
                          {stat.totalLateDays === 0 ? (
                            <span className="text-slate-400 text-[11px] font-bold">0 يوم (صفر تأخير)</span>
                          ) : (
                            <div className="space-y-0.5">
                              <div className={`font-black text-xs ${isCriticalDelay ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                                {stat.totalLateDays} {stat.totalLateDays === 1 ? 'يوم تأخير' : 'أيام تأخير'}
                              </div>
                              <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                {formatMinutes(stat.totalLateMinutes)}
                              </div>
                              <div className="text-[10px] text-slate-400 font-normal">
                                ({stat.totalLateMinutes} دقيقة)
                              </div>
                              {isCriticalDelay && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-rose-200 dark:bg-rose-900/80 text-rose-900 dark:text-rose-200 text-[9px] font-black">
                                  تجاوز 7 ساعات
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Missed Checkout */}
                        <td className="p-3.5 text-center font-mono">
                          {stat.missedCheckoutCount === 0 ? (
                            <span className="text-slate-400 text-[11px] font-bold">0 يوم (انصراف موثق)</span>
                          ) : (
                            <div>
                              <span className="inline-block px-2.5 py-1 rounded-lg bg-purple-100 dark:bg-purple-950/80 text-purple-900 dark:text-purple-200 font-black text-xs border border-purple-200 dark:border-purple-800">
                                {stat.missedCheckoutCount} {stat.missedCheckoutCount === 1 ? 'يوم عدم انصراف' : 'أيام عدم انصراف'}
                              </span>
                            </div>
                          )}
                        </td>

                        {/* Status Label */}
                        <td className="p-3.5 text-center">
                          <div className="flex justify-center">
                            {stat.isFullyCompliant ? (
                              <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-3 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit shadow-2xs">
                                <Award className="w-3.5 h-3.5" />
                                منضبط 100%
                              </span>
                            ) : stat.unexcusedAbsentCount > 0 ? (
                              <span className="bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-3 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit shadow-2xs">
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                غياب بدون عذر
                              </span>
                            ) : isCriticalDelay ? (
                              <span className="bg-rose-100 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-3 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit shadow-2xs">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                                تجاوز 7 ساعات
                              </span>
                            ) : stat.absentDays > 0 ? (
                              <span className="bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 px-3 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 w-fit">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                غياب بعذر مقبول
                              </span>
                            ) : hasMissedCheckout ? (
                              <span className="bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 px-3 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 w-fit">
                                <LogOut className="w-3.5 h-3.5" />
                                لم يسجل انصراف
                              </span>
                            ) : (
                              <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1.5 w-fit">
                                <Clock className="w-3.5 h-3.5" />
                                تأخيرات اعتيادية
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="p-3.5 text-center">
                          <button
                            onClick={() => {
                              const summaryText = `تقرير دوام الموظف (${stat.employee.name}) لشهر ${selectedMonth}:\n` +
                                `• أيام الحضور: ${stat.attendedDays}\n` +
                                `• أيام الغياب: ${stat.absentDays} (بعذر: ${stat.excusedAbsentCount}، بدون عذر: ${stat.unexcusedAbsentCount})\n` +
                                `• التأخير الصباحي: ${formatMinutes(stat.totalLateMinutes)} (${stat.totalLateDays} يوم)\n` +
                                `• عدم تسجيل الانصراف: ${stat.missedCheckoutCount} مرة\n` +
                                `إدارة مدرسة: ${settings.schoolName || 'المدرسة'}`;
                              navigator.clipboard.writeText(summaryText);
                              setCopiedNoticeEmployeeId(stat.employee.id);
                              setTimeout(() => setCopiedNoticeEmployeeId(null), 2500);
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 mx-auto transition-all cursor-pointer ${
                              copiedNoticeEmployeeId === stat.employee.id
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                            title="نسخ ملخص تقرير الموظف للمحاضر أو الواتساب"
                          >
                            {copiedNoticeEmployeeId === stat.employee.id ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Share2 className="w-3.5 h-3.5" />
                                <span>نسخ الخلاصة</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9} className="p-12 text-center text-slate-400 dark:text-slate-500">
                      <div className="max-w-sm mx-auto space-y-2">
                        <Filter className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                        <p className="font-bold text-sm text-slate-700 dark:text-slate-300">
                          لا توجد نتائج تطابق معايير الفلترة المحددة
                        </p>
                        <p className="text-xs text-slate-400">
                          جرّب تغيير خيارات القسم، نوع الغياب، أو مسح نص البحث.
                        </p>
                        <button
                          onClick={() => {
                            setMonthlyReportDeptFilter('all');
                            setMonthlyReportAbsenceFilter('all');
                            setMonthlyReportSearchQuery('');
                          }}
                          className="mt-2 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                        >
                          إعادة ضبط الفلاتر
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title={
          printType === 'monthly_delays'
            ? 'كشف حصر التأخير الصباحي الشهري للموظفين'
            : printType === 'monthly_no_checkout'
            ? 'تقرير حصر عدم تسجيل الانصراف الشهري التراكمي'
            : printType === 'daily_no_checkout'
            ? 'تقرير حصر عدم تسجيل الانصراف اليومي'
            : 'التقرير الشهري الشامل لدوام وانضباط الموظفين'
        }
        subtitle={
          printType === 'monthly_delays'
            ? `سجل شهر: ${selectedMonth} (${getDualDateString(selectedMonth + '-01')})`
            : printType === 'monthly_no_checkout'
            ? `سجل شهر: ${selectedMonth} (${getDualDateString(selectedMonth + '-01')})`
            : printType === 'daily_no_checkout'
            ? `سجل يوم: ${getDualDateStringWithDay(selectedDailyDate)}`
            : `سجل شهر: ${selectedMonth} (${getDualDateString(selectedMonth + '-01')})`
        }
        settings={settings}
        orientation="landscape"
        hideDefaultFooter={true}
      >
        <div className="space-y-6 print-content">
          {printType === 'monthly_delays' ? (
            <div className="space-y-6">
              {/* Statistical Summary Box */}
              <div className="grid grid-cols-5 gap-3">
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">إجمالي الكادر المستهدف</div>
                  <div className="text-lg font-black text-slate-900">{filteredDelayEmployees.length} موظفاً</div>
                </div>
                <div className="border border-amber-300 rounded-xl p-3 text-center bg-amber-50">
                  <div className="text-amber-800 text-[11px] font-bold">المتأخرون صباحاً</div>
                  <div className="text-lg font-black text-amber-900">
                    {filteredDelayEmployees.filter(s => s.totalLateMinutes > 0).length} موظفاً
                  </div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">مجموع دقائق التأخير</div>
                  <div className="text-lg font-black text-amber-700">
                    {formatMinutes(filteredDelayEmployees.reduce((acc, s) => acc + s.totalLateMinutes, 0))}
                  </div>
                </div>
                <div className="border border-rose-300 rounded-xl p-3 text-center bg-rose-50">
                  <div className="text-rose-800 text-[11px] font-bold">متجاوزون 7 ساعات (نظاماً)</div>
                  <div className="text-lg font-black text-rose-900">
                    {filteredDelayEmployees.filter(s => s.isCriticalLate).length} موظفاً
                  </div>
                </div>
                <div className="border border-emerald-300 rounded-xl p-3 text-center bg-emerald-50">
                  <div className="text-emerald-800 text-[11px] font-bold">المنضبطون 100% (صفر تأخير)</div>
                  <div className="text-lg font-black text-emerald-900">
                    {filteredDelayEmployees.filter(s => s.totalLateMinutes === 0).length} موظفاً
                  </div>
                </div>
              </div>

              {/* Table of Staff Delay Records */}
              <div className="space-y-3">
                <div className="flex justify-between items-center border-b border-slate-300 pb-1">
                  <h3 className="font-bold text-sm text-slate-900">
                    كشف حصر التأخير الصباحي لشهر ({selectedMonth})
                  </h3>
                  <span className="text-xs text-slate-600 font-bold">
                    {delaySeverityFilter === 'critical'
                      ? 'تجاوز 7 ساعات فقط'
                      : delaySeverityFilter === 'has_delay'
                      ? 'المتأخرون صباحاً فقط'
                      : delaySeverityFilter === 'compliant'
                      ? 'المنضبطون تماماً'
                      : 'عرض كافة الموظفين'}
                    {' • '}
                    {delayDeptFilter === 'all'
                      ? 'كافة الأقسام'
                      : delayDeptFilter === 'teachers'
                      ? 'الكادر التعليمي'
                      : delayDeptFilter === 'admins'
                      ? 'الكادر الإداري'
                      : delayDeptFilter === 'management'
                      ? 'الإدارة المدرسية'
                      : `قسم ${delayDeptFilter.replace('subject:', '')}`}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                        <th className="p-2.5 text-center w-10">م</th>
                        <th className="p-2.5">اسم الموظف</th>
                        <th className="p-2.5">السجل المدني</th>
                        <th className="p-2.5">المسمى الوظيفي / التخصص</th>
                        <th className="p-2.5 text-center">أيام الحضور</th>
                        <th className="p-2.5 text-center">أيام التأخير</th>
                        <th className="p-2.5 text-center">مجموع الدقائق</th>
                        <th className="p-2.5 text-center">الساعات والدقائق</th>
                        <th className="p-2.5 text-center">تجاوز 7 ساعات</th>
                        <th className="p-2.5 text-center">الحالة النظامية</th>
                        <th className="p-2.5 text-center w-28">التوقيع بالعلم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDelayEmployees.length > 0 ? (
                        filteredDelayEmployees.map((stat, idx) => (
                          <tr key={stat.employee.id} className="text-slate-900">
                            <td className="p-2 text-center font-mono font-bold">{idx + 1}</td>
                            <td className="p-2 font-bold">{stat.employee.name}</td>
                            <td className="p-2 font-mono">{stat.employee.nationalId || '-'}</td>
                            <td className="p-2">
                              {ROLE_LABELS[stat.employee.role]}
                              {stat.employee.subject && ` • ${stat.employee.subject}`}
                            </td>
                            <td className="p-2 text-center font-mono font-bold">{stat.attendedDays}</td>
                            <td className="p-2 text-center font-mono font-bold text-amber-800">{stat.totalLateDays}</td>
                            <td className="p-2 text-center font-mono font-black">{stat.totalLateMinutes} د</td>
                            <td className="p-2 text-center font-mono font-bold">{formatMinutes(stat.totalLateMinutes)}</td>
                            <td className="p-2 text-center">
                              {stat.isCriticalLate ? (
                                <span className="font-bold text-rose-800">نعم (تجاوز 7 س)</span>
                              ) : (
                                <span className="text-slate-600">لا</span>
                              )}
                            </td>
                            <td className="p-2 text-center">
                              {stat.isCriticalLate ? (
                                <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px]">مساءلة وحسم</span>
                              ) : stat.totalLateMinutes > 0 ? (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">تأخير اعتيادي</span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px]">منضبط 100%</span>
                              )}
                            </td>
                            <td className="p-2 border-r border-slate-200"></td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={11} className="p-4 text-center text-slate-500">لا توجد سجلات مطابقة للطباعة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Administrative Regulatory Notice */}
              <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900 mb-0.5">تنويه نظامي وإداري:</p>
                <p>
                  بناءً على اللوائح والتعاميم المنظمة للدوام الرسمي والانضباط الوظيفي لوزارة التعليم، يُعد هذا الكشف حصراً معتمداً لدقائق التأخير الصباحي. وتُجمع دقائق التأخير الصباحي تراكمياً للموظف حتى بلوغ سبع ساعات (420 دقيقة) لاتخاذ الإجراءات النظامية وتطبيق الحسم الإداري المناسب.
                </p>
              </div>

              {/* Official Signatures - ONLY School Principal as requested */}
              <div className="flex justify-end pt-8 mt-6 border-t-2 border-slate-300 text-center text-xs">
                <div className="w-64 text-center">
                  <p className="font-extrabold text-sm text-slate-900">اعتماد مدير المدرسة</p>
                  <p className="text-slate-800 font-black text-sm mt-1">{settings.principalName || settings.managerName || 'مدير المدرسة'}</p>
                  <p className="mt-8 text-slate-400 font-bold">الختم والتوقيع الرسمي: ................................</p>
                </div>
              </div>
            </div>
          ) : printType === 'monthly_no_checkout' ? (
            <div className="space-y-6">
              {/* Statistical Summary Box */}
              <div className="grid grid-cols-5 gap-3">
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">إجمالي الكادر</div>
                  <div className="text-lg font-black text-slate-900">{employees.length}</div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">أيام الرصد بالشهر</div>
                  <div className="text-lg font-black text-slate-900">{monthlyActiveSchoolDates.length} أيام</div>
                </div>
                <div className="border border-purple-300 rounded-xl p-3 text-center bg-purple-50">
                  <div className="text-purple-800 text-[11px] font-bold">إجمالي حالات عدم الانصراف</div>
                  <div className="text-lg font-black text-purple-900">{monthlyTotalIncidents}</div>
                </div>
                <div className="border border-rose-300 rounded-xl p-3 text-center bg-rose-50">
                  <div className="text-rose-800 text-[11px] font-bold">الموظفون غير الملتزمين</div>
                  <div className="text-lg font-black text-rose-900">{monthlyViolatorsCount}</div>
                </div>
                <div className="border border-emerald-300 rounded-xl p-3 text-center bg-emerald-50">
                  <div className="text-emerald-800 text-[11px] font-bold">نسبة التوثيق والانضباط</div>
                  <div className="text-lg font-black text-emerald-900">{monthlyOverallCompliance}%</div>
                </div>
              </div>

              {/* Table of Violations / Monitored Staff */}
              <div className="space-y-3">
                <div className="flex justify-between items-center border-b border-slate-300 pb-1">
                  <h3 className="font-bold text-sm text-slate-900">
                    بيان حصر عدم تسجيل الانصراف الشهري للموظفين ({filteredMonthlyEmployees.length} موظفاً)
                  </h3>
                  <span className="text-xs text-slate-600 font-bold">
                    {monthlyNoCheckoutFilter === 'violators'
                      ? 'حصر غير الملتزمين بالانصراف فقط'
                      : monthlyNoCheckoutFilter === 'repeat'
                      ? 'المخالفات المتكررة (2+)'
                      : monthlyNoCheckoutFilter === 'compliant'
                      ? 'المنضبطون بالانصراف تماماً'
                      : 'عرض كافة الموظفين'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                        <th className="p-2.5 text-center w-10">م</th>
                        <th className="p-2.5">اسم الموظف</th>
                        <th className="p-2.5">السجل المدني</th>
                        <th className="p-2.5">المسمى الوظيفي / التخصص</th>
                        <th className="p-2.5 text-center">أيام الحضور</th>
                        <th className="p-2.5 text-center">مرات عدم الانصراف</th>
                        <th className="p-2.5 text-center">تواريخ الأيام غير الموثقة</th>
                        <th className="p-2.5 text-center">نسبة الالتزام</th>
                        <th className="p-2.5 text-center">الحالة والإجراء</th>
                        <th className="p-2.5 text-center w-28">التوقيع بالعلم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredMonthlyEmployees.length > 0 ? (
                        filteredMonthlyEmployees.map((item, idx) => {
                          const isViolator = item.missedCheckoutCount > 0;
                          return (
                            <tr key={item.employee.id} className={isViolator ? 'bg-purple-50/40 text-slate-900' : 'text-slate-900'}>
                              <td className="p-2 text-center font-mono font-bold">{idx + 1}</td>
                              <td className="p-2 font-bold">{item.employee.name}</td>
                              <td className="p-2 font-mono">{item.employee.nationalId || '-'}</td>
                              <td className="p-2">{ROLE_LABELS[item.employee.role]} • {item.employee.subject || '-'}</td>
                              <td className="p-2 text-center font-mono font-bold">{item.attendedDays}</td>
                              <td className="p-2 text-center font-mono font-bold">
                                {item.missedCheckoutCount > 0 ? (
                                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-black">
                                    {item.missedCheckoutCount} {item.missedCheckoutCount === 1 ? 'مرة' : 'مرات'}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-bold">0 (ملتزم)</span>
                                )}
                              </td>
                              <td className="p-2 text-center font-mono text-[10px]">
                                {item.missedCheckoutDates.length > 0 ? item.missedCheckoutDates.join('، ') : '-'}
                              </td>
                              <td className="p-2 text-center font-mono font-bold">
                                {item.complianceRate}%
                              </td>
                              <td className="p-2 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  item.administrativeStatus === 'compliant'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : item.administrativeStatus === 'warning'
                                    ? 'bg-amber-100 text-amber-900'
                                    : item.administrativeStatus === 'repeat_violation'
                                    ? 'bg-purple-100 text-purple-900'
                                    : 'bg-rose-100 text-rose-900'
                                }`}>
                                  {item.statusLabel}
                                </span>
                              </td>
                              <td className="p-2 border-r border-slate-200"></td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={10} className="p-4 text-center text-slate-500">لا توجد سجلات مطابقة للطباعة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Administrative Regulatory Notice */}
              <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900 mb-0.5">تنويه نظامي وإداري:</p>
                <p>
                  بناءً على اللائحة التنفيذية للموارد البشرية والتعاميم المنظمة للدوام الرسمي الصادرة عن وزارة التعليم، يُلزم كافة منسوبي المدرسة بإثبات الحضور والانصراف الرسمي. ويُعد عدم تسجيل الانصراف تقصيراً في إثبات التواجد الفعلي حتى نهاية ساعات العمل الرسمية ويستوجب التوثيق والمساءلة الإدارية.
                </p>
              </div>

              {/* Official Signatures - ONLY School Principal as requested */}
              <div className="flex justify-end pt-8 mt-6 border-t-2 border-slate-300 text-center text-xs">
                <div className="w-64 text-center">
                  <p className="font-extrabold text-sm text-slate-900">اعتماد مدير المدرسة</p>
                  <p className="text-slate-800 font-black text-sm mt-1">{settings.principalName || settings.managerName || 'مدير المدرسة'}</p>
                  <p className="mt-8 text-slate-400 font-bold">الختم والتوقيع الرسمي: ................................</p>
                </div>
              </div>
            </div>
          ) : printType === 'daily_no_checkout' ? (
            <div className="space-y-6">
              {/* Statistical Summary Box */}
              <div className="grid grid-cols-4 gap-4">
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">إجمالي الكادر</div>
                  <div className="text-lg font-black text-slate-900">{totalEmployeesCount}</div>
                </div>
                <div className="border border-slate-300 rounded-xl p-3 text-center bg-slate-50">
                  <div className="text-slate-600 text-[11px] font-bold">الحاضرون اليوم</div>
                  <div className="text-lg font-black text-slate-900">{attendedCount}</div>
                </div>
                <div className="border border-purple-300 rounded-xl p-3 text-center bg-purple-50">
                  <div className="text-purple-800 text-[11px] font-bold">لم يسجلوا الانصراف</div>
                  <div className="text-lg font-black text-purple-900">{totalWithoutCheckoutCount}</div>
                </div>
                <div className="border border-emerald-300 rounded-xl p-3 text-center bg-emerald-50">
                  <div className="text-emerald-800 text-[11px] font-bold">نسبة التوثيق والانضباط</div>
                  <div className="text-lg font-black text-emerald-900">{complianceRate}%</div>
                </div>
              </div>

              {/* Table of Violations / Monitored Staff */}
              <div className="space-y-3">
                <div className="flex justify-between items-center border-b border-slate-300 pb-1">
                  <h3 className="font-bold text-sm text-slate-900">
                    قائمة الموظفين في تقرير الانصراف ({filteredDailyEmployees.length} موظفاً)
                  </h3>
                  <span className="text-xs text-slate-600 font-bold">
                    {noCheckoutFilter === 'no_checkout'
                      ? 'حصر غير المسجلين للانصراف'
                      : noCheckoutFilter === 'attended_no_checkout'
                      ? 'حاضرون لم يسجلوا انصراف'
                      : noCheckoutFilter === 'checked_out'
                      ? 'مسجلو الانصراف'
                      : noCheckoutFilter === 'absent'
                      ? 'سجل الغائبين'
                      : 'عرض كافة الموظفين'}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                        <th className="p-2.5 text-center w-10">م</th>
                        <th className="p-2.5">اسم الموظف</th>
                        <th className="p-2.5">السجل المدني</th>
                        <th className="p-2.5">المسمى الوظيفي / التخصص</th>
                        <th className="p-2.5 text-center">وقت الحضور</th>
                        <th className="p-2.5 text-center">وقت الانصراف</th>
                        <th className="p-2.5 text-center">حالة الانصراف</th>
                        <th className="p-2.5">الملاحظات والإجراء</th>
                        <th className="p-2.5 text-center w-28">التوقيع بالعلم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredDailyEmployees.length > 0 ? (
                        filteredDailyEmployees.map((item, idx) => {
                          const isNoCheckout = item.checkoutStatus === 'no_checkout';
                          const isCheckedOut = item.checkoutStatus === 'checked_out';
                          const isAbsent = item.checkoutStatus === 'absent';
                          return (
                            <tr key={item.employee.id} className="text-slate-900">
                              <td className="p-2 text-center font-mono font-bold">{idx + 1}</td>
                              <td className="p-2 font-bold">{item.employee.name}</td>
                              <td className="p-2 font-mono">{item.employee.nationalId || '-'}</td>
                              <td className="p-2">{ROLE_LABELS[item.employee.role]} • {item.employee.subject || '-'}</td>
                              <td className="p-2 text-center font-mono">{item.arrivalTime}</td>
                              <td className="p-2 text-center font-mono">
                                {isNoCheckout ? (
                                  <span className="font-bold text-purple-900">لم يسجل</span>
                                ) : isCheckedOut ? (
                                  <span>{item.departureTime}</span>
                                ) : isAbsent ? (
                                  <span className="text-rose-700">غياب</span>
                                ) : (
                                  <span className="text-slate-400">-</span>
                                )}
                              </td>
                              <td className="p-2 text-center">
                                {isNoCheckout ? (
                                  <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-900 font-bold text-[10px]">
                                    لم يسجل انصراف
                                  </span>
                                ) : isCheckedOut ? (
                                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                                    مسجل انصراف
                                  </span>
                                ) : isAbsent ? (
                                  <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px]">
                                    غياب موثق
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">
                                    لم يرصد
                                  </span>
                                )}
                              </td>
                              <td className="p-2 text-[11px] text-slate-700">{item.note || (isNoCheckout ? 'عدم تسجيل الانصراف بنهاية الدوام' : '-')}</td>
                              <td className="p-2 border-r border-slate-200"></td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={9} className="p-4 text-center text-slate-500">لا توجد سجلات مطابقة للطباعة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Administrative Regulatory Notice */}
              <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900 mb-0.5">تنويه نظامي:</p>
                <p>
                  بناءً على التعاميم واللوائح المنظمة للدوام الرسمي والانضباط الوظيفي لوزارة التعليم، يُلزم كافة منسوبي المدرسة بإثبات الحضور والانصراف عبر البصمة الإلكترونية أو نظام الحضور المعتمد. ويُعد عدم تسجيل الانصراف دون عذر رسمي مقبول مخالفة تستوجب التوثيق والمساءلة الإدارية.
                </p>
              </div>

              {/* Official Signatures - ONLY School Principal as requested */}
              <div className="flex justify-end pt-8 mt-6 border-t-2 border-slate-300 text-center text-xs">
                <div className="w-64 text-center">
                  <p className="font-extrabold text-sm text-slate-900">اعتماد مدير المدرسة</p>
                  <p className="text-slate-800 font-black text-sm mt-1">{settings.principalName || settings.managerName || 'مدير المدرسة'}</p>
                  <p className="mt-8 text-slate-400 font-bold">الختم والتوقيع الرسمي: ................................</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Statistical Summary Box */}
              <div className="grid grid-cols-6 gap-2.5">
                <div className="border border-slate-300 rounded-xl p-2.5 text-center bg-slate-50">
                  <div className="text-slate-600 text-[10px] font-bold">إجمالي الكادر المستهدف</div>
                  <div className="text-base font-black text-slate-900">{filteredMonthlyReportEmployees.length} موظفاً</div>
                </div>
                <div className="border border-slate-300 rounded-xl p-2.5 text-center bg-slate-50">
                  <div className="text-slate-600 text-[10px] font-bold">أيام الحضور الموثقة</div>
                  <div className="text-base font-black text-emerald-700">
                    {filteredMonthlyReportEmployees.reduce((acc, s) => acc + s.attendedDays, 0)} يوم
                  </div>
                </div>
                <div className="border border-slate-300 rounded-xl p-2.5 text-center bg-slate-50">
                  <div className="text-slate-600 text-[10px] font-bold">إجمالي أيام الغياب</div>
                  <div className="text-base font-black text-rose-700">
                    {filteredMonthlyReportEmployees.reduce((acc, s) => acc + s.absentDays, 0)} يوم
                  </div>
                </div>
                <div className="border border-amber-300 rounded-xl p-2.5 text-center bg-amber-50">
                  <div className="text-amber-800 text-[10px] font-bold">مجموع أيام التأخير الصباحي</div>
                  <div className="text-base font-black text-amber-900">
                    {filteredMonthlyReportEmployees.reduce((acc, s) => acc + s.totalLateDays, 0)} يوم
                  </div>
                  <div className="text-[9px] text-amber-700 font-bold">
                    {formatMinutes(filteredMonthlyReportEmployees.reduce((acc, s) => acc + s.totalLateMinutes, 0))}
                  </div>
                </div>
                <div className="border border-purple-300 rounded-xl p-2.5 text-center bg-purple-50">
                  <div className="text-purple-800 text-[10px] font-bold">مجموع أيام عدم الانصراف</div>
                  <div className="text-base font-black text-purple-900">
                    {filteredMonthlyReportEmployees.reduce((acc, s) => acc + s.missedCheckoutCount, 0)} يوم
                  </div>
                  <div className="text-[9px] text-purple-700 font-bold">
                    حالات تفويت التوثيق
                  </div>
                </div>
                <div className="border border-emerald-300 rounded-xl p-2.5 text-center bg-emerald-50">
                  <div className="text-emerald-800 text-[10px] font-bold">المنضبطون تماماً (100%)</div>
                  <div className="text-base font-black text-emerald-900">
                    {filteredMonthlyReportEmployees.filter(s => s.isFullyCompliant).length} موظفاً
                  </div>
                </div>
              </div>

              {/* Table of Staff Monitored */}
              <div className="space-y-3">
                <div className="flex justify-between items-center border-b border-slate-300 pb-1">
                  <h3 className="font-bold text-sm text-slate-900">
                    بيان التقرير الشهري الشامل لدوام وانضباط الموظفين لشهر ({selectedMonth})
                  </h3>
                  <span className="text-xs text-slate-600 font-bold">
                    القسم: {monthlyReportDeptFilter === 'all' ? 'كافة الأقسام' : monthlyReportDeptFilter === 'teachers' ? 'الكادر التعليمي' : monthlyReportDeptFilter === 'admins' ? 'الكادر الإداري' : monthlyReportDeptFilter === 'management' ? 'الإدارة المدرسية' : `قسم ${monthlyReportDeptFilter.replace('subject:', '')}`}
                    {' • '}
                    الحالة: {monthlyReportAbsenceFilter === 'all' ? 'كافة الحالات' : monthlyReportAbsenceFilter === 'has_absence' ? 'حالات الغياب' : monthlyReportAbsenceFilter === 'excused_absence' ? 'غياب بعذر' : monthlyReportAbsenceFilter === 'unexcused_absence' ? 'غياب بدون عذر' : monthlyReportAbsenceFilter === 'sick_leave' ? 'مرضي' : monthlyReportAbsenceFilter === 'emergency_leave' ? 'اضطراري' : monthlyReportAbsenceFilter === 'critical_delay' ? 'تجاوز 7 ساعات' : monthlyReportAbsenceFilter === 'has_delay' ? 'تأخير صباحي' : monthlyReportAbsenceFilter === 'has_no_checkout' ? 'عدم انصراف' : 'منضبط 100%'}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 font-extrabold text-slate-900 border-b border-slate-300">
                        <th className="p-2.5 text-center w-10">م</th>
                        <th className="p-2.5">اسم الموظف</th>
                        <th className="p-2.5">السجل المدني</th>
                        <th className="p-2.5">القسم / المسمى الوظيفي</th>
                        <th className="p-2.5 text-center">أيام الحضور</th>
                        <th className="p-2.5 text-center">أيام الغياب</th>
                        <th className="p-2.5 text-center">مجموع أيام التأخير الصباحي</th>
                        <th className="p-2.5 text-center">مجموع أيام عدم تسجيل الانصراف</th>
                        <th className="p-2.5 text-center">الحالة الإدارية</th>
                        <th className="p-2.5 text-center w-28">التوقيع بالعلم</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredMonthlyReportEmployees.length > 0 ? (
                        filteredMonthlyReportEmployees.map((stat, idx) => {
                          const isCritical = stat.isCriticalLate;
                          const hasUnexcused = stat.unexcusedAbsentCount > 0;
                          return (
                            <tr key={`print-mrep-${stat.employee.id}`} className={hasUnexcused || isCritical ? 'bg-rose-50/40 text-slate-900' : 'text-slate-900'}>
                              <td className="p-2 text-center font-mono font-bold">{idx + 1}</td>
                              <td className="p-2 font-bold">{stat.employee.name}</td>
                              <td className="p-2 font-mono">{stat.employee.nationalId || '-'}</td>
                              <td className="p-2">{stat.employee.subject ? `قسم ${stat.employee.subject}` : ROLE_LABELS[stat.employee.role]}</td>
                              <td className="p-2 text-center font-mono font-bold">{stat.attendedDays}</td>
                              <td className="p-2 text-center">
                                {stat.absentDays > 0 ? (
                                  <span className="font-mono font-bold text-rose-800">
                                    {stat.absentDays} يوم
                                    {stat.unexcusedAbsentCount > 0 && ` (${stat.unexcusedAbsentCount} بدون عذر)`}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700 font-bold">0</span>
                                )}
                              </td>
                              <td className="p-2 text-center font-mono">
                                {stat.totalLateDays > 0 ? (
                                  <div>
                                    <div className={isCritical ? 'font-black text-rose-800' : 'font-bold text-amber-900'}>
                                      {stat.totalLateDays} يوم
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {formatMinutes(stat.totalLateMinutes)}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">0 يوم</span>
                                )}
                              </td>
                              <td className="p-2 text-center font-mono font-bold">
                                {stat.missedCheckoutCount > 0 ? (
                                  <span className="text-purple-800">{stat.missedCheckoutCount} يوم</span>
                                ) : (
                                  <span className="text-slate-400">0 يوم</span>
                                )}
                              </td>
                              <td className="p-2 text-center">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  stat.isFullyCompliant
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : hasUnexcused
                                    ? 'bg-rose-100 text-rose-900'
                                    : isCritical
                                    ? 'bg-rose-100 text-rose-900'
                                    : stat.absentDays > 0
                                    ? 'bg-blue-100 text-blue-900'
                                    : 'bg-slate-100 text-slate-800'
                                }`}>
                                  {stat.isFullyCompliant
                                    ? 'منضبط 100%'
                                    : hasUnexcused
                                    ? 'غياب بدون عذر'
                                    : isCritical
                                    ? 'تجاوز 7 ساعات (إنذار)'
                                    : stat.absentDays > 0
                                    ? 'غياب بعذر'
                                    : 'تأخيرات اعتيادية'}
                                </span>
                              </td>
                              <td className="p-2 border-r border-slate-200"></td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={10} className="p-4 text-center text-slate-500">لا توجد سجلات مطابقة للطباعة.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Administrative Regulatory Notice */}
              <div className="p-3 bg-slate-50 border border-slate-300 rounded-xl text-[11px] text-slate-700 leading-relaxed">
                <p className="font-bold text-slate-900 mb-0.5">تنويه نظامي وإداري:</p>
                <p>
                  يُعد هذا التقرير كشفاً رسمياً موثقاً لدوام وانضباط الموظفين وفقاً لقواعد وضوابط الحضور والانصراف الصادرة عن وزارة التعليم. وتُحسب التأخيرات وساعات الغياب المتراكمة وفق الإجراءات التنظيمية والأنظمة المعمول بها.
                </p>
              </div>

              {/* Official Signatures - ONLY School Principal as requested */}
              <div className="flex justify-end pt-8 mt-6 border-t-2 border-slate-300 text-center text-xs">
                <div className="w-64 text-center">
                  <p className="font-extrabold text-sm text-slate-900">اعتماد مدير المدرسة</p>
                  <p className="text-slate-800 font-black text-sm mt-1">{settings.principalName || settings.managerName || 'مدير المدرسة'}</p>
                  <p className="mt-8 text-slate-400 font-bold">الختم والتوقيع الرسمي: ................................</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </PrintPreviewModal>

      {/* Quick Departure Registration Modal */}
      {quickCheckoutModalEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-scale-up">
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-purple-50/50 dark:bg-purple-950/20">
              <div className="flex items-center gap-2 text-purple-900 dark:text-purple-200">
                <LogOut className="w-5 h-5 text-purple-600" />
                <h3 className="font-bold text-sm">تسجيل وتوثيق انصراف موظف</h3>
              </div>
              <button
                onClick={() => setQuickCheckoutModalEmployee(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">اسم الموظف:</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{quickCheckoutModalEmployee.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">السجل المدني:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{quickCheckoutModalEmployee.nationalId || '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">تاريخ اليوم:</span>
                  <span className="font-mono font-bold text-purple-700 dark:text-purple-300">{selectedDailyDate}</span>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-bold mb-1.5">
                  وقت الانصراف الفعلي:
                </label>
                <input
                  type="time"
                  value={quickCheckoutTime}
                  onChange={e => setQuickCheckoutTime(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-sm font-bold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500/30 text-center"
                />
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                سيتم حفظ وتحديث حالة الموظف في سجلات الحضور والانصراف مباشرة كـ "مسجل انصراف"، وإزالة وسم عدم تسجيل الانصراف.
              </p>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setQuickCheckoutModalEmployee(null)}
                className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-xl font-bold transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => handleQuickConfirmCheckout(quickCheckoutModalEmployee, quickCheckoutTime)}
                className="px-5 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-xl font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                <span>تأكيد وحفظ الانصراف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
