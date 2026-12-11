import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart3, FileSpreadsheet, Printer, Users, Clock, AlertCircle, Award, CheckCircle, PieChart,
  SlidersHorizontal, ArrowUp, ArrowDown, Eye, EyeOff, RotateCcw, X, GripVertical, Check, Sparkles, ShieldCheck, FileText,
  LogOut, UserX, Calendar, Search, Filter, AlertTriangle, ChevronDown
} from 'lucide-react';
import { Employee, TimetableSlot, MorningAttendanceRecord, SchoolSettings, SupervisionDuty } from '../types';
import { ROLE_LABELS, REASON_LABELS, formatMinutes, exportToCSV, isTeacherRole, DAY_LABELS, getDualDateString } from '../utils/helpers';
import { DualDateInput } from './DualDateInput';
import { getDateMode } from '../lib/dateMode';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';
import { FormalNoticeModal } from './FormalNoticeModal';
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
    id: 'no_checkout_summary',
    title: 'تقرير عدم تسجيل انصراف',
    description: 'رصد الموظفين الذين لم يوثقوا انصرافهم بنهاية الدوام وإحصائيات الحالات.',
    visible: true,
    category: 'الحضور والانصراف',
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
}

export const ReportsAndStats: React.FC<ReportsAndStatsProps> = ({
  employees,
  timetableSlots,
  attendanceRecords,
  settings,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().substring(0, 7));
  // فترة التقرير: شهر كامل أو فترة مخصصة (من - إلى)
  const [periodMode, setPeriodMode] = useState<'month' | 'range'>('month');
  const [rangeFrom, setRangeFrom] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [rangeTo, setRangeTo] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const [rangeCalendar, setRangeCalendar] = useState<'hijri' | 'gregorian'>(() => getDateMode() === 'hijri' ? 'hijri' : 'gregorian');
  // ترتيب «من» و«إلى» تلقائياً لو أُدخلا بالعكس
  const periodFrom = rangeFrom <= rangeTo ? rangeFrom : rangeTo;
  const periodTo = rangeFrom <= rangeTo ? rangeTo : rangeFrom;
  const isInPeriod = (date: string) =>
    periodMode === 'range' ? (date >= periodFrom && date <= periodTo) : date.startsWith(selectedMonth);
  const periodTitle = periodMode === 'range'
    ? `الفترة من ${getDualDateString(periodFrom)} إلى ${getDualDateString(periodTo)}`
    : `شهر ${selectedMonth}`;
  const periodFileTag = periodMode === 'range' ? `${periodFrom}_${periodTo}` : selectedMonth;
  const [activeTab, setActiveTab] = useState<'dashboard' | 'monthly_report' | 'no_checkout_report'>('dashboard');
  const [delayFilter, setDelayFilter] = useState<'all' | 'critical' | 'warning' | 'within_limit'>('all');
  // البحث باسم الموظف في تقرير التأخير (يتجاهل الهمزات والتاء المربوطة والتشكيل)
  const [delaySearch, setDelaySearch] = useState('');
  const normalizeArabic = (text: string) =>
    (text || '')
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, '') // «عبدالله» و«عبد الله» نفس الاسم
      .toLowerCase();
  const delaySearchNorm = normalizeArabic(delaySearch);
  const matchesDelaySearch = (emp: Employee) =>
    !delaySearchNorm || normalizeArabic(emp.name).includes(delaySearchNorm);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printType, setPrintType] = useState<'delays' | 'no_checkout'>('delays');
  const [isCustomizing, setIsCustomizing] = useState(false);

  // Ready-made formal notice modal state
  const [isFormalNoticeOpen, setIsFormalNoticeOpen] = useState(false);
  const [noticeTargetEmployeeId, setNoticeTargetEmployeeId] = useState<string | undefined>(undefined);
  const [noticeTargetType, setNoticeTargetType] = useState<'warning' | 'deduction' | 'general' | 'no_checkout' | undefined>(undefined);
  const [noticeTargetDate, setNoticeTargetDate] = useState<string | undefined>(undefined);

  const openFormalNotice = (
    empId?: string, 
    type?: 'warning' | 'deduction' | 'general' | 'no_checkout',
    date?: string
  ) => {
    setNoticeTargetEmployeeId(empId);
    setNoticeTargetType(type);
    setNoticeTargetDate(date);
    setIsFormalNoticeOpen(true);
  };

  // Unrecorded checkout report state
  const [noCheckoutSearch, setNoCheckoutSearch] = useState('');
  const [noCheckoutRoleFilter, setNoCheckoutRoleFilter] = useState<'all' | 'teachers' | 'admins'>('all');
  const [noCheckoutViewMode, setNoCheckoutViewMode] = useState<'records' | 'summary'>('records');
  const [noCheckoutScope, setNoCheckoutScope] = useState<'all_unrecorded' | 'explicit_only'>('all_unrecorded');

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

  const filteredRecords = attendanceRecords.filter(r => isInPeriod(r.date));

  // Employee delay aggregates for selected month
  const allEmployeeDelayStats = employees.map(emp => {
    const records = filteredRecords.filter(r => r.employeeId === emp.id);
    const lateRecords = records.filter(r => r.status === 'late' || r.status === 'excused');
    const totalMins = lateRecords.reduce((acc, r) => acc + r.delayMinutes, 0);
    const assignedSlots = timetableSlots.filter(s => s.employeeId === emp.id).length;

    // للوحة التميز: أيام الحضور المنتظم، وهل عليه غياب أو عدم تسجيل انصراف في الفترة
    // لا تُحتسب أيام بتاريخ مستقبلي (سجلات أُدخلت لتاريخ لم يأتِ بعد)
    const todayYmd = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
    const onTimeDays = records.filter(r => r.status === 'on_time' && !(r.delayMinutes > 0) && r.date <= todayYmd).length;
    const hasViolation = records.some(r => r.status === 'absent' || r.status === 'no_checkout' || r.delayMinutes > 0);

    return {
      employee: emp,
      totalLateDays: lateRecords.length,
      totalLateMinutes: totalMins,
      assignedSlots,
      recordsCount: records.length,
      onTimeDays,
      hasViolation,
    };
  });

  // المنضبطون تماماً: موظف نشط، له سجل حضور واحد على الأقل في الفترة،
  // بلا أي تأخير أو غياب أو عدم تسجيل انصراف. مرتبون بعدد أيام الحضور المنتظم ثم بالاسم.
  const compliantEmployees = allEmployeeDelayStats
    .filter(s => s.employee.status !== 'inactive' && s.onTimeDays > 0 && s.totalLateMinutes === 0 && !s.hasViolation)
    .sort((a, b) => b.onTimeDays - a.onTimeDays || (a.employee.name || '').localeCompare(b.employee.name || '', 'ar'));
  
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

  const handleExportDelayReport = () => {
    const rows = employeeDelayStats.map(stat => ({
      'اسم الموظف': stat.employee.name,
      'الرقم الوظيفي': stat.employee.nationalId,
      'التخصص': stat.employee.subject,
      'إجمالي الحصص الإسبوعية': stat.assignedSlots,
      'عدد أيام التأخير': stat.totalLateDays,
      'مجموع دقائق التأخير': stat.totalLateMinutes,
    }));
    exportToCSV(`تقرير_التأخير_${periodFileTag}.csv`, rows);
  };

  const handlePrint = (type: 'delays' | 'no_checkout' = 'delays') => {
    setPrintType(type);
    setIsPrintModalOpen(true);
  };

  const getArabicDayName = (dateStr: string) => {
    try {
      const date = new Date(dateStr + 'T00:00:00');
      const dayEn = date.toLocaleDateString('en-US', { weekday: 'long' });
      return DAY_LABELS[dayEn] || date.toLocaleDateString('ar-SA', { weekday: 'long' });
    } catch {
      return '';
    }
  };

  const isRecordNoCheckout = (r: MorningAttendanceRecord) => {
    if (r.status === 'no_checkout' || r.hasNoCheckout) return true;
    if (noCheckoutScope === 'all_unrecorded') {
      if (r.status !== 'absent' && (!r.departureTime || r.departureTime.trim() === '')) {
        return true;
      }
    }
    return false;
  };

  const allNoCheckoutRecords = useMemo(() => {
    return filteredRecords.filter(isRecordNoCheckout);
  }, [filteredRecords, noCheckoutScope]);

  const filteredNoCheckoutRecords = useMemo(() => {
    return allNoCheckoutRecords.filter(r => {
      const emp = employees.find(e => e.id === r.employeeId);
      const name = emp ? emp.name : r.employeeName;
      const nationalId = emp ? emp.nationalId : '';
      const subject = emp ? emp.subject : '';
      const q = noCheckoutSearch.trim().toLowerCase();
      const matchesSearch = !q || name.toLowerCase().includes(q) ||
                            nationalId.includes(q) ||
                            subject.toLowerCase().includes(q);
      if (!matchesSearch) return false;

      if (noCheckoutRoleFilter === 'teachers') {
        return emp ? isTeacherRole(emp.role) : true;
      }
      if (noCheckoutRoleFilter === 'admins') {
        return emp ? !isTeacherRole(emp.role) : false;
      }
      return true;
    });
  }, [allNoCheckoutRecords, employees, noCheckoutSearch, noCheckoutRoleFilter]);

  const noCheckoutSummaryByEmployee = useMemo(() => {
    const map = new Map<string, {
      employee: Employee;
      count: number;
      dates: string[];
      records: MorningAttendanceRecord[];
    }>();

    filteredNoCheckoutRecords.forEach(r => {
      const emp = employees.find(e => e.id === r.employeeId) || {
        id: r.employeeId,
        nationalId: '-',
        name: r.employeeName,
        role: 'teacher' as const,
        subject: '-',
        phone: '-',
        email: '-',
        maxPeriodsPerWeek: 0,
        status: 'active' as const,
        joinedDate: '',
      };

      if (!map.has(emp.id)) {
        map.set(emp.id, {
          employee: emp,
          count: 0,
          dates: [],
          records: [],
        });
      }
      const entry = map.get(emp.id)!;
      entry.count += 1;
      if (!entry.dates.includes(r.date)) {
        entry.dates.push(r.date);
      }
      entry.records.push(r);
    });

    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredNoCheckoutRecords, employees]);

  const totalAttendances = filteredRecords.filter(r => r.status !== 'absent').length;
  const noCheckoutComplianceRate = totalAttendances > 0 
    ? Math.max(0, Math.round(((totalAttendances - allNoCheckoutRecords.length) / totalAttendances) * 100))
    : 100;

  const handleExportNoCheckoutReport = () => {
    const rows = filteredNoCheckoutRecords.map((r, index) => {
      const emp = employees.find(e => e.id === r.employeeId);
      return {
        'م': index + 1,
        'اسم الموظف': emp ? emp.name : r.employeeName,
        'السجل المدني / الرقم الوظيفي': emp ? emp.nationalId : '-',
        'المسمى الوظيفي': emp ? ROLE_LABELS[emp.role] : '-',
        'التخصص / المادة': emp ? emp.subject : '-',
        'تاريخ اليوم': r.date,
        'اليوم': getArabicDayName(r.date),
        'وقت الحضور الفعلي': r.arrivalTime,
        'حالة الانصراف': 'لم يسجل انصراف',
        'ملاحظات وتفاصيل': r.reasonDetails || 'عدم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام الرسمي',
      };
    });
    exportToCSV(`تقرير_عدم_تسجيل_الانصراف_${periodFileTag}.csv`, rows);
  };

  // اختيار فترة التقرير: شهر كامل أو من تاريخ إلى تاريخ (هجري أو ميلادي)
  const renderPeriodPicker = () => {
    const tabCls = (active: boolean) =>
      `px-2 py-0.5 font-bold transition-colors ${active ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-emerald-50 dark:hover:bg-slate-700'}`;
    return (
      <div className="flex flex-wrap items-center gap-2 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
        <span className="font-bold text-slate-700 dark:text-slate-300">فترة التقرير:</span>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[11px]">
          <button type="button" onClick={() => setPeriodMode('month')} className={tabCls(periodMode === 'month')}>شهر</button>
          <button type="button" onClick={() => setPeriodMode('range')} className={tabCls(periodMode === 'range')}>من - إلى</button>
        </div>
        {periodMode === 'month' ? (
          <input
            type="month"
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            className="bg-transparent font-bold text-emerald-800 dark:text-emerald-400 focus:outline-none"
          />
        ) : (
          <>
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-[10px]">
              <button type="button" onClick={() => setRangeCalendar('hijri')} className={tabCls(rangeCalendar === 'hijri')}>هجري</button>
              <button type="button" onClick={() => setRangeCalendar('gregorian')} className={tabCls(rangeCalendar === 'gregorian')}>ميلادي</button>
            </div>
            <span className="font-bold text-slate-600 dark:text-slate-400">من</span>
            <DualDateInput compact hideToggle hideEquivalent calendar={rangeCalendar} value={rangeFrom} onChange={setRangeFrom} />
            <span className="font-bold text-slate-600 dark:text-slate-400">إلى</span>
            <DualDateInput compact hideToggle hideEquivalent calendar={rangeCalendar} value={rangeTo} onChange={setRangeTo} />
          </>
        )}
      </div>
    );
  };

  // Render individual widget component based on ID
  const renderWidgetContent = (widgetId: string) => {
    switch (widgetId) {
      case 'stats_overview':
        return (
          <div key="stats_overview" className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي الكادر والمنسوبين</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{employees.length} موظف</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي الحصص المسندة</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{timetableSlots.length} حصة</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">تأخيرات هذا الشهر</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{filteredRecords.length} حالة</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">الموظفون المنضبطون تماماً</p>
                <h3 className="text-lg font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">{compliantEmployees.length} موظف</h3>
              </div>
            </div>
          </div>
        );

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
                .filter(e => isTeacherRole(e.role))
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
                <span>تقرير التأخير الصباحي التراكمي ({periodTitle})</span>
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
                    <th className="p-3 text-center">إصدار إشعار</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employeeDelayStats
                  .filter(stat => {
                    if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                    if (delayFilter === 'warning') return stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420;
                    if (delayFilter === 'within_limit') return stat.totalLateMinutes < 180;
                    return true;
                  })
                  .filter(stat => matchesDelaySearch(stat.employee))
                  .map(stat => {
                    const isCritical = stat.totalLateMinutes >= 420; // 7 hours: حسم
                    const isWarning = stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420; // 3 hours: لفت نظر
                    return (
                    <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50 dark:bg-rose-900/20' : isWarning ? 'bg-amber-50/60 dark:bg-amber-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                      <td className={`p-3 font-bold ${isCritical ? 'text-rose-900 dark:text-rose-300' : isWarning ? 'text-amber-900 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'}`}>{stat.employee.name}</td>
                      <td className={`p-3 ${isCritical ? 'text-rose-700 dark:text-rose-400' : isWarning ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
                        {ROLE_LABELS[stat.employee.role]} • {stat.employee.subject}
                      </td>
                      <td className={`p-3 font-bold font-mono ${isCritical ? 'text-rose-800 dark:text-rose-300' : isWarning ? 'text-amber-800 dark:text-amber-300' : 'text-slate-800 dark:text-slate-200'}`}>
                        {stat.totalLateDays} يوم
                      </td>
                      <td className={`p-3 font-bold font-mono ${isCritical ? 'text-rose-700 dark:text-rose-400' : isWarning ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                        {formatMinutes(stat.totalLateMinutes)}
                      </td>
                      <td className="p-3">
                        {isCritical ? (
                          <span className="bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <AlertCircle className="w-3 h-3" />
                            تجاوز 7 ساعات (حسم)
                          </span>
                        ) : isWarning ? (
                          <span className="bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <AlertTriangle className="w-3 h-3" />
                            تجاوز 3 ساعات (لفت نظر)
                          </span>
                        ) : stat.totalLateMinutes === 0 ? (
                          <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <Award className="w-3 h-3" />
                            منضبط تماماً
                          </span>
                        ) : (
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full text-[10px] font-bold w-fit block">
                            دون 3 ساعات (ضمن المسموح)
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        {stat.totalLateMinutes >= 180 ? (
                          <button
                            onClick={() => openFormalNotice(stat.employee.id, isCritical ? 'deduction' : 'warning')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition-colors ${
                              isCritical 
                                ? 'bg-rose-100 hover:bg-rose-200 text-rose-800 dark:bg-rose-900/50 dark:hover:bg-rose-900/80 dark:text-rose-200' 
                                : 'bg-amber-100 hover:bg-amber-200 text-amber-800 dark:bg-amber-900/50 dark:hover:bg-amber-900/80 dark:text-amber-200'
                            }`}
                            title={isCritical ? "إصدار إشعار حسم رسمي جاهز" : "إصدار لفت نظر رسمي جاهز"}
                          >
                            <FileText className="w-3 h-3" />
                            <span>{isCritical ? 'إشعار حسم' : 'لفت نظر'}</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => openFormalNotice(stat.employee.id, 'warning')}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="إصدار خطاب إشعار لفت نظر"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'no_checkout_summary':
        return (
          <div key="no_checkout_summary" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="p-4 sm:p-5 bg-emerald-50/50 dark:bg-emerald-950/20 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
                  <LogOut className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                      تقرير عدم تسجيل انصراف ({periodTitle})
                    </h3>
                    {allNoCheckoutRecords.length > 0 && (
                      <span className="bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                        {allNoCheckoutRecords.length} حالة
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    رصد الحالات والموظفين الذين لم يوثقوا وقت الانصراف بنهاية الدوام
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setActiveTab('no_checkout_report')}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors shadow-2xs flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-white" />
                  <span>فتح التقرير الكامل</span>
                </button>
                {allNoCheckoutRecords.length > 0 && (
                  <button
                    onClick={handleExportNoCheckoutReport}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>تصدير</span>
                  </button>
                )}
              </div>
            </div>

            {/* Quick Metrics in Widget */}
            <div className="p-4 grid grid-cols-3 gap-3 border-b border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900">
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/60 dark:border-slate-800 text-center">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">إجمالي الحالات</span>
                <span className="text-base font-black font-mono text-slate-900 dark:text-slate-100">{allNoCheckoutRecords.length} حالة</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/60 dark:border-slate-800 text-center">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">الموظفون المتأثرون</span>
                <span className="text-base font-black font-mono text-slate-800 dark:text-slate-200">{noCheckoutSummaryByEmployee.length} موظف</span>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200/60 dark:border-slate-800 text-center">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block font-medium">نسبة التزام الانصراف</span>
                <span className="text-base font-black font-mono text-emerald-600 dark:text-emerald-400">{noCheckoutComplianceRate}%</span>
              </div>
            </div>

            {allNoCheckoutRecords.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-800">
                      <th className="p-3">الموظف</th>
                      <th className="p-3">المسمى والتخصص</th>
                      <th className="p-3">تاريخ الحالة</th>
                      <th className="p-3">وقت الحضور</th>
                      <th className="p-3">حالة الانصراف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {allNoCheckoutRecords.slice(0, 5).map(r => {
                      const emp = employees.find(e => e.id === r.employeeId);
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="p-3 font-bold text-slate-900 dark:text-slate-100">{emp ? emp.name : r.employeeName}</td>
                          <td className="p-3 text-slate-600 dark:text-slate-400">
                            {emp ? ROLE_LABELS[emp.role] : '-'} {emp?.subject ? `• ${emp.subject}` : ''}
                          </td>
                          <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                            {r.date} ({getArabicDayName(r.date)})
                          </td>
                          <td className="p-3 font-mono font-bold text-slate-800 dark:text-slate-200">{r.arrivalTime || '-'}</td>
                          <td className="p-3">
                            <span className="bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 border border-emerald-200 dark:border-emerald-800">
                              <LogOut className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              لم يسجل انصراف
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {allNoCheckoutRecords.length > 5 && (
                  <div className="p-2.5 text-center bg-slate-50/50 dark:bg-slate-950 border-t border-slate-100 dark:border-slate-800">
                    <button
                      onClick={() => setActiveTab('no_checkout_report')}
                      className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      عرض بقية الحالات ({allNoCheckoutRecords.length - 5} حالات إضافية) ←
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 text-center text-slate-400 dark:text-slate-500 text-xs">
                🎉 لا توجد أي حالات عدم تسجيل انصراف مسجلة لهذا الشهر. جميع الموظفين ملتزمون بتسجيل الانصراف.
              </div>
            )}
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
          <div key="honors_card" className="bg-gradient-to-l from-amber-50/80 via-white to-white dark:from-amber-950/20 dark:via-slate-900 dark:to-slate-900 print:bg-none print:bg-white text-slate-900 dark:text-slate-100 p-6 rounded-2xl border border-amber-200/70 dark:border-amber-900/40 print:border-slate-300 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-amber-200/60 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">لوحة التميز والانضباط الصباحي</h3>
              </div>
              <span className="text-[11px] bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700 font-semibold">
                {periodTitle}
              </span>
            </div>

            {compliantEmployees.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 pt-1">
                {compliantEmployees.slice(0, 6).map(stat => (
                  <div key={stat.employee.id} className="bg-white dark:bg-slate-800/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 border border-amber-200 dark:border-amber-900 flex items-center justify-center shrink-0">
                      <Award className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{stat.employee.name}</h4>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{stat.employee.subject || ROLE_LABELS[stat.employee.role]}</p>
                    </div>
                    <span className="shrink-0 text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 px-2 py-0.5 rounded-full whitespace-nowrap">
                      {stat.onTimeDays} {stat.onTimeDays === 1 ? 'يوم' : stat.onTimeDays === 2 ? 'يومان' : stat.onTimeDays <= 10 ? 'أيام' : 'يوماً'} منتظم
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">لا يوجد موظفون منضبطون تماماً في هذه الفترة (أو لا توجد سجلات حضور كافية).</p>
            )}
            {compliantEmployees.length > 6 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                و {compliantEmployees.length - 6} موظفاً منضبطاً آخر في هذه الفترة (إجمالي المنضبطين تماماً: {compliantEmployees.length}).
              </p>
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
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all ${
            activeTab === 'dashboard'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          لوحة الإحصائيات الشاملة
        </button>
        <button
          onClick={() => setActiveTab('monthly_report')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'monthly_report'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>إصدار تقرير التأخير الشهري (PDF)</span>
        </button>
        <button
          id="tab-no-checkout-report"
          onClick={() => setActiveTab('no_checkout_report')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'no_checkout_report'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <LogOut className="w-4 h-4" />
          <span>تقرير عدم تسجيل انصراف</span>
          {allNoCheckoutRecords.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              activeTab === 'no_checkout_report'
                ? 'bg-emerald-800 text-white'
                : 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
            }`}>
              {allNoCheckoutRecords.length}
            </span>
          )}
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
          {renderPeriodPicker()}

          <button
            onClick={() => openFormalNotice()}
            className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
            title="إصدار خطاب لفت نظر رسمي أو إشعار حسم جاهز للطباعة"
          >
            <AlertTriangle className="w-4 h-4 text-white" />
            <span>إصدار لفت نظر جاهز</span>
          </button>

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
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-colors"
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
              <div className="p-5 bg-gradient-to-l from-emerald-800 to-emerald-950 text-white flex items-center justify-between border-b border-emerald-900 shrink-0">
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

      {activeTab === 'monthly_report' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden animate-fade-in">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">تقرير التأخير الشهري المفصل</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">يستعرض دقائق التأخير والموظفين المتجاوزين لـ 7 ساعات.</p>
            </div>
            <div className="flex items-center gap-3">
              {renderPeriodPicker()}
              <button
                onClick={() => openFormalNotice()}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-colors shadow-sm"
                title="إصدار خطاب لفت نظر رسمي أو إشعار حسم جاهز للطباعة"
              >
                <AlertTriangle className="w-4 h-4" />
                <span>إصدار خطاب لفت نظر جاهز</span>
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-colors shadow-sm"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة أو حفظ كـ PDF</span>
              </button>
            </div>

          </div>
          <div className="bg-slate-50 dark:bg-slate-950 p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                تصفية النتائج:
              </span>
              <div className="flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg p-1">
                <button
                  onClick={() => setDelayFilter('all')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'all' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  الكل
                </button>
                <button
                  onClick={() => setDelayFilter('critical')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'critical' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  تجاوز 7 ساعات (حسم)
                </button>
                <button
                  onClick={() => setDelayFilter('warning')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'warning' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  تجاوز 3 ساعات (لفت نظر)
                </button>
                <button
                  onClick={() => setDelayFilter('within_limit')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'within_limit' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  ضمن الحد (دون 3 س)
                </button>
              </div>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={delaySearch}
                onChange={e => setDelaySearch(e.target.value)}
                placeholder="بحث باسم الموظف..."
                className="w-full pr-9 pl-8 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:text-slate-100"
              />
              {delaySearch && (
                <button
                  type="button"
                  onClick={() => setDelaySearch('')}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700"
                  title="مسح البحث"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {delaySearchNorm && (
                <p className="mt-1 text-[11px] font-bold text-slate-500">
                  {(() => {
                    const n = employeeDelayStats.filter(stat => matchesDelaySearch(stat.employee) && (
                      delayFilter === 'critical' ? stat.totalLateMinutes >= 420
                      : delayFilter === 'warning' ? stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420
                      : delayFilter === 'within_limit' ? stat.totalLateMinutes < 180
                      : true
                    )).length;
                    return n === 0 ? 'لا يوجد موظف بهذا الاسم في التقرير' : `عدد النتائج: ${n}`;
                  })()}
                </p>
              )}
            </div>
            {delayFilter !== 'all' && (
              <span className="text-[11px] font-bold text-slate-400 bg-white dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700">
                {delayFilter === 'critical' 
                  ? `عدد المستحقين للحسم (7 ساعات فأكثر): ${employeeDelayStats.filter(s => s.totalLateMinutes >= 420).length} موظف`
                  : delayFilter === 'warning'
                  ? `عدد المستحقين للفت النظر (3 إلى 7 ساعات): ${employeeDelayStats.filter(s => s.totalLateMinutes >= 180 && s.totalLateMinutes < 420).length} موظف`
                  : `عدد الملتزمين ضمن الحد (دون 3 ساعات): ${employeeDelayStats.filter(s => s.totalLateMinutes < 180).length} موظف`}
              </span>
            )}
          </div>
          
          <div className="p-0 overflow-x-auto">

            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 font-extrabold text-slate-800 dark:text-slate-200">
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700">م</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700">اسم الموظف</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700">التخصص / المسمى</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700 text-center">أيام التأخير</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700 text-center">مجموع الدقائق</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700 text-center">حالة الانضباط</th>
                  <th className="p-4 border-b border-slate-200 dark:border-slate-700 text-center">إصدار إشعار</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {employeeDelayStats
                  .filter(stat => {
                    if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                    if (delayFilter === 'warning') return stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420;
                    if (delayFilter === 'within_limit') return stat.totalLateMinutes < 180;
                    return true;
                  })
                  .filter(stat => matchesDelaySearch(stat.employee))
                  .map((stat, index) => {
                  const isCritical = stat.totalLateMinutes >= 420; // 7 hours: حسم
                  const isWarning = stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420; // 3 hours: لفت نظر
                  return (
                    <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50 dark:bg-rose-900/20' : isWarning ? 'bg-amber-50/60 dark:bg-amber-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                      <td className="p-4 text-slate-500 dark:text-slate-400 font-mono font-bold text-center w-12">{index + 1}</td>
                      <td className={`p-4 font-bold ${isCritical ? 'text-rose-900 dark:text-rose-300' : isWarning ? 'text-amber-900 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'}`}>
                        {stat.employee.name}
                      </td>
                      <td className={`p-4 ${isCritical ? 'text-rose-700 dark:text-rose-400' : isWarning ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
                        {ROLE_LABELS[stat.employee.role]} • {stat.employee.subject}
                      </td>
                      <td className={`p-4 text-center font-bold font-mono ${isCritical ? 'text-rose-800 dark:text-rose-300' : isWarning ? 'text-amber-800 dark:text-amber-300' : 'text-slate-800 dark:text-slate-200'}`}>
                        {stat.totalLateDays} يوم
                      </td>
                      <td className={`p-4 text-center font-bold font-mono ${isCritical ? 'text-rose-700 dark:text-rose-400' : isWarning ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                        {formatMinutes(stat.totalLateMinutes)}
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex justify-center">
                          {isCritical ? (
                            <span className="bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <AlertCircle className="w-3.5 h-3.5" />
                              تجاوز 7 ساعات (حسم)
                            </span>
                          ) : isWarning ? (
                            <span className="bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              تجاوز 3 ساعات (لفت نظر)
                            </span>
                          ) : stat.totalLateMinutes === 0 ? (
                            <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <Award className="w-3.5 h-3.5" />
                              منضبط تماماً
                            </span>
                          ) : (
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 w-fit">
                              <CheckCircle className="w-3.5 h-3.5 text-slate-400" />
                              دون 3 ساعات (ضمن المسموح)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-4 text-center">
                        {stat.totalLateMinutes >= 180 ? (
                          <button
                            onClick={() => openFormalNotice(stat.employee.id, isCritical ? 'deduction' : 'warning')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-xs ${
                              isCritical 
                                ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-900/20' 
                                : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-900/20'
                            }`}
                            title={isCritical ? "إصدار إشعار حسم رسمي جاهز" : "إصدار خطاب لفت نظر جاهز"}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{isCritical ? 'إشعار حسم' : 'لفت نظر'}</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => openFormalNotice(stat.employee.id, 'warning')}
                            className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors inline-flex items-center gap-1"
                            title="إصدار خطاب إشعار لفت نظر"
                          >
                            <FileText className="w-4 h-4" />
                            <span className="text-[11px] font-bold">إصدار</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'no_checkout_report' && (
        <div className="space-y-6 animate-fade-in">
          {/* Main Card Header */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <LogOut className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                    تقرير عدم تسجيل انصراف الكادر التعليمي والإداري
                  </h2>
                  {filteredNoCheckoutRecords.length > 0 && (
                    <span className="bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                      {filteredNoCheckoutRecords.length} حالة
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  رصد وتوثيق حالات عدم إثبات الانصراف بنهاية الدوام ومتابعة التكرار وإصدار التقارير الرسمية المعتمدة.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 self-stretch sm:self-auto justify-end">
              {renderPeriodPicker()}

              <button
                onClick={handleExportNoCheckoutReport}
                disabled={filteredNoCheckoutRecords.length === 0}
                className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700 transition-colors flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>تصدير Excel / CSV</span>
              </button>

              <button
                onClick={() => handlePrint('no_checkout')}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              >
                <Printer className="w-4 h-4 text-white" />
                <span>طباعة أو حفظ كـ PDF</span>
              </button>

              <button
                onClick={() => openFormalNotice(undefined, 'no_checkout')}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="إصدار خطاب لفت نظر وزاري رسمي لعدم تسجيل الانصراف"
              >
                <FileText className="w-4 h-4 text-white" />
                <span>إصدار لفت نظر عدم انصراف</span>
              </button>
            </div>
          </div>

          {/* 4 Stat Metric Cards - Unified Emerald Palette */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <LogOut className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي حالات عدم الانصراف</p>
                <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                  {allNoCheckoutRecords.length} <span className="text-xs font-bold text-slate-500">حالة</span>
                </h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <Users className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">الموظفون المتأثرون</p>
                <h3 className="text-xl font-black text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                  {noCheckoutSummaryByEmployee.length} <span className="text-xs font-bold text-slate-500">من {employees.length}</span>
                </h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">نسبة الالتزام بالانصراف</p>
                <h3 className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
                  {noCheckoutComplianceRate}%
                </h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                <AlertTriangle className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">أعلى تكرار للحالات</p>
                <h3 className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate max-w-[130px] mt-0.5">
                  {noCheckoutSummaryByEmployee.length > 0
                    ? `${noCheckoutSummaryByEmployee[0].employee.name} (${noCheckoutSummaryByEmployee[0].count} مرات)`
                    : 'لا يوجد تكرار'}
                </h3>
              </div>
            </div>
          </div>

          {/* Filters and View Controls Toolbar */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              {/* Search */}
              <div className="relative flex-1 md:w-64">
                <Search className="w-4 h-4 text-emerald-600 dark:text-emerald-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="بحث بالاسم أو السجل أو التخصص..."
                  value={noCheckoutSearch}
                  onChange={e => setNoCheckoutSearch(e.target.value)}
                  className="w-full pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                {noCheckoutSearch && (
                  <button
                    onClick={() => setNoCheckoutSearch('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Role filter */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                <button
                  onClick={() => setNoCheckoutRoleFilter('all')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutRoleFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  الكل
                </button>
                <button
                  onClick={() => setNoCheckoutRoleFilter('teachers')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutRoleFilter === 'teachers'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  المعلمين
                </button>
                <button
                  onClick={() => setNoCheckoutRoleFilter('admins')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    noCheckoutRoleFilter === 'admins'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  الإداريين
                </button>
              </div>

              {/* Scope filter */}
              <div className="flex items-center gap-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold">
                <Filter className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-slate-500">النطاق:</span>
                <select
                  value={noCheckoutScope}
                  onChange={e => setNoCheckoutScope(e.target.value as any)}
                  className="bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="all_unrecorded">كافة السجلات دون وقت انصراف</option>
                  <option value="explicit_only">المحددة صراحة كـ (عدم تسجيل انصراف)</option>
                </select>
              </div>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold self-end md:self-auto">
              <button
                onClick={() => setNoCheckoutViewMode('records')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                  noCheckoutViewMode === 'records'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>سجل الحالات بالتفصيل</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-black/20 rounded-full font-mono">
                  {filteredNoCheckoutRecords.length}
                </span>
              </button>
              <button
                onClick={() => setNoCheckoutViewMode('summary')}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                  noCheckoutViewMode === 'summary'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span>ملخص تكرار الحالات بالموظف</span>
                <span className="text-[10px] px-1.5 py-0.2 bg-black/20 rounded-full font-mono">
                  {noCheckoutSummaryByEmployee.length}
                </span>
              </button>
            </div>
          </div>

          {/* Table Display */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
            {noCheckoutViewMode === 'records' ? (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-800">
                      <th className="p-4 text-center w-12">م</th>
                      <th className="p-4">اسم الموظف</th>
                      <th className="p-4">السجل المدني</th>
                      <th className="p-4">المسمى والتخصص</th>
                      <th className="p-4">تاريخ الحالة واليوم</th>
                      <th className="p-4 text-center">وقت الحضور الفعلي</th>
                      <th className="p-4 text-center">حالة الانصراف</th>
                      <th className="p-4">البيان والملاحظات</th>
                      <th className="p-4 text-center">إشعار رسمي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {filteredNoCheckoutRecords.map((record, index) => {
                      const emp = employees.find(e => e.id === record.employeeId);
                      return (
                        <tr key={record.id || index} className="hover:bg-purple-50/30 dark:hover:bg-purple-950/20 transition-colors">
                          <td className="p-4 text-slate-400 dark:text-slate-500 font-mono font-bold text-center">{index + 1}</td>
                          <td className="p-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{emp ? emp.name : record.employeeName}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{emp ? emp.phone : ''}</div>
                          </td>
                          <td className="p-4 font-mono font-semibold text-slate-600 dark:text-slate-400">
                            {emp ? emp.nationalId : '-'}
                          </td>
                          <td className="p-4 text-slate-700 dark:text-slate-300">
                            <span className="font-semibold">{emp ? ROLE_LABELS[emp.role] : '-'}</span>
                            {emp?.subject && <span className="text-slate-400 text-[11px] block">{emp.subject}</span>}
                          </td>
                          <td className="p-4 font-mono">
                            <div className="font-bold text-slate-800 dark:text-slate-200">{record.date}</div>
                            <div className="text-[11px] text-purple-700 dark:text-purple-300 font-sans font-semibold">
                              {getArabicDayName(record.date)}
                            </div>
                          </td>
                          <td className="p-4 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                            {record.arrivalTime || '-'}
                          </td>
                          <td className="p-4 text-center">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-extrabold bg-purple-100 dark:bg-purple-950/80 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                              <LogOut className="w-3.5 h-3.5" />
                              لم يسجل انصراف
                            </span>
                          </td>
                          <td className="p-4 text-slate-600 dark:text-slate-400 text-xs">
                            {record.reasonDetails || (
                              <span className="text-slate-400 italic">
                                لم يُسجل وقت الانصراف بنهاية الدوام الرسمي للمدرسة
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            <button
                              onClick={() => openFormalNotice(emp ? emp.id : record.employeeId, 'no_checkout', record.date)}
                              className="px-3 py-1.5 bg-purple-100 hover:bg-purple-200 dark:bg-purple-950/80 dark:hover:bg-purple-900 text-purple-800 dark:text-purple-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs border border-purple-200/80 dark:border-purple-800 cursor-pointer"
                              title="إصدار خطاب لفت نظر وزاري معتمد لهذه الحالة"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>لفت نظر</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Summary by Employee Mode */
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 font-extrabold border-b border-slate-200 dark:border-slate-800">
                      <th className="p-4 text-center w-12">م</th>
                      <th className="p-4">اسم الموظف</th>
                      <th className="p-4">السجل المدني</th>
                      <th className="p-4">المسمى والتخصص</th>
                      <th className="p-4 text-center">عدد مرات عدم تسجيل الانصراف</th>
                      <th className="p-4">تواريخ الحالات خلال الشهر</th>
                      <th className="p-4 text-center">الإجراء الإداري المقترح</th>
                      <th className="p-4 text-center">إصدار الخطاب</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {noCheckoutSummaryByEmployee.map((item, index) => {
                      const isHighRepeat = item.count >= 3;
                      const isMediumRepeat = item.count === 2;
                      return (
                        <tr key={item.employee.id} className={`transition-colors ${isHighRepeat ? 'bg-rose-50/40 dark:bg-rose-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                          <td className="p-4 text-slate-400 dark:text-slate-500 font-mono font-bold text-center">{index + 1}</td>
                          <td className="p-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{item.employee.name}</div>
                            <div className="text-[10px] text-slate-400 font-mono">{item.employee.phone}</div>
                          </td>
                          <td className="p-4 font-mono font-semibold text-slate-600 dark:text-slate-400">
                            {item.employee.nationalId}
                          </td>
                          <td className="p-4 text-slate-700 dark:text-slate-300">
                            <span className="font-semibold">{ROLE_LABELS[item.employee.role]}</span>
                            {item.employee.subject && <span className="text-slate-400 text-[11px] block">{item.employee.subject}</span>}
                          </td>
                          <td className="p-4 text-center font-mono">
                            <span className={`inline-block px-3 py-1.5 rounded-xl font-black text-sm ${
                              isHighRepeat
                                ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                                : isMediumRepeat
                                ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800'
                                : 'bg-purple-100 dark:bg-purple-900/60 text-purple-800 dark:text-purple-200'
                            }`}>
                              {item.count} {item.count === 1 ? 'مرة' : item.count === 2 ? 'مرتان' : 'مرات'}
                            </span>
                          </td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-1 max-w-md">
                              {item.dates.map(d => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-md font-mono text-[11px] border border-slate-200/80 dark:border-slate-700"
                                >
                                  {d}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-4 text-center">
                            {isHighRepeat ? (
                              <span className="px-3 py-1.5 bg-rose-200 dark:bg-rose-900/80 text-rose-900 dark:text-rose-100 font-extrabold rounded-lg text-[10px] inline-flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                مساءلة نظامية وتنبيه كتابي
                              </span>
                            ) : isMediumRepeat ? (
                              <span className="px-3 py-1.5 bg-amber-200 dark:bg-amber-900/80 text-amber-900 dark:text-amber-100 font-extrabold rounded-lg text-[10px] inline-flex items-center gap-1">
                                <AlertCircle className="w-3.5 h-3.5" />
                                إشعار بالانضباط وتأكيد البصمة
                              </span>
                            ) : (
                              <span className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-lg text-[10px] inline-flex items-center gap-1">
                                <CheckCircle className="w-3.5 h-3.5 text-slate-400" />
                                تنبيه شفهي / متابعة اعتيادية
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            <button
                              onClick={() => openFormalNotice(item.employee.id, 'no_checkout')}
                              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
                              title="إصدار خطاب لفت نظر رسمي للموظف لعدم تسجيل الانصراف"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>إصدار خطاب</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {filteredNoCheckoutRecords.length === 0 && (
              <div className="p-12 text-center">
                <div className="w-16 h-16 rounded-full bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 mx-auto flex items-center justify-center mb-3">
                  <CheckCircle className="w-8 h-8" />
                </div>
                <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-200">
                  لا توجد حالات عدم تسجيل انصراف مسجلة
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                  جميع الموظفين وثقوا أوقات انصرافهم في ({periodTitle}) وفق معايير التصفية المحددة.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title={printType === 'no_checkout' ? "تقرير عدم تسجيل انصراف الكادر التعليمي والإداري" : "التقرير الإحصائي الشامل للجاهزية والانضباط"}
        subtitle={`سجل ${periodTitle}`}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-8 print-content">
          {printType === 'no_checkout' ? (
            <>
              {/* Summary Overview */}
              <div className="grid grid-cols-3 gap-6 mb-8">
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                  <div className="text-slate-600 text-xs font-bold mb-2">إجمالي الكادر المدرسي</div>
                  <div className="text-2xl font-black text-slate-900">{employees.length} موظفاً</div>
                </div>
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                  <div className="text-slate-600 text-xs font-bold mb-2">حالات عدم تسجيل الانصراف</div>
                  <div className="text-2xl font-black text-purple-800">{filteredNoCheckoutRecords.length} حالة</div>
                </div>
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                  <div className="text-slate-600 text-xs font-bold mb-2">نسبة الالتزام بالانصراف</div>
                  <div className="text-2xl font-black text-emerald-700">{noCheckoutComplianceRate}%</div>
                </div>
              </div>

              <div className="space-y-4 pt-4">
                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-3 border-b-2 border-purple-800 pb-2">
                  <span className="w-7 h-7 rounded-lg bg-purple-900 text-white flex items-center justify-center text-sm shadow-sm">1</span>
                  <span>كشف تفصيلي بحالات عدم إثبات الانصراف ({periodTitle})</span>
                </h3>
                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 font-extrabold text-slate-800">
                        <th className="p-3 border-b border-slate-300 text-center w-10">م</th>
                        <th className="p-3 border-b border-slate-300">اسم الموظف</th>
                        <th className="p-3 border-b border-slate-300">السجل المدني</th>
                        <th className="p-3 border-b border-slate-300">المسمى والتخصص</th>
                        <th className="p-3 border-b border-slate-300">تاريخ الحالة واليوم</th>
                        <th className="p-3 border-b border-slate-300 text-center">وقت الحضور</th>
                        <th className="p-3 border-b border-slate-300 text-center">حالة الانصراف</th>
                        <th className="p-3 border-b border-slate-300">الملاحظات والإجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredNoCheckoutRecords.map((r, index) => {
                        const emp = employees.find(e => e.id === r.employeeId);
                        return (
                          <tr key={r.id || index} className="hover:bg-slate-50/50">
                            <td className="p-3 text-center font-mono font-bold text-slate-600">{index + 1}</td>
                            <td className="p-3 font-bold text-slate-900">{emp ? emp.name : r.employeeName}</td>
                            <td className="p-3 font-mono font-semibold text-slate-700">{emp ? emp.nationalId : '-'}</td>
                            <td className="p-3 text-slate-700">{emp ? ROLE_LABELS[emp.role] : '-'} {emp?.subject ? `• ${emp.subject}` : ''}</td>
                            <td className="p-3 font-mono text-slate-800">{r.date} ({getArabicDayName(r.date)})</td>
                            <td className="p-3 text-center font-mono font-bold text-slate-800">{r.arrivalTime || '-'}</td>
                            <td className="p-3 text-center font-bold text-purple-900">لم يسجل انصراف</td>
                            <td className="p-3 text-slate-600">{r.reasonDetails || 'لم يوثق انصرافه بنهاية اليوم الدراسي'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Summary Overview */}
              <div className="grid grid-cols-3 gap-6 mb-8">
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                   <div className="text-slate-600 text-xs font-bold mb-2">إجمالي الكادر المدرسي</div>
                   <div className="text-2xl font-black text-slate-900">{employees.length} موظفاً</div>
                </div>
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                   <div className="text-slate-600 text-xs font-bold mb-2">إجمالي حالات التأخير الشهرية</div>
                   <div className="text-2xl font-black text-rose-700">{totalDelaysCount} حالة</div>
                </div>
                <div className="border border-slate-300 rounded-2xl p-5 text-center bg-slate-50">
                   <div className="text-slate-600 text-xs font-bold mb-2">الموظفون المنضبطون تماماً</div>
                   <div className="text-2xl font-black text-emerald-700">{compliantEmployees.length} موظفاً</div>
                </div>
              </div>

              <div className="space-y-4 pt-4">
                <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-3 border-b-2 border-slate-800 pb-2">
                  <span className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center text-sm shadow-sm">1</span>
                  <span>سجل التأخير الصباحي التراكمي ({periodTitle})</span>
                </h3>
                <div className="rounded-xl border border-slate-300 overflow-hidden">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100/80 font-extrabold text-slate-800">
                        <th className="p-3 border-b border-slate-300">اسم الموظف</th>
                        <th className="p-3 border-b border-slate-300">عدد أيام التأخير</th>
                        <th className="p-3 border-b border-slate-300">مجموع الدقائق</th>
                        <th className="p-3 border-b border-slate-300 text-center">حالة الانضباط (3 س لفت نظر / 7 س حسم)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {employeeDelayStats
                      .filter(stat => {
                        if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                        if (delayFilter === 'warning') return stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420;
                        if (delayFilter === 'within_limit') return stat.totalLateMinutes < 180;
                        return true;
                      })
                      .filter(stat => matchesDelaySearch(stat.employee))
                      .map(stat => {
                        const isCritical = stat.totalLateMinutes >= 420; // 7 hours: حسم
                        const isWarning = stat.totalLateMinutes >= 180 && stat.totalLateMinutes < 420; // 3 hours: لفت نظر
                        return (
                        <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50' : isWarning ? 'bg-amber-50/60' : 'hover:bg-slate-50/50'}`}>
                          <td className={`p-3 font-bold ${isCritical ? 'text-rose-900' : isWarning ? 'text-amber-900' : 'text-slate-900'}`}>{stat.employee.name}</td>
                          <td className={`p-3 font-mono font-semibold ${isCritical ? 'text-rose-800' : isWarning ? 'text-amber-800' : 'text-slate-700'}`}>{stat.totalLateDays} يوم</td>
                          <td className={`p-3 font-mono font-semibold ${isCritical ? 'text-rose-800' : isWarning ? 'text-amber-800' : 'text-slate-700'}`}>{formatMinutes(stat.totalLateMinutes)}</td>
                          <td className="p-3 text-center">
                            {isCritical ? (
                              <span className="px-2.5 py-1 bg-rose-200 text-rose-900 font-extrabold rounded-lg text-[10px]">تجاوز 7 ساعات (حسم)</span>
                            ) : isWarning ? (
                              <span className="px-2.5 py-1 bg-amber-200 text-amber-900 font-extrabold rounded-lg text-[10px]">تجاوز 3 ساعات (لفت نظر)</span>
                            ) : stat.totalLateMinutes === 0 ? (
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-extrabold rounded-lg text-[10px]">منضبط تماماً</span>
                            ) : (
                              <span className="px-2.5 py-1 bg-slate-100 text-slate-800 font-extrabold rounded-lg text-[10px]">دون 3 ساعات (ضمن المسموح)</span>
                            )}
                          </td>
                        </tr>
                      )})}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </PrintPreviewModal>

      {/* Ready-Made Formal Notice Modal */}
      <FormalNoticeModal
        isOpen={isFormalNoticeOpen}
        onClose={() => setIsFormalNoticeOpen(false)}
        employees={employees}
        attendanceRecords={attendanceRecords}
        settings={settings}
        defaultEmployeeId={noticeTargetEmployeeId}
        defaultNoticeType={noticeTargetType}
        defaultRecordDate={noticeTargetDate}
        selectedMonth={selectedMonth}
        periodFrom={periodMode === 'range' ? periodFrom : undefined}
        periodTo={periodMode === 'range' ? periodTo : undefined}
      />
    </div>
  );
};
