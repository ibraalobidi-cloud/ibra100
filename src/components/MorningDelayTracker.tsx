import React, { useState, useEffect } from 'react';
import { 
  Timer, AlertCircle, CheckCheck, UserRoundCheck, CalendarRange, Filter, PlusCircle, 
  FileSpreadsheet, Search, ShieldAlert, Check, X, FileText, Printer, UserRoundX, AlertTriangle, LogOut,
  Sparkles, Clock, Users, CheckSquare, Square, RotateCcw, BarChart3
} from 'lucide-react';
import { MorningAttendanceRecord, Employee, SchoolSettings, DelayReasonCategory, AttendanceStatus, SupervisionDuty } from '../types';
import { REASON_LABELS, STATUS_LABELS, calculateDelayMinutes, formatMinutes, exportToCSV, getDualDateString } from '../utils/helpers';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';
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
  onAddRecord: (record: Omit<MorningAttendanceRecord, 'id'>) => void;
  onUpdateRecord: (record: MorningAttendanceRecord) => void;
  onDeleteRecord: (recordId: string) => void;
  onBatchUpdateRecords?: (records: MorningAttendanceRecord[]) => void;
}

export const MorningDelayTracker: React.FC<MorningDelayTrackerProps> = ({
  attendanceRecords,
  employees,
  settings,
  supervisionDuties,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onBatchUpdateRecords,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [activeTab, setActiveTab] = useState<'gate_entry' | 'history' | 'stats'>('gate_entry');
  const [chartMonth, setChartMonth] = useState<string>(todayStr.substring(0, 7));
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isStatsPrintModalOpen, setIsStatsPrintModalOpen] = useState(false);
  const [isDelayStatsPrintModalOpen, setIsDelayStatsPrintModalOpen] = useState(false);
  const [isNoCheckoutStatsPrintModalOpen, setIsNoCheckoutStatsPrintModalOpen] = useState(false);
  const [statsReportMode, setStatsReportMode] = useState<'delay' | 'no_checkout' | 'combined'>('delay');
  const [copiedStatsNoticeId, setCopiedStatsNoticeId] = useState<string | null>(null);
  const [noticeRecord, setNoticeRecord] = useState<MorningAttendanceRecord | null>(null);

  // Single Entry Form Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingRecord, setEditingRecord] = useState<MorningAttendanceRecord | null>(null);

  const [formData, setFormData] = useState({
    date: todayStr,
    employeeId: employees[0]?.id || '',
    arrivalTime: '07:30',
    departureTime: '',
    status: 'late' as AttendanceStatus,
    reasonCategory: 'traffic' as DelayReasonCategory,
    reasonDetails: '',
    isApproved: true,
  });

  // Calculate stats
  const selectedDateRecords = attendanceRecords.filter(r => r.date === selectedDate);
  const lateTodayCount = selectedDateRecords.filter(r => r.status === 'late' || r.status === 'excused').length;
  const onTimeTodayCount = selectedDateRecords.filter(r => r.status === 'on_time').length;
  const noCheckoutTodayCount = selectedDateRecords.filter(r => r.status === 'no_checkout' || r.hasNoCheckout).length;

  const currentMonth = selectedDate.substring(0, 7); // YYYY-MM
  const monthlyRecords = attendanceRecords.filter(r => r.date.startsWith(currentMonth));
  const monthlyLateMinutes = monthlyRecords.reduce((acc, r) => acc + r.delayMinutes, 0);

  // Auto-Checkout for All State
  const [isAutoCheckoutModalOpen, setIsAutoCheckoutModalOpen] = useState(false);
  const [autoCheckoutTime, setAutoCheckoutTime] = useState(settings.officialCheckoutTime || settings.departureTime || '13:30');
  const [unrecordedCheckoutEmpIds, setUnrecordedCheckoutEmpIds] = useState<string[]>([]);
  const [autoCheckoutSearch, setAutoCheckoutSearch] = useState('');
  const [autoCheckoutRoleFilter, setAutoCheckoutRoleFilter] = useState<'all' | 'teachers' | 'admins' | 'unrecorded'>('all');
  const [autoCheckoutNotification, setAutoCheckoutNotification] = useState<string | null>(null);

  // Sync autoCheckoutTime when settings are updated
  React.useEffect(() => {
    const configuredCheckout = settings.officialCheckoutTime || settings.departureTime;
    if (configuredCheckout) {
      setAutoCheckoutTime(configuredCheckout);
    }
  }, [settings.officialCheckoutTime, settings.departureTime]);

  const handleOpenAutoCheckoutModal = () => {
    // Initialise unrecorded with employees who currently have no_checkout on selectedDate
    const currentUnrecorded = attendanceRecords
      .filter(r => r.date === selectedDate && (r.status === 'no_checkout' || r.hasNoCheckout))
      .map(r => r.employeeId);
    
    setUnrecordedCheckoutEmpIds(currentUnrecorded);
    setAutoCheckoutSearch('');
    setAutoCheckoutRoleFilter('all');
    setAutoCheckoutTime(settings.officialCheckoutTime || settings.departureTime || '13:30');
    setIsAutoCheckoutModalOpen(true);
  };

  const toggleEmployeeNoCheckout = (empId: string) => {
    setUnrecordedCheckoutEmpIds(prev => 
      prev.includes(empId) ? prev.filter(id => id !== empId) : [...prev, empId]
    );
  };

  const handleSelectAllAsCheckedOut = () => {
    setUnrecordedCheckoutEmpIds([]);
  };

  const handleSelectAllAsUnrecorded = () => {
    const presentEmpIds = employees
      .filter(e => {
        if (e.status === 'inactive') return false;
        const rec = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === e.id);
        return rec?.status !== 'absent';
      })
      .map(e => e.id);
    setUnrecordedCheckoutEmpIds(presentEmpIds);
  };

  const handleInvertUnrecordedSelection = () => {
    const presentEmpIds = employees
      .filter(e => {
        if (e.status === 'inactive') return false;
        const rec = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === e.id);
        return rec?.status !== 'absent';
      })
      .map(e => e.id);
    setUnrecordedCheckoutEmpIds(prev => 
      presentEmpIds.filter(id => !prev.includes(id))
    );
  };

  const handleApplyAutoCheckout = () => {
    const recordsToSave: MorningAttendanceRecord[] = [];
    const recordsToAdd: Omit<MorningAttendanceRecord, 'id'>[] = [];

    const activeEmps = employees.filter(e => e.status !== 'inactive');
    let autoCount = 0;
    let noCount = 0;

    activeEmps.forEach(emp => {
      const existing = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === emp.id);

      // If employee is marked absent, leave as absent unless explicitly altered
      if (existing && existing.status === 'absent') {
        return;
      }

      const isUnrecorded = unrecordedCheckoutEmpIds.includes(emp.id);
      const arrivalTime = existing ? existing.arrivalTime : (settings.morningStartTime || '07:15');
      const delayMins = calculateDelayMinutes(arrivalTime, settings.morningStartTime || '07:15');

      if (isUnrecorded) {
        noCount++;
        // Mark as NO CHECKOUT
        const payload: Omit<MorningAttendanceRecord, 'id'> = {
          date: selectedDate,
          employeeId: emp.id,
          employeeName: emp.name,
          arrivalTime: arrivalTime,
          departureTime: '',
          scheduledTime: settings.morningStartTime || '07:15',
          status: 'no_checkout',
          delayMinutes: delayMins > settings.lateGracePeriodMinutes ? delayMins : 0,
          reasonCategory: 'other',
          reasonDetails: existing?.reasonDetails || 'لم يتم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام الرسمي',
          isApproved: false,
          hasNoCheckout: true,
        };

        if (existing) {
          recordsToSave.push({ ...existing, ...payload });
        } else {
          recordsToAdd.push(payload);
        }
      } else {
        autoCount++;
        // Mark as AUTOMATIC CHECKOUT
        const finalStatus: AttendanceStatus = delayMins > settings.lateGracePeriodMinutes ? 'late' : 'on_time';
        const payload: Omit<MorningAttendanceRecord, 'id'> = {
          date: selectedDate,
          employeeId: emp.id,
          employeeName: emp.name,
          arrivalTime: arrivalTime,
          departureTime: autoCheckoutTime,
          scheduledTime: settings.morningStartTime || '07:15',
          status: existing?.status === 'excused' ? 'excused' : finalStatus,
          delayMinutes: delayMins > settings.lateGracePeriodMinutes ? delayMins : 0,
          reasonCategory: existing?.reasonCategory || 'traffic',
          reasonDetails: existing?.status === 'no_checkout' ? '' : (existing?.reasonDetails || ''),
          isApproved: existing?.isApproved ?? true,
          hasNoCheckout: false,
        };

        if (existing) {
          recordsToSave.push({ ...existing, ...payload });
        } else {
          recordsToAdd.push(payload);
        }
      }
    });

    if (onBatchUpdateRecords) {
      const allRecords = [
        ...recordsToSave,
        ...recordsToAdd.map(r => ({
          ...r,
          id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        })),
      ];
      onBatchUpdateRecords(allRecords);
    } else {
      recordsToSave.forEach(r => onUpdateRecord(r));
      recordsToAdd.forEach(r => onAddRecord(r));
    }

    setAutoCheckoutNotification(`تم اعتماد تسجيل الانصراف بنجاح: ${autoCount} موظفاً منصرفاً بوقت (${autoCheckoutTime})، و ${noCount} موظفاً تم قيدهم كـ "لم يسجل انصراف".`);
    setTimeout(() => {
      setAutoCheckoutNotification(null);
    }, 5000);

    setIsAutoCheckoutModalOpen(false);
  };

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

    // Check if record exists for today
    const existing = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === employee.id);

    let finalStatus: AttendanceStatus = status;
    if (status === 'absent' || status === 'no_checkout') {
      finalStatus = status;
    } else {
      finalStatus = delayMins > settings.lateGracePeriodMinutes ? (status === 'on_time' ? 'late' : status) : 'on_time';
    }

    const payload: Omit<MorningAttendanceRecord, 'id'> = {
      date: selectedDate,
      employeeId: employee.id,
      employeeName: employee.name,
      arrivalTime: arrivalTimeStr,
      departureTime: departureTimeStr !== undefined ? departureTimeStr : (existing?.departureTime || ''),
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
  };

  const handleOpenAddModal = () => {
    setEditingRecord(null);
    setFormData({
      date: selectedDate,
      employeeId: employees[0]?.id || '',
      arrivalTime: '07:30',
      departureTime: '',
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
      employeeId: employees[0]?.id || '',
      arrivalTime: settings.morningStartTime || '07:15',
      departureTime: '',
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
      departureTime: record.departureTime || '',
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

    setIsModalOpen(false);
  };

  const handleExportCSV = () => {
    const rows = attendanceRecords.map(r => ({
      'التاريخ': r.date,
      'اسم الموظف': r.employeeName,
      'وقت الدوام المعتمد': r.scheduledTime,
      'وقت الوصول الفعلي': r.arrivalTime,
      'وقت الانصراف': r.departureTime || (r.status === 'no_checkout' ? 'لم يسجل انصراف' : '-'),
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

  const { 
    chartData, 
    allStatsData, 
    delayStatsData,
    delayChartData,
    criticalDelayEmployeesCount,
    noCheckoutStatsData,
    noCheckoutChartData,
    totalDelayDaysMonth, 
    totalNoCheckoutDaysMonth, 
    totalDelayMinutesMonth,
    totalEmployeesWithDelayMonth,
    totalEmployeesWithNoCheckoutMonth
  } = React.useMemo(() => {
    const monthRecords = attendanceRecords.filter(r => r.date.startsWith(chartMonth));
    const stats: Record<string, { employeeId: string; employeeName: string; totalDelay: number; delayCount: number; noCheckoutCount: number; missedDates: string[] }> = {};
    
    monthRecords.forEach(r => {
      if (!stats[r.employeeId]) {
        stats[r.employeeId] = { employeeId: r.employeeId, employeeName: r.employeeName, totalDelay: 0, delayCount: 0, noCheckoutCount: 0, missedDates: [] };
      }
      if (r.delayMinutes > 0) {
        stats[r.employeeId].totalDelay += r.delayMinutes;
        stats[r.employeeId].delayCount += 1;
      }
      if (r.status === 'no_checkout' || r.hasNoCheckout) {
        stats[r.employeeId].noCheckoutCount += 1;
        if (!stats[r.employeeId].missedDates.includes(r.date)) {
          stats[r.employeeId].missedDates.push(r.date);
        }
      }
    });

    const sortedStats = Object.values(stats)
      .filter(s => s.totalDelay > 0 || s.noCheckoutCount > 0)
      .sort((a, b) => b.totalDelay - a.totalDelay || b.noCheckoutCount - a.noCheckoutCount);

    const delayStatsData = Object.values(stats)
      .filter(s => s.delayCount > 0 || s.totalDelay > 0)
      .sort((a, b) => b.totalDelay - a.totalDelay);

    const delayChartData = delayStatsData.slice(0, 10);
    const criticalDelayEmployeesCount = delayStatsData.filter(s => s.totalDelay >= 420).length;

    const noCheckoutStatsData = Object.values(stats)
      .filter(s => s.noCheckoutCount > 0)
      .sort((a, b) => b.noCheckoutCount - a.noCheckoutCount);

    const noCheckoutChartData = noCheckoutStatsData.slice(0, 10);

    const totalDelayDaysMonth = Object.values(stats).reduce((acc, s) => acc + s.delayCount, 0);
    const totalNoCheckoutDaysMonth = Object.values(stats).reduce((acc, s) => acc + s.noCheckoutCount, 0);
    const totalDelayMinutesMonth = Object.values(stats).reduce((acc, s) => acc + s.totalDelay, 0);
    const totalEmployeesWithDelayMonth = delayStatsData.length;
    const totalEmployeesWithNoCheckoutMonth = noCheckoutStatsData.length;

    return {
      allStatsData: sortedStats,
      chartData: sortedStats.slice(0, 10),
      delayStatsData,
      delayChartData,
      criticalDelayEmployeesCount,
      noCheckoutStatsData,
      noCheckoutChartData,
      totalDelayDaysMonth,
      totalNoCheckoutDaysMonth,
      totalDelayMinutesMonth,
      totalEmployeesWithDelayMonth,
      totalEmployeesWithNoCheckoutMonth
    };
  }, [attendanceRecords, chartMonth]);

  // Export handlers for separate reports
  const handleExportDelayStatsCSV = () => {
    const rows = delayStatsData.map((s, idx) => ({
      'م': idx + 1,
      'اسم الموظف': s.employeeName,
      'مجموع أيام التأخير الصباحي': s.delayCount,
      'إجمالي الدقائق': s.totalDelay,
      'إجمالي الساعات': `${Math.floor(s.totalDelay / 60)} س و ${s.totalDelay % 60} د`,
      'تجاوز 7 ساعات': s.totalDelay >= 420 ? 'نعم (تجاوز 7 ساعات)' : 'ضمن الحد',
      'الحالة النظامية': s.totalDelay >= 420 ? 'مساءلة وحسم' : s.totalDelay > 0 ? 'تأخير اعتيادي' : 'منضبط',
    }));
    exportToCSV(`كشف_التأخير_الصباحي_${chartMonth}.csv`, rows);
  };

  const handleExportNoCheckoutStatsCSV = () => {
    const rows = noCheckoutStatsData.map((s, idx) => ({
      'م': idx + 1,
      'اسم الموظف': s.employeeName,
      'مجموع أيام عدم تسجيل الانصراف': s.noCheckoutCount,
      'التواريخ المرصودة': s.missedDates.join('، '),
      'الحالة': 'عدم تسجيل انصراف بنهاية الدوام',
      'الإجراء الإداري': 'توجيه تنبيه ومساءلة إدارية',
    }));
    exportToCSV(`تقرير_عدم_تسجيل_الانصراف_${chartMonth}.csv`, rows);
  };

  const handleExportCombinedStatsCSV = () => {
    const rows = allStatsData.map((s, idx) => ({
      'م': idx + 1,
      'اسم الموظف': s.employeeName,
      'مجموع أيام التأخير': s.delayCount,
      'مجموع أيام عدم تسجيل انصراف': s.noCheckoutCount,
      'إجمالي الدقائق': s.totalDelay,
      'إجمالي الساعات': `${Math.floor(s.totalDelay / 60)} س و ${s.totalDelay % 60} د`,
      'مؤشر 7 ساعات': s.totalDelay >= 420 ? 'تجاوز 7 ساعات' : 'ضمن الحد',
    }));
    exportToCSV(`الكشف_الإحصائي_المقارن_${chartMonth}.csv`, rows);
  };

  const handleCopyNoCheckoutNotice = (employeeName: string, count: number, dates: string[], employeeId: string) => {
    const text = `السلام عليكم ورحمة الله وبركاته، أخي/أختي ${employeeName} المحترم،\nنود إحاطتكم بأنه تم رصد عدم توثيق الانصراف في نظام البصمة خلال شهر ${chartMonth} لعدد (${count}) مرات بالتواريخ: (${dates.join('، ')}).\nنرجو الالتزام بتوثيق الانصراف في نهاية ساعات الدوام الرسمي وفقاً للوائح وزارة التعليم.\nشاكرين ومقدرين حسن تعاونكم وحرصكم.\nإدارة المدرسة`;
    navigator.clipboard.writeText(text);
    setCopiedStatsNoticeId(employeeId);
    setTimeout(() => setCopiedStatsNoticeId(null), 3000);
  };

  const handleCopyDelayNotice = (employeeName: string, count: number, totalMinutes: number, employeeId: string) => {
    const text = `السلام عليكم ورحمة الله وبركاته، أخي/أختي ${employeeName} المحترم،\nنود إحاطتكم بأنه تم رصد تأخير صباحي خلال شهر ${chartMonth} لعدد (${count}) مرات بإجمالي (${totalMinutes}) دقيقة (${Math.floor(totalMinutes / 60)} ساعة و ${totalMinutes % 60} دقيقة).\nنرجو الحرص على الحضور المبكر قبل بداية الطابور الصباحي لضمان الانضباط المدرسي.\nشاكرين تعاونكم.\nإدارة المدرسة`;
    navigator.clipboard.writeText(text);
    setCopiedStatsNoticeId(employeeId);
    setTimeout(() => setCopiedStatsNoticeId(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats Overview */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-[12px] leading-[20px] font-bold text-slate-900 flex items-center gap-2">
              سجل ومتابعة الحضور والتأخير والانصراف
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              توثيق وقت الحضور الفعلي والانصراف، تسجيل حالات عدم تسجيل الانصراف، واحتساب دقائق التأخير والغياب.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
              <CalendarRange className="w-4 h-4 text-emerald-600" />
              <span className="font-bold text-slate-700">تاريخ التسجيل:</span>
              <input
                type="date"
                value={selectedDate}
                onChange={e => setSelectedDate(e.target.value)}
                className="bg-transparent font-bold text-emerald-800 focus:outline-none"
              />
            </div>

            <button
              onClick={handleExportCSV}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-xs flex items-center gap-2 transition-colors border border-slate-200"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>تصدير Excel</span>
            </button>

            <button
              onClick={() => setIsPrintModalOpen(true)}
              className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4 text-emerald-400" />
              <span>طباعة السجل (PDF)</span>
            </button>

            <button
              id="open-auto-checkout-modal-btn"
              onClick={handleOpenAutoCheckoutModal}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-colors shadow-sm"
              title="تسجيل انصراف تلقائي لجميع الموظفين مع تحديد من لم يسجل انصراف"
            >
              <Sparkles className="w-4 h-4 text-emerald-300" />
              <span>تسجيل انصراف تلقائي للجميع</span>
            </button>

            <button
              id="add-delay-record-btn"
              onClick={handleOpenAddModal}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 transition-colors shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              <span>تسجيل حالة تأخير</span>
            </button>

            <button
              id="add-no-checkout-record-btn"
              onClick={handleOpenAddNoCheckoutModal}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 transition-colors shadow-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل عدم انصراف</span>
            </button>
          </div>
        </div>

        {/* Auto-Checkout Success Notification Toast */}
        {autoCheckoutNotification && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between shadow-xs animate-in fade-in duration-200">
            <div className="flex items-center gap-2">
              <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{autoCheckoutNotification}</span>
            </div>
            <button
              type="button"
              onClick={() => setAutoCheckoutNotification(null)}
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Analytics Mini Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="bg-amber-50/80 p-3.5 rounded-xl border border-amber-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-amber-800 font-medium">حالات التأخير بتاريخ ({getDualDateString(selectedDate)})</p>
              <p className="text-lg font-extrabold text-amber-900">{lateTodayCount} موظفين</p>
            </div>
          </div>

          <div className="bg-emerald-50/80 p-3.5 rounded-xl border border-emerald-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0">
              <CheckCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-emerald-800 font-medium">الحضور المنضبط اليوم</p>
              <p className="text-lg font-extrabold text-emerald-900">{onTimeTodayCount} موظف</p>
            </div>
          </div>

          <div className="bg-purple-50/80 p-3.5 rounded-xl border border-purple-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold shrink-0">
              <LogOut className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-purple-800 font-medium">عدم تسجيل الانصراف اليوم</p>
              <p className="text-lg font-extrabold text-purple-900">{noCheckoutTodayCount} موظف</p>
            </div>
          </div>

          <div className="bg-blue-50/80 p-3.5 rounded-xl border border-blue-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-blue-800 font-medium">مجموع دقائق التأخير هذا الشهر</p>
              <p className="text-lg font-extrabold text-blue-900">{formatMinutes(monthlyLateMinutes)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs bar: Gate Entry Mode vs History Archive */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-1 overflow-x-auto whitespace-nowrap">
        <button
          id="gate-mode-tab"
          onClick={() => setActiveTab('gate_entry')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all ${
            activeTab === 'gate_entry'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          رصد البوابة الصباحي السريع (قائمة الموظفين)
        </button>

        <button
          id="history-archive-tab"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all ${
            activeTab === 'history'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          أرشيف سجل التأخيرات الموثقة ({attendanceRecords.length})
        </button>

        <button
          id="stats-tab"
          onClick={() => setActiveTab('stats')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all ${
            activeTab === 'stats'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          إحصائيات التأخير
        </button>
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
                الوقت الرسمي المحدد لبداية الطابور: <strong className="text-emerald-700">{settings.morningStartTime} صباحاً</strong> (مهلة {settings.lateGracePeriodMinutes} د) • وقت الانصراف المعتمد: <strong className="text-purple-700">{settings.officialCheckoutTime || settings.departureTime || '13:30'}</strong>
              </p>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="بحث..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pr-9 pl-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>

          {/* Quick Auto-Checkout Promotion Banner */}
          <div className="bg-gradient-to-l from-emerald-50 via-teal-50/50 to-slate-50 p-3 px-4 border-b border-emerald-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                <Sparkles className="w-4 h-4 text-emerald-200" />
              </div>
              <div>
                <span className="font-bold text-emerald-950">خدمة الانصراف التلقائي الموحد لجميع الكادر:</span>
                <p className="text-slate-600 text-[11px]">يمكنك اعتماد الانصراف الرسمي تلقائياً ({autoCheckoutTime}) لجميع الحاضرين اليوم بنقرة واحدة، مع تحديد واستثناء من لم يسجل انصراف فقط.</p>
              </div>
            </div>
            <button
              type="button"
              id="gate-auto-checkout-btn"
              onClick={handleOpenAutoCheckoutModal}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl shadow-xs flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              <span>تسجيل انصراف تلقائي للجميع وتحديد المستثنين</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {employees
              .filter(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()))
              .map(emp => {
                const record = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === emp.id);
                const currentArrTime = record ? record.arrivalTime : '07:15';
                const isLate = record ? (record.status === 'late' || record.status === 'excused') : false;

                return (
                  <div key={emp.id} className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-xl ${emp.avatarColor || 'bg-slate-700'} text-white flex items-center justify-center font-bold text-sm`}>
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
                        <Timer className="w-3.5 h-3.5 text-slate-500" />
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
                        <LogOut className="w-3.5 h-3.5 text-slate-500" />
                        <span className="text-slate-500 font-medium">انصراف:</span>
                        <input
                          type="time"
                          defaultValue={record?.departureTime || ''}
                          onBlur={e => {
                            const depVal = e.target.value;
                            const currentArr = record?.arrivalTime || '07:15';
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
                          placeholder="--:--"
                          className="font-bold text-slate-900 bg-transparent focus:outline-none"
                        />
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
                            isCurrentlyAbsent ? '07:15' : '00:00',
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

                      {/* Quick Single Auto-Checkout Button */}
                      {record?.status !== 'absent' && (
                        <button
                          type="button"
                          onClick={() => {
                            const currentArr = record?.arrivalTime || '07:15';
                            const mins = calculateDelayMinutes(currentArr, settings.morningStartTime);
                            const newStatus: AttendanceStatus = mins > settings.lateGracePeriodMinutes ? 'late' : 'on_time';
                            handleQuickRegister(
                              emp,
                              currentArr,
                              newStatus,
                              record?.reasonCategory || 'traffic',
                              record?.reasonDetails || '',
                              true,
                              autoCheckoutTime || '13:30'
                            );
                          }}
                          className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                            record?.departureTime && record?.status !== 'no_checkout'
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                          }`}
                          title={`تسجيل انصراف (${autoCheckoutTime || '13:30'})`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {record?.departureTime && record?.status !== 'no_checkout' 
                              ? `منصرف (${record.departureTime})` 
                              : `تسجيل انصراف (${autoCheckoutTime || '13:30'})`}
                          </span>
                        </button>
                      )}

                      {/* Quick No-Checkout Toggle Button */}
                      <button
                        type="button"
                        onClick={() => {
                          const isCurrentlyNoCheckout = record?.status === 'no_checkout' || record?.hasNoCheckout;
                          handleQuickRegister(
                            emp,
                            record?.arrivalTime || '07:15',
                            isCurrentlyNoCheckout ? 'on_time' : 'no_checkout',
                            record?.reasonCategory || 'other',
                            isCurrentlyNoCheckout ? '' : 'لم يتم تسجيل بصمة أو توقيع الانصراف بنهاية الدوام',
                            false,
                            isCurrentlyNoCheckout ? record?.departureTime : ''
                          );
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                          record?.status === 'no_checkout'
                            ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                            : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200'
                        }`}
                        title={record?.status === 'no_checkout' ? 'إلغاء حالة عدم تسجيل الانصراف' : 'تسجيل حالة عدم تسجيل انصراف اليوم'}
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{record?.status === 'no_checkout' ? 'لم يسجل انصراف' : 'عدم تسجيل انصراف'}</span>
                      </button>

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
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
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
                  const canIssueWarning = totalDelay >= 420;

                  return (
                  <tr key={record.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3 font-bold text-slate-800 font-mono">{record.date}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{record.employeeName}</span>
                        {canIssueWarning && (
                          <button
                            onClick={() => setNoticeRecord(record)}
                            className="flex items-center gap-1 px-2 py-1 bg-rose-100 text-rose-700 hover:bg-rose-200 rounded-lg text-xs font-bold transition-colors"
                            title={`تجاوز التأخير 7 ساعات (الإجمالي: ${Math.floor(totalDelay / 60)} ساعة و ${totalDelay % 60} دقيقة) - انقر لإصدار لفت نظر`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>لفت نظر</span>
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
                    <td className="p-3 font-mono text-slate-700">{record.arrivalTime} ص</td>
                    <td className="p-3 font-mono text-slate-700">
                      {record.status === 'no_checkout' ? (
                        <span className="text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-200">
                          لم يسجل
                        </span>
                      ) : (
                        record.departureTime ? `${record.departureTime} م` : '-'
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
                          onClick={() => canIssueWarning && setNoticeRecord(record)}
                          className={`p-1 rounded ${canIssueWarning ? 'hover:bg-amber-100 text-amber-600' : 'text-slate-300 cursor-not-allowed'}`}
                          title={canIssueWarning ? "إصدار لفت نظر" : `إجمالي التأخير لم يتجاوز 7 ساعات (الإجمالي: ${Math.floor(totalDelay / 60)} ساعة و ${totalDelay % 60} دقيقة)`}
                          disabled={!canIssueWarning}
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
                          title="حذف"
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

      {/* Mode 3: Stats - Separated Reports */}
      {activeTab === 'stats' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          {/* Top Control Bar with Segmented Switcher & Contextual Actions */}
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            {/* Report Mode Switcher */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-200/80 rounded-xl border border-slate-300/80">
              <button
                id="btn-report-mode-delay"
                type="button"
                onClick={() => setStatsReportMode('delay')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  statsReportMode === 'delay'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>تقرير التأخير الصباحي</span>
                {totalDelayDaysMonth > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white/25">
                    {totalDelayDaysMonth}
                  </span>
                )}
              </button>

              <button
                id="btn-report-mode-no-checkout"
                type="button"
                onClick={() => setStatsReportMode('no_checkout')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                  statsReportMode === 'no_checkout'
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تقرير عدم تسجيل الانصراف</span>
                {totalNoCheckoutDaysMonth > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-white/25">
                    {totalNoCheckoutDaysMonth}
                  </span>
                )}
              </button>

              <button
                id="btn-report-mode-combined"
                type="button"
                onClick={() => setStatsReportMode('combined')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  statsReportMode === 'combined'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>الكشف الإحصائي المقارن</span>
              </button>
            </div>

            {/* Month Filter & Contextual Actions */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <div className="flex items-center gap-1 bg-white border border-slate-200 px-3 py-1.5 rounded-xl text-xs">
                <span className="text-slate-500 font-medium">الشهر:</span>
                <input
                  type="month"
                  value={chartMonth}
                  onChange={e => setChartMonth(e.target.value)}
                  className="bg-transparent font-bold text-slate-800 focus:outline-none"
                />
              </div>

              {/* Contextual Export Button */}
              {statsReportMode === 'delay' ? (
                <button
                  type="button"
                  onClick={handleExportDelayStatsCSV}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="تصدير بيانات التأخير الصباحي إلى ملف Excel"
                >
                  <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                  <span>تصدير كشف التأخير (Excel)</span>
                </button>
              ) : statsReportMode === 'no_checkout' ? (
                <button
                  type="button"
                  onClick={handleExportNoCheckoutStatsCSV}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="تصدير بيانات عدم تسجيل الانصراف إلى ملف Excel"
                >
                  <FileSpreadsheet className="w-4 h-4 text-purple-600" />
                  <span>تصدير كشف عدم الانصراف (Excel)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleExportCombinedStatsCSV}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>تصدير المقارن (Excel)</span>
                </button>
              )}

              {/* Contextual Print Button */}
              {statsReportMode === 'delay' ? (
                <button
                  id="btn-print-delay-report"
                  type="button"
                  onClick={() => setIsDelayStatsPrintModalOpen(true)}
                  className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  title="طباعة تقرير التأخير الصباحي الشهري الرسمي"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة تقرير التأخير الصباحي (PDF)</span>
                </button>
              ) : statsReportMode === 'no_checkout' ? (
                <button
                  id="btn-print-no-checkout-report"
                  type="button"
                  onClick={() => setIsNoCheckoutStatsPrintModalOpen(true)}
                  className="px-3.5 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  title="طباعة تقرير عدم تسجيل الانصراف الشهري الرسمي"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة تقرير عدم تسجيل الانصراف (PDF)</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsStatsPrintModalOpen(true)}
                  className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة الكشف المقارن (PDF)</span>
                </button>
              )}
            </div>
          </div>

          {/* Copy feedback toast */}
          {copiedStatsNoticeId && (
            <div className="m-4 mb-0 p-3 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-bold text-emerald-900 flex items-center gap-2">
              <CheckCheck className="w-4 h-4 text-emerald-600" />
              <span>تم نسخ نص الإشعار الرسمي بنجاح إلى الحافظة، يمكنك الآن لصقه وإرساله للموظف.</span>
            </div>
          )}

          <div className="p-6">
            {/* VIEW 1: DEDICATED MORNING DELAY REPORT */}
            {statsReportMode === 'delay' && (
              <div className="space-y-6">
                {/* Header Information Badge */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-amber-50/70 border border-amber-200/80 p-3.5 rounded-xl gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-bold text-xs text-amber-950">
                      كشف حصر ومتابعة التأخير الصباحي لشهر ({chartMonth})
                    </span>
                  </div>
                  <span className="text-[11px] text-amber-800 font-medium">
                    يختص برصد دقائق وساعات التأخير الصباحي ومتابعة حد الـ 7 ساعات التراكمي نظاماً
                  </span>
                </div>

                {/* Delay-Only Key Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Card 1: Delay Days Total */}
                  <div className="bg-amber-50/80 p-4 rounded-xl border-2 border-amber-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <Timer className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-amber-800 font-bold">مجموع عدد أيام التأخير الصباحي</p>
                      <p className="text-xl font-extrabold text-amber-950 mt-0.5">
                        {totalDelayDaysMonth} <span className="text-xs font-normal text-amber-800">حالة / يوم</span>
                      </p>
                      <p className="text-[11px] text-amber-700 mt-0.5 font-medium">
                        خلال شهر {chartMonth}
                      </p>
                    </div>
                  </div>

                  {/* Card 2: Total Delay Minutes/Hours */}
                  <div className="bg-rose-50/80 p-4 rounded-xl border-2 border-rose-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-rose-500 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-rose-800 font-bold">إجمالي ساعات التأخير المهدرة</p>
                      <p className="text-xl font-extrabold text-rose-950 mt-0.5">
                        {Math.floor(totalDelayMinutesMonth / 60)} <span className="text-xs font-normal text-rose-800">س و</span> {totalDelayMinutesMonth % 60} <span className="text-xs font-normal text-rose-800">د</span>
                      </p>
                      <p className="text-[11px] text-rose-700 mt-0.5 font-medium">
                        إجمالي {totalDelayMinutesMonth} دقيقة مهدرة
                      </p>
                    </div>
                  </div>

                  {/* Card 3: Employees with delay */}
                  <div className="bg-blue-50/80 p-4 rounded-xl border-2 border-blue-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <Users className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-blue-800 font-bold">الموظفون المتأخرون صباحاً</p>
                      <p className="text-xl font-extrabold text-blue-950 mt-0.5">
                        {totalEmployeesWithDelayMonth} <span className="text-xs font-normal text-blue-800">موظفاً</span>
                      </p>
                      <p className="text-[11px] text-blue-700 mt-0.5 font-medium">
                        سُجل لديهم تأخير لمرة واحدة فأكثر
                      </p>
                    </div>
                  </div>

                  {/* Card 4: Over 7 Hours Critical Late */}
                  <div className="bg-red-50/80 p-4 rounded-xl border-2 border-red-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <ShieldAlert className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-red-800 font-bold">متجاوزون 7 ساعات (420 د)</p>
                      <p className="text-xl font-extrabold text-red-950 mt-0.5">
                        {criticalDelayEmployeesCount} <span className="text-xs font-normal text-red-800">موظفاً</span>
                      </p>
                      <p className="text-[11px] text-red-700 mt-0.5 font-medium">
                        {criticalDelayEmployeesCount > 0 ? 'يستوجب مساءلة وحسم نظامي' : 'لا توجد تجاوزات للحد'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Delay Chart */}
                {delayChartData.length > 0 && (
                  <div className="h-72 w-full pt-2" dir="ltr">
                    <h4 className="text-center font-bold text-slate-700 mb-3 text-xs" dir="rtl">
                      أعلى الموظفين تأخراً صباحاً بالدقائق ({chartMonth})
                    </h4>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={delayChartData} margin={{ top: 10, right: 30, left: 20, bottom: 50 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis 
                          dataKey="employeeName" 
                          angle={-35} 
                          textAnchor="end" 
                          height={50} 
                          tick={{ fontSize: 10, fill: '#64748b' }} 
                        />
                        <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                        <RechartsTooltip 
                          contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          formatter={(value: number) => [`${value} دقيقة (${Math.floor(value/60)} س و ${value%60} د)`, 'إجمالي التأخير']}
                        />
                        <Bar dataKey="totalDelay" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* Delay Table */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span>بيان حصر التأخير الصباحي للموظفين</span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">
                        {delayStatsData.length} موظفاً
                      </span>
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      الحد النظامي: 7 ساعات (420 دقيقة) خلال الشهر
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-3 w-10 text-center">م</th>
                          <th className="p-3">اسم الموظف</th>
                          <th className="p-3 text-center bg-amber-50/70 text-amber-900">مجموع أيام التأخير الصباحي</th>
                          <th className="p-3 text-center">إجمالي الدقائق</th>
                          <th className="p-3 text-center">إجمالي الساعات</th>
                          <th className="p-3 text-center w-1/4">مؤشر الـ 7 ساعات التراكمي</th>
                          <th className="p-3 text-center">الحالة النظامية</th>
                          <th className="p-3 text-center w-24">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {delayStatsData.length > 0 ? (
                          delayStatsData.map((stat, index) => {
                            const percentage = Math.min((stat.totalDelay / 420) * 100, 100);
                            const isOver = stat.totalDelay >= 420;
                            const isNear = stat.totalDelay >= 300 && !isOver;
                            return (
                              <tr key={stat.employeeName} className={`hover:bg-slate-50 transition-colors ${isOver ? 'bg-rose-50/40' : ''}`}>
                                <td className="p-3 text-slate-500 font-medium text-center">{index + 1}</td>
                                <td className="p-3 font-bold text-slate-800">{stat.employeeName}</td>
                                <td className="p-3 text-center font-mono bg-amber-50/40 font-bold text-amber-800">
                                  <span className="bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full font-bold">
                                    {stat.delayCount} يوم
                                  </span>
                                </td>
                                <td className="p-3 text-center font-bold text-amber-800 font-mono">{stat.totalDelay} د</td>
                                <td className="p-3 text-center font-bold text-rose-800 font-mono">
                                  {Math.floor(stat.totalDelay / 60)} س و {stat.totalDelay % 60} د
                                </td>
                                <td className="p-3 align-middle">
                                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden flex">
                                    <div 
                                      className={`h-2 rounded-full transition-all ${
                                        isOver ? 'bg-rose-600' : isNear ? 'bg-amber-500' : 'bg-emerald-500'
                                      }`} 
                                      style={{ width: `${percentage}%` }}
                                    ></div>
                                  </div>
                                  <div className="text-[10px] text-center mt-1 text-slate-500">
                                    {isOver ? 'تجاوز 7 ساعات (حسم)' : isNear ? 'اقترب من لفت النظر' : 'ضمن الحد المقبول'}
                                  </div>
                                </td>
                                <td className="p-3 text-center">
                                  {isOver ? (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px] border border-rose-200">
                                      مساءلة وحسم
                                    </span>
                                  ) : isNear ? (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                      تنبيه شفهي
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium text-[10px]">
                                      تأخير اعتيادي
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyDelayNotice(stat.employeeName, stat.delayCount, stat.totalDelay, stat.employeeId)}
                                    className="p-1.5 hover:bg-amber-100 text-amber-800 rounded-lg text-xs font-bold transition-colors"
                                    title="نسخ نص إشعار التأخير الصباحي"
                                  >
                                    نسخ إشعار
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={8} className="p-8 text-center text-slate-400 font-medium">
                              لا توجد حالات تأخير صباحي مسجلة خلال شهر {chartMonth}. جميع الموظفين منضبطون تماماً!
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {delayStatsData.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                            <td colSpan={2} className="p-3 text-right">الإجمالي العام للتأخير الصباحي</td>
                            <td className="p-3 text-center bg-amber-100/80 text-amber-950 font-mono text-sm">
                              {totalDelayDaysMonth} يوم
                            </td>
                            <td className="p-3 text-center text-amber-900 font-mono text-sm">
                              {totalDelayMinutesMonth} دقيقة
                            </td>
                            <td className="p-3 text-center text-rose-900 font-mono text-sm">
                              {Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د
                            </td>
                            <td colSpan={3} className="p-3 text-center text-xs text-slate-500">
                              تم الحصر والاعتماد رسمياً
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 2: DEDICATED UNRECORDED CHECKOUT REPORT */}
            {statsReportMode === 'no_checkout' && (
              <div className="space-y-6">
                {/* Header Information Badge */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-purple-50/70 border border-purple-200/80 p-3.5 rounded-xl gap-2">
                  <div className="flex items-center gap-2">
                    <LogOut className="w-4 h-4 text-purple-700 shrink-0" />
                    <span className="font-bold text-xs text-purple-950">
                      تقرير حصر عدم تسجيل الانصراف الشهري لشهر ({chartMonth})
                    </span>
                  </div>
                  <span className="text-[11px] text-purple-800 font-medium">
                    يختص بمتابعة وحصر الموظفين الذين لم يوثقوا وقت انصرافهم بنهاية الدوام الرسمي
                  </span>
                </div>

                {/* No-Checkout Only Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Card 1: Total No Checkout Days */}
                  <div className="bg-purple-50/80 p-4 rounded-xl border-2 border-purple-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-purple-700 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <LogOut className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-purple-800 font-bold">مجموع حالات عدم تسجيل الانصراف</p>
                      <p className="text-xl font-extrabold text-purple-950 mt-0.5">
                        {totalNoCheckoutDaysMonth} <span className="text-xs font-normal text-purple-800">حالة عدم انصراف</span>
                      </p>
                      <p className="text-[11px] text-purple-700 mt-0.5 font-medium">
                        خلال شهر {chartMonth}
                      </p>
                    </div>
                  </div>

                  {/* Card 2: Employees with missed checkout */}
                  <div className="bg-indigo-50/80 p-4 rounded-xl border-2 border-indigo-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <Users className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-indigo-800 font-bold">الموظفون المرصودون</p>
                      <p className="text-xl font-extrabold text-indigo-950 mt-0.5">
                        {totalEmployeesWithNoCheckoutMonth} <span className="text-xs font-normal text-indigo-800">موظفاً</span>
                      </p>
                      <p className="text-[11px] text-indigo-700 mt-0.5 font-medium">
                        لم يوثقوا انصرافهم لمرة واحدة فأكثر
                      </p>
                    </div>
                  </div>

                  {/* Card 3: Checkout Compliance Rate */}
                  <div className="bg-emerald-50/80 p-4 rounded-xl border-2 border-emerald-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <CheckCheck className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-emerald-800 font-bold">نسبة الانضباط بتوثيق الانصراف</p>
                      <p className="text-xl font-extrabold text-emerald-950 mt-0.5">
                        {totalNoCheckoutDaysMonth === 0 
                          ? '100%' 
                          : `${Math.max(0, Math.round(100 - (totalEmployeesWithNoCheckoutMonth / Math.max(employees.length, 1)) * 100))}%`}
                      </p>
                      <p className="text-[11px] text-emerald-700 mt-0.5 font-medium">
                        {totalNoCheckoutDaysMonth === 0 ? 'انضباط كامل بجميع السجلات' : 'من إجمالي كادر المدرسة'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Regulatory Notice for Checkout */}
                <div className="bg-purple-50/50 border border-purple-200 rounded-xl p-3.5 text-xs text-purple-900 leading-relaxed space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-purple-950">
                    <ShieldAlert className="w-4 h-4 text-purple-700" />
                    <span>تنبيه نظامي بشأن توثيق الانصراف اليومي</span>
                  </div>
                  <p>
                    وفقاً لتعليمات ولوائح وزارة التعليم المنظمة للدوام المدرسي والانضباط الوظيفي، يُلزم كافة منسوبي المدرسة بتسجيل وقت الانصراف الفعلي في نهاية ساعات العمل الرسمية عبر البصمة الإلكترونية. يُعد عدم تسجيل الانصراف تقصيراً في إثبات التواجد الفعلي بنهاية اليوم الدراسي.
                  </p>
                </div>

                {/* No Checkout Chart */}
                {noCheckoutChartData.length > 0 && (
                  <div className="h-64 w-full pt-2" dir="ltr">
                    <h4 className="text-center font-bold text-slate-700 mb-3 text-xs" dir="rtl">
                      أكثر الموظفين تسجيلاً لحالات عدم تسجيل الانصراف ({chartMonth})
                    </h4>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={noCheckoutChartData} margin={{ top: 10, right: 30, left: 20, bottom: 50 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis 
                          dataKey="employeeName" 
                          angle={-35} 
                          textAnchor="end" 
                          height={50} 
                          tick={{ fontSize: 10, fill: '#64748b' }} 
                        />
                        <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                        <RechartsTooltip 
                          contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                          formatter={(value: number) => [`${value} مرات`, 'عدم تسجيل انصراف']}
                        />
                        <Bar dataKey="noCheckoutCount" fill="#7e22ce" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {/* No-Checkout Table */}
                <div className="border-t border-slate-200 pt-5">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span>بيان حصر عدم تسجيل الانصراف الشهري للموظفين</span>
                      <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-900 text-[10px] font-bold">
                        {noCheckoutStatsData.length} موظفاً
                      </span>
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      التوثيق مطلوب في نهاية الدوام الرسمي
                    </span>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-3 w-10 text-center">م</th>
                          <th className="p-3">اسم الموظف</th>
                          <th className="p-3 text-center bg-purple-50/70 text-purple-900">مجموع أيام عدم تسجيل الانصراف</th>
                          <th className="p-3">التواريخ المرصودة</th>
                          <th className="p-3 text-center">درجة المتابعة</th>
                          <th className="p-3 text-center w-28">إجراء الإشعار</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {noCheckoutStatsData.length > 0 ? (
                          noCheckoutStatsData.map((stat, index) => {
                            const isHighRepeat = stat.noCheckoutCount >= 3;
                            return (
                              <tr key={stat.employeeName} className={`hover:bg-slate-50 transition-colors ${isHighRepeat ? 'bg-purple-50/40' : ''}`}>
                                <td className="p-3 text-slate-500 font-medium text-center">{index + 1}</td>
                                <td className="p-3 font-bold text-slate-800">{stat.employeeName}</td>
                                <td className="p-3 text-center font-mono bg-purple-50/40 font-bold text-purple-800">
                                  <span className="bg-purple-100 text-purple-900 px-2.5 py-0.5 rounded-full font-bold">
                                    {stat.noCheckoutCount} يوم
                                  </span>
                                </td>
                                <td className="p-3 text-slate-700">
                                  <div className="flex flex-wrap gap-1">
                                    {stat.missedDates.map(d => (
                                      <span key={d} className="px-1.5 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-600">
                                        {d}
                                      </span>
                                    ))}
                                  </div>
                                </td>
                                <td className="p-3 text-center">
                                  {isHighRepeat ? (
                                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px] border border-rose-200">
                                      تكرار يستوجب مساءلة
                                    </span>
                                  ) : stat.noCheckoutCount === 2 ? (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                      تنبيه ثانٍ
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-medium text-[10px]">
                                      تنبيه أولي
                                    </span>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyNoCheckoutNotice(stat.employeeName, stat.noCheckoutCount, stat.missedDates, stat.employeeId)}
                                    className="p-1.5 hover:bg-purple-100 text-purple-800 rounded-lg text-xs font-bold transition-colors"
                                    title="نسخ نص إشعار عدم تسجيل الانصراف"
                                  >
                                    نسخ إشعار
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        ) : (
                          <tr>
                            <td colSpan={6} className="p-8 text-center text-slate-400 font-medium">
                              لا توجد حالات عدم تسجيل انصراف مسجلة خلال شهر {chartMonth}. جميع الموظفين موثق انصرافهم!
                            </td>
                          </tr>
                        )}
                      </tbody>
                      {noCheckoutStatsData.length > 0 && (
                        <tfoot>
                          <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                            <td colSpan={2} className="p-3 text-right">الإجمالي العام لحالات عدم تسجيل الانصراف</td>
                            <td className="p-3 text-center bg-purple-100/80 text-purple-950 font-mono text-sm">
                              {totalNoCheckoutDaysMonth} حالة عدم انصراف
                            </td>
                            <td colSpan={3} className="p-3 text-center text-xs text-slate-500">
                              تم الحصر والاعتماد رسمياً
                            </td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 3: COMBINED COMPARATIVE SUMMARY (Optional) */}
            {statsReportMode === 'combined' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-100 p-3.5 rounded-xl gap-2">
                  <div className="flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-slate-700 shrink-0" />
                    <span className="font-bold text-xs text-slate-900">
                      الكشف الإحصائي المقارن للتأخير الصباحي وعدم تسجيل الانصراف لشهر ({chartMonth})
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600 font-medium">
                    استعراض للمقارنة الميدانية بين مؤشرات التأخير الصباحي ومؤشرات الانصراف
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-amber-50/80 p-4 rounded-xl border-2 border-amber-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <Timer className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-amber-800 font-bold">مجموع أيام التأخير الصباحي</p>
                      <p className="text-xl font-extrabold text-amber-950 mt-0.5">{totalDelayDaysMonth} يوم</p>
                      <p className="text-[11px] text-amber-700 mt-0.5 font-medium">
                        إجمالي {totalDelayMinutesMonth} دقيقة
                      </p>
                    </div>
                  </div>

                  <div className="bg-purple-50/80 p-4 rounded-xl border-2 border-purple-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-purple-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <LogOut className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-purple-800 font-bold">مجموع حالات عدم الانصراف</p>
                      <p className="text-xl font-extrabold text-purple-950 mt-0.5">{totalNoCheckoutDaysMonth} يوم</p>
                      <p className="text-[11px] text-purple-700 mt-0.5 font-medium">
                        لدى {totalEmployeesWithNoCheckoutMonth} موظفاً
                      </p>
                    </div>
                  </div>

                  <div className="bg-rose-50/80 p-4 rounded-xl border-2 border-rose-200/80 flex items-center gap-3.5 shadow-2xs">
                    <div className="w-11 h-11 rounded-xl bg-rose-500 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                      <AlertCircle className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-xs text-rose-800 font-bold">إجمالي ساعات التأخير المهدرة</p>
                      <p className="text-xl font-extrabold text-rose-950 mt-0.5">
                        {Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د
                      </p>
                      <p className="text-[11px] text-rose-700 mt-0.5 font-medium">
                        تأخير صباحي تراكمي
                      </p>
                    </div>
                  </div>
                </div>

                {/* Combined Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                        <th className="p-3">م</th>
                        <th className="p-3">اسم الموظف</th>
                        <th className="p-3 text-center bg-amber-50/60 text-amber-900">مجموع أيام التأخير</th>
                        <th className="p-3 text-center bg-purple-50/60 text-purple-900">مجموع أيام عدم تسجيل انصراف</th>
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
                            <td className="p-3 text-center font-mono bg-amber-50/40 font-bold text-amber-800">
                              {stat.delayCount > 0 ? (
                                <span className="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full font-bold">
                                  {stat.delayCount}
                                </span>
                              ) : (
                                <span className="text-slate-400">0</span>
                              )}
                            </td>
                            <td className="p-3 text-center font-mono bg-purple-50/40 font-bold text-purple-800">
                              {stat.noCheckoutCount > 0 ? (
                                <span className="bg-purple-100 text-purple-900 font-bold px-2 py-0.5 rounded-full">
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
                                    stat.totalDelay >= 420 ? 'bg-rose-600' : stat.totalDelay >= 300 ? 'bg-amber-500' : 'bg-emerald-500'
                                  }`} 
                                  style={{ width: `${percentage}%` }}
                                ></div>
                              </div>
                              <div className="text-[10px] text-center mt-1 text-slate-500">
                                {stat.totalDelay >= 420 ? 'تم تجاوز 7 ساعات' : stat.totalDelay >= 300 ? 'اقترب من لفت النظر' : 'ضمن الحد المقبول'}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100/90 font-bold text-slate-900 border-t-2 border-slate-300">
                        <td colSpan={2} className="p-3 text-right">الإجمالي العام للشهر ({chartMonth})</td>
                        <td className="p-3 text-center bg-amber-100/80 text-amber-950 font-mono text-sm">
                          {totalDelayDaysMonth} يوم تأخير
                        </td>
                        <td className="p-3 text-center bg-purple-100/80 text-purple-950 font-mono text-sm">
                          {totalNoCheckoutDaysMonth} يوم عدم انصراف
                        </td>
                        <td className="p-3 text-center text-amber-900 font-mono text-sm">
                          {totalDelayMinutesMonth} دقيقة
                        </td>
                        <td className="p-3 text-center text-rose-900 font-mono text-sm">
                          {Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د
                        </td>
                        <td className="p-3 text-center text-xs text-slate-500">
                          مفصول ومعتمد رسمياً
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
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
                    <LogOut className="w-5 h-5 text-purple-600" />
                    <span>{editingRecord ? 'تعديل حالة عدم الانصراف' : 'تسجيل حالة عدم تسجيل انصراف'}</span>
                  </>
                ) : (
                  <>
                    <Timer className="w-5 h-5 text-amber-600" />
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
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={e => setFormData({ ...formData, date: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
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
                <label className="block font-medium text-slate-700 mb-1">وقت الانصراف (إن وُجد)</label>
                <input
                  type="time"
                  value={formData.departureTime}
                  disabled={formData.status === 'no_checkout'}
                  onChange={e => setFormData({ ...formData, departureTime: e.target.value })}
                  placeholder="--:--"
                  className={`w-full p-2.5 border rounded-xl font-bold ${
                    formData.status === 'no_checkout' 
                      ? 'bg-purple-50/50 border-purple-200 text-purple-600 cursor-not-allowed' 
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                />
                {formData.status === 'no_checkout' && (
                  <p className="text-[11px] text-purple-600 mt-1 font-medium">
                    ⚠️ الحالة محددة كـ "عدم تسجيل انصراف" - لن يتم رصد وقت انصراف رسمي.
                  </p>
                )}
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الموظف *</label>
                <select
                  value={formData.employeeId}
                  onChange={e => setFormData({ ...formData, employeeId: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900"
                >
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.name} ({emp.subject})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">حالة الحضور والانصراف</label>
                <select
                  value={formData.status}
                  onChange={e => {
                    const newStatus = e.target.value as AttendanceStatus;
                    setFormData({
                      ...formData,
                      status: newStatus,
                      departureTime: newStatus === 'no_checkout' ? '' : formData.departureTime,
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

      {/* Auto-Checkout For All Modal */}
      {isAutoCheckoutModalOpen && (
        <div id="auto-checkout-modal" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-r from-emerald-800 to-teal-800 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center font-bold">
                  <Sparkles className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg flex items-center gap-2">
                    <span>تسجيل الانصراف التلقائي للجميع واختيار من لم يسجل</span>
                    <span className="bg-emerald-500/30 text-emerald-200 text-xs px-2.5 py-0.5 rounded-full border border-emerald-400/30 font-mono">
                      {selectedDate}
                    </span>
                  </h3>
                  <p className="text-xs text-emerald-100/90 mt-0.5">
                    اعتماد وقت انصراف رسمي لجميع الحاضرين تلقائياً، مع تحديد واستثناء من غادر دون توثيق بنقرة واحدة.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAutoCheckoutModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                title="إغلاق"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Top Setting & Parameters Strip */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 shrink-0 space-y-3">
              {/* Row 1: Departure Time Setting with Presets */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-700" />
                  <span className="text-xs sm:text-sm font-bold text-slate-800">وقت الانصراف الرسمي المعتمد:</span>
                  <input
                    type="time"
                    value={autoCheckoutTime}
                    onChange={e => setAutoCheckoutTime(e.target.value)}
                    className="px-3 py-1.5 bg-white border-2 border-emerald-600 rounded-xl font-bold font-mono text-emerald-950 text-sm shadow-xs focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                  <div className="hidden sm:flex items-center gap-1 mr-2">
                    <span className="text-[11px] text-slate-500 ml-1">خيارات سريعة:</span>
                    {['12:30', '13:00', '13:15', '13:30', '13:45', '14:00'].map(timePreset => (
                      <button
                        key={timePreset}
                        type="button"
                        onClick={() => setAutoCheckoutTime(timePreset)}
                        className={`px-2 py-0.5 text-xs rounded-lg font-bold transition-all ${
                          autoCheckoutTime === timePreset
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {timePreset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Dual Date Tag */}
                <div className="text-xs text-slate-600 bg-white px-3 py-1 rounded-xl border border-slate-200 font-medium">
                  اليوم: <strong className="text-slate-900">{getDualDateString(selectedDate)}</strong>
                </div>
              </div>

              {/* Row 2: Live Statistics Badges */}
              {(() => {
                const activeEmps = employees.filter(e => e.status !== 'inactive');
                const absentEmps = activeEmps.filter(e => {
                  const rec = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === e.id);
                  return rec?.status === 'absent';
                });
                const presentEmps = activeEmps.filter(e => !absentEmps.some(a => a.id === e.id));
                const unrecordedCount = unrecordedCheckoutEmpIds.filter(id => presentEmps.some(p => p.id === id)).length;
                const checkedOutCount = presentEmps.length - unrecordedCount;

                return (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    <div className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-center gap-2">
                      <Users className="w-4 h-4 text-slate-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-slate-500 font-medium truncate">إجمالي الكادر</p>
                        <p className="text-sm font-extrabold text-slate-800">{activeEmps.length} موظفاً</p>
                      </div>
                    </div>

                    <div className="bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-200 flex items-center gap-2">
                      <CheckCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-emerald-700 font-medium truncate">سيتم تسجيل انصرافهم ({autoCheckoutTime})</p>
                        <p className="text-sm font-extrabold text-emerald-900">{checkedOutCount} موظفاً</p>
                      </div>
                    </div>

                    <div className="bg-purple-50/80 p-2.5 rounded-xl border border-purple-200 flex items-center gap-2">
                      <LogOut className="w-4 h-4 text-purple-600 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-purple-700 font-medium truncate">محددون كـ "لم يسجل انصراف"</p>
                        <p className="text-sm font-extrabold text-purple-900">{unrecordedCount} موظفاً</p>
                      </div>
                    </div>

                    <div className="bg-rose-50/70 p-2.5 rounded-xl border border-rose-200 flex items-center gap-2">
                      <UserRoundX className="w-4 h-4 text-rose-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] text-rose-700 font-medium truncate">غائبون اليوم (مستثنون)</p>
                        <p className="text-sm font-extrabold text-rose-900">{absentEmps.length} موظفاً</p>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Row 3: Quick Filter & Mass Selection Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {/* Search */}
                <div className="relative w-full sm:w-60">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="بحث بالاسم أو التخصص..."
                    value={autoCheckoutSearch}
                    onChange={e => setAutoCheckoutSearch(e.target.value)}
                    className="w-full pr-8 pl-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                {/* Quick Filters */}
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setAutoCheckoutRoleFilter('all')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                      autoCheckoutRoleFilter === 'all'
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    الكل
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoCheckoutRoleFilter('teachers')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                      autoCheckoutRoleFilter === 'teachers'
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    المعلمون
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoCheckoutRoleFilter('admins')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                      autoCheckoutRoleFilter === 'admins'
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    الإداريون
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoCheckoutRoleFilter('unrecorded')}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-colors flex items-center gap-1 ${
                      autoCheckoutRoleFilter === 'unrecorded'
                        ? 'bg-purple-700 text-white'
                        : 'bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200'
                    }`}
                  >
                    <LogOut className="w-3 h-3" />
                    <span>غير المنصرفين ({unrecordedCheckoutEmpIds.length})</span>
                  </button>
                </div>

                {/* Bulk Selection Helpers */}
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={handleSelectAllAsCheckedOut}
                    className="px-2.5 py-1 bg-emerald-100/70 hover:bg-emerald-100 text-emerald-800 font-bold rounded-lg border border-emerald-200 transition-colors flex items-center gap-1"
                    title="إلغاء أي استثناء واعتماد تسجيل انصراف الجميع"
                  >
                    <Check className="w-3 h-3" />
                    <span>اعتماد انصراف تام للجميع</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleInvertUnrecordedSelection}
                    className="px-2 py-1 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded-lg border border-slate-200 transition-colors flex items-center gap-1"
                    title="عكس التحديد الحالي"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>عكس التحديد</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Guide Note */}
            <div className="px-4 py-2 bg-emerald-50/50 border-b border-emerald-100 flex items-center gap-2 text-xs text-emerald-900 shrink-0">
              <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>طريقة العمل:</strong> جميع الموظفين الحاضرين مسجل انصرافهم تلقائياً باللون الأخضر. 
                انقر مباشرة على بطاقة الموظف أو على مفتاح الاختيار لوضع علامة <strong>"لم يسجل انصراف"</strong> باللون البنفسجي لمن غادر دون توثيق.
              </span>
            </div>

            {/* Scrollable Employee Cards List */}
            <div className="flex-1 overflow-y-auto p-4 max-h-[46vh]">
              {(() => {
                const activeEmps = employees.filter(e => e.status !== 'inactive');
                const filteredEmps = activeEmps.filter(emp => {
                  // Search
                  if (autoCheckoutSearch.trim()) {
                    const q = autoCheckoutSearch.trim().toLowerCase();
                    const matchName = emp.name.toLowerCase().includes(q);
                    const matchSub = emp.subject?.toLowerCase().includes(q);
                    if (!matchName && !matchSub) return false;
                  }
                  // Role Filter
                  const isTeacher = emp.role.includes('teacher');
                  const isAdmin = emp.role.includes('admin');
                  const isUnrecorded = unrecordedCheckoutEmpIds.includes(emp.id);

                  if (autoCheckoutRoleFilter === 'teachers' && !isTeacher) return false;
                  if (autoCheckoutRoleFilter === 'admins' && !isAdmin) return false;
                  if (autoCheckoutRoleFilter === 'unrecorded' && !isUnrecorded) return false;

                  return true;
                });

                if (filteredEmps.length === 0) {
                  return (
                    <div className="p-8 text-center text-slate-400">
                      <Users className="w-10 h-10 mx-auto mb-2 opacity-40" />
                      <p className="font-bold">لا يوجد موظفون مطابقون لشروط التصفية.</p>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {filteredEmps.map(emp => {
                      const record = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === emp.id);
                      const isAbsent = record?.status === 'absent';
                      const isUnrecorded = unrecordedCheckoutEmpIds.includes(emp.id);
                      const arrTime = record ? record.arrivalTime : '07:15';
                      const isLate = record ? (record.status === 'late' || (record.delayMinutes || 0) > 0) : false;

                      if (isAbsent) {
                        return (
                          <div
                            key={emp.id}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-100/60 opacity-60 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-slate-400 text-white flex items-center justify-center font-bold text-xs shrink-0">
                                {emp.name.charAt(0)}
                              </div>
                              <div className="min-w-0">
                                <p className="font-bold text-slate-700 text-xs truncate">{emp.name}</p>
                                <p className="text-[11px] text-slate-500 truncate">{emp.subject || emp.role}</p>
                              </div>
                            </div>
                            <span className="px-2.5 py-1 bg-rose-100 text-rose-700 rounded-lg text-[11px] font-bold shrink-0 flex items-center gap-1">
                              <UserRoundX className="w-3 h-3" />
                              <span>غائب اليوم (مستثنى)</span>
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={emp.id}
                          onClick={() => toggleEmployeeNoCheckout(emp.id)}
                          className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-center justify-between gap-3 select-none ${
                            isUnrecorded
                              ? 'border-purple-400 bg-purple-50/70 hover:bg-purple-100 shadow-xs ring-1 ring-purple-300'
                              : 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50/80'
                          }`}
                        >
                          {/* Info */}
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className={`w-9 h-9 rounded-xl ${emp.avatarColor || 'bg-slate-700'} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs`}>
                              {emp.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <p className="font-bold text-slate-900 text-xs truncate">{emp.name}</p>
                                {isLate ? (
                                  <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.2 rounded font-mono font-bold">
                                    تأخير ({arrTime})
                                  </span>
                                ) : (
                                  <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.2 rounded font-mono font-medium">
                                    حضور {arrTime}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">{emp.subject || emp.role}</p>
                            </div>
                          </div>

                          {/* Status Badge & Selector */}
                          <div className="flex items-center gap-2 shrink-0">
                            {isUnrecorded ? (
                              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 text-white rounded-xl text-xs font-bold shadow-xs">
                                <LogOut className="w-3.5 h-3.5 text-purple-200" />
                                <span>لم يسجل انصراف</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs">
                                <Check className="w-3.5 h-3.5 text-emerald-200" />
                                <span>انصراف ({autoCheckoutTime})</span>
                              </div>
                            )}

                            {/* Visual Checkbox */}
                            <div 
                              className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-colors ${
                                isUnrecorded 
                                  ? 'bg-purple-700 border-purple-800 text-white' 
                                  : 'bg-white border-slate-300 text-transparent hover:border-purple-400'
                              }`}
                              title={isUnrecorded ? 'محدد كـ لم يسجل انصراف' : 'انقر لتحديده كـ لم يسجل انصراف'}
                            >
                              <Check className="w-4 h-4" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0">
              <div className="text-xs text-slate-600">
                سيتم حفظ واعتماد الانصراف في سجلات الحضور بتاريخ <strong>{getDualDateString(selectedDate)}</strong>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <button
                  type="button"
                  onClick={() => setIsAutoCheckoutModalOpen(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-medium text-xs transition-colors"
                >
                  إلغاء
                </button>

                <button
                  type="button"
                  id="confirm-auto-checkout-btn"
                  onClick={handleApplyAutoCheckout}
                  className="px-6 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all"
                >
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                  <span>اعتماد وحفظ الانصراف لجميع الموظفين</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* Dedicated Morning Delay Stats Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isDelayStatsPrintModalOpen}
        onClose={() => setIsDelayStatsPrintModalOpen(false)}
        title="كشف حصر ومتابعة التأخير الصباحي الشهري للموظفين"
        subtitle={`عن شهر: ${chartMonth}`}
        settings={settings}
        orientation="portrait"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-2 text-xs font-bold p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-amber-950">
            <div>
              <span className="text-[11px] text-amber-800 block">مجموع أيام التأخير:</span>
              <span className="font-mono text-sm font-black">{totalDelayDaysMonth} يوم</span>
            </div>
            <div>
              <span className="text-[11px] text-amber-800 block">إجمالي الدقائق المهدرة:</span>
              <span className="font-mono text-sm font-black">{totalDelayMinutesMonth} دقيقة</span>
            </div>
            <div>
              <span className="text-[11px] text-amber-800 block">إجمالي الساعات:</span>
              <span className="font-mono text-sm font-black">{Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د</span>
            </div>
            <div>
              <span className="text-[11px] text-amber-800 block">متجاوزون 7 ساعات:</span>
              <span className={`font-mono text-sm font-black ${criticalDelayEmployeesCount > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                {criticalDelayEmployeesCount} موظفاً
              </span>
            </div>
          </div>

          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold border-b">
                <th className="p-2 border text-center w-8">م</th>
                <th className="p-2 border">اسم الموظف</th>
                <th className="p-2 border text-center bg-amber-50 text-amber-950 font-black">مجموع أيام التأخير الصباحي</th>
                <th className="p-2 border text-center font-bold">إجمالي الدقائق</th>
                <th className="p-2 border text-center font-bold">إجمالي الساعات</th>
                <th className="p-2 border text-center w-28">مؤشر 7 ساعات</th>
                <th className="p-2 border text-center w-28">الحالة النظامية</th>
              </tr>
            </thead>
            <tbody>
              {delayStatsData.length > 0 ? (
                delayStatsData.map((stat, index) => {
                  const percentage = Math.min((stat.totalDelay / 420) * 100, 100);
                  const isOver = stat.totalDelay >= 420;
                  return (
                    <tr key={stat.employeeName} className={isOver ? 'bg-rose-50/30' : ''}>
                      <td className="p-2 border text-center">{index + 1}</td>
                      <td className="p-2 border font-bold">{stat.employeeName}</td>
                      <td className="p-2 border text-center font-bold text-amber-900 bg-amber-50/40">
                        {stat.delayCount} يوم
                      </td>
                      <td className="p-2 border text-center font-bold font-mono text-amber-800">{stat.totalDelay} د</td>
                      <td className="p-2 border text-center font-bold font-mono text-rose-800">
                        {Math.floor(stat.totalDelay / 60)} س و {stat.totalDelay % 60} د
                      </td>
                      <td className="p-2 border align-middle text-center">
                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden flex">
                          <div 
                            className={`h-1.5 rounded-full ${
                              stat.totalDelay >= 420 ? 'bg-rose-600' : stat.totalDelay >= 300 ? 'bg-amber-500' : 'bg-emerald-500'
                            }`} 
                            style={{ width: `${percentage}%` }}
                          ></div>
                        </div>
                        <span className="text-[9px] text-slate-600 block mt-0.5">
                          {stat.totalDelay >= 420 ? 'تجاوز 7 ساعات' : `${stat.totalDelay}/420 د`}
                        </span>
                      </td>
                      <td className="p-2 border text-center font-bold">
                        {isOver ? (
                          <span className="text-rose-700">مساءلة وحسم</span>
                        ) : stat.totalDelay >= 300 ? (
                          <span className="text-amber-700">تنبيه شفهي</span>
                        ) : (
                          <span className="text-slate-600">تأخير اعتيادي</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400 font-bold">
                    لا توجد بيانات تأخير صباحي مسجلة للشهر المحدد.
                  </td>
                </tr>
              )}
            </tbody>
            {delayStatsData.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2">
                  <td colSpan={2} className="p-2 border text-right">الإجمالي العام للتأخير الصباحي</td>
                  <td className="p-2 border text-center bg-amber-100 text-amber-950 font-mono font-bold">{totalDelayDaysMonth} يوم</td>
                  <td className="p-2 border text-center font-mono font-bold">{totalDelayMinutesMonth} دقيقة</td>
                  <td className="p-2 border text-center font-mono font-bold text-rose-900">{Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د</td>
                  <td colSpan={2} className="p-2 border text-center text-[10px] text-slate-500">معتمد</td>
                </tr>
              </tfoot>
            )}
          </table>

          <div className="pt-6 grid grid-cols-2 text-center text-xs font-bold text-slate-700">
            <div>
              <p>وكيل / وكيلة الشؤون التعليمية والمدرسية</p>
              <p className="mt-8 text-slate-400 font-normal">الاسم والتوقيع: ............................</p>
            </div>
            <div>
              <p>مدير / مديرة المدرسة</p>
              <p className="mt-8 text-slate-400 font-normal">الاسم والتوقيع والختم: ............................</p>
            </div>
          </div>
        </div>
      </PrintPreviewModal>

      {/* Dedicated Unrecorded Checkout Stats Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isNoCheckoutStatsPrintModalOpen}
        onClose={() => setIsNoCheckoutStatsPrintModalOpen(false)}
        title="تقرير حصر عدم تسجيل الانصراف الشهري للموظفين"
        subtitle={`عن شهر: ${chartMonth}`}
        settings={settings}
        orientation="portrait"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 text-xs font-bold p-3 bg-purple-50/70 border border-purple-200 rounded-lg text-purple-950">
            <div>
              <span className="text-[11px] text-purple-800 block">مجموع حالات عدم تسجيل الانصراف:</span>
              <span className="font-mono text-sm font-black">{totalNoCheckoutDaysMonth} حالة عدم انصراف</span>
            </div>
            <div>
              <span className="text-[11px] text-purple-800 block">الموظفون المرصودون:</span>
              <span className="font-mono text-sm font-black">{totalEmployeesWithNoCheckoutMonth} موظفاً</span>
            </div>
            <div>
              <span className="text-[11px] text-purple-800 block">نسبة الالتزام بالانصراف:</span>
              <span className="font-mono text-sm font-black text-emerald-700">
                {totalNoCheckoutDaysMonth === 0 
                  ? '100%' 
                  : `${Math.max(0, Math.round(100 - (totalEmployeesWithNoCheckoutMonth / Math.max(employees.length, 1)) * 100))}%`}
              </span>
            </div>
          </div>

          <div className="p-2 bg-slate-50 border rounded text-[11px] text-slate-600 leading-relaxed">
            <strong>تنويه نظامي:</strong> استناداً إلى لائحة الموارد البشرية والتعليمات الوزارية الخاصة بالانضباط المدرسي، يُلزم جميع منسوبي المدرسة بإثبات الانصراف بنهاية الدوام الرسمي عبر البصمة الإلكترونية لتوثيق الحضور والانصراف الفعلي.
          </div>

          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold border-b">
                <th className="p-2 border text-center w-8">م</th>
                <th className="p-2 border">اسم الموظف</th>
                <th className="p-2 border text-center bg-purple-50 text-purple-950 font-black">مجموع أيام عدم تسجيل الانصراف</th>
                <th className="p-2 border">التواريخ المرصودة</th>
                <th className="p-2 border text-center w-36">درجة المتابعة والإجراء</th>
              </tr>
            </thead>
            <tbody>
              {noCheckoutStatsData.length > 0 ? (
                noCheckoutStatsData.map((stat, index) => {
                  const isHighRepeat = stat.noCheckoutCount >= 3;
                  return (
                    <tr key={stat.employeeName} className={isHighRepeat ? 'bg-purple-50/30' : ''}>
                      <td className="p-2 border text-center">{index + 1}</td>
                      <td className="p-2 border font-bold">{stat.employeeName}</td>
                      <td className="p-2 border text-center font-bold text-purple-900 bg-purple-50/40">
                        {stat.noCheckoutCount} يوم
                      </td>
                      <td className="p-2 border text-slate-700">
                        {stat.missedDates.join('، ')}
                      </td>
                      <td className="p-2 border text-center font-bold">
                        {isHighRepeat ? (
                          <span className="text-rose-700">تكرار يستوجب مساءلة إدارية</span>
                        ) : stat.noCheckoutCount === 2 ? (
                          <span className="text-amber-700">تنبيه إداري ثانٍ</span>
                        ) : (
                          <span className="text-purple-800">تنبيه أولي ولفت نظر</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-400 font-bold">
                    لا توجد حالات عدم تسجيل انصراف مسجلة للشهر المحدد. جميع الموظفين منضبطون!
                  </td>
                </tr>
              )}
            </tbody>
            {noCheckoutStatsData.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2">
                  <td colSpan={2} className="p-2 border text-right">الإجمالي العام لحالات عدم تسجيل الانصراف</td>
                  <td className="p-2 border text-center bg-purple-100 text-purple-950 font-mono font-bold">
                    {totalNoCheckoutDaysMonth} حالة عدم انصراف
                  </td>
                  <td colSpan={2} className="p-2 border text-center text-[10px] text-slate-500">معتمد</td>
                </tr>
              </tfoot>
            )}
          </table>

          <div className="pt-6 grid grid-cols-2 text-center text-xs font-bold text-slate-700">
            <div>
              <p>مسؤول / مسؤولة الموارد البشرية والدوام</p>
              <p className="mt-8 text-slate-400 font-normal">الاسم والتوقيع: ............................</p>
            </div>
            <div>
              <p>مدير / مديرة المدرسة</p>
              <p className="mt-8 text-slate-400 font-normal">الاسم والتوقيع والختم: ............................</p>
            </div>
          </div>
        </div>
      </PrintPreviewModal>

      {/* Comparative Combined Stats Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isStatsPrintModalOpen}
        onClose={() => setIsStatsPrintModalOpen(false)}
        title="الكشف الإحصائي المقارن للتأخير وعدم تسجيل الانصراف"
        subtitle={`الشهر: ${chartMonth}`}
        settings={settings}
        orientation="portrait"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 text-xs font-bold p-3 bg-slate-50 border rounded-lg">
            <div className="text-amber-900">
              <span>مجموع أيام التأخير للشهر: </span>
              <span className="font-mono text-sm">{totalDelayDaysMonth} يوم</span>
              <span className="text-[10px] text-slate-500 font-normal"> ({totalDelayMinutesMonth} دقيقة)</span>
            </div>
            <div className="text-purple-900">
              <span>مجموع أيام عدم تسجيل الانصراف للشهر: </span>
              <span className="font-mono text-sm">{totalNoCheckoutDaysMonth} يوم</span>
            </div>
          </div>

          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border text-center">م</th>
                <th className="p-2 border">اسم الموظف</th>
                <th className="p-2 border text-center bg-amber-50 text-amber-900">مجموع أيام التأخير</th>
                <th className="p-2 border text-center bg-purple-50 text-purple-900">مجموع أيام عدم تسجيل انصراف</th>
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
                    <td className="p-2 border text-center font-bold text-amber-800">{stat.delayCount}</td>
                    <td className="p-2 border text-center font-bold text-purple-800">{stat.noCheckoutCount || 0}</td>
                    <td className="p-2 border text-center font-bold text-amber-700">{stat.totalDelay} د</td>
                    <td className="p-2 border text-center font-bold text-rose-700">
                      {Math.floor(stat.totalDelay / 60)} س و {stat.totalDelay % 60} د
                    </td>
                    <td className="p-2 border align-middle">
                      <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden flex">
                        <div 
                          className={`h-1.5 rounded-full ${
                            stat.totalDelay >= 420 ? 'bg-rose-600' : stat.totalDelay >= 300 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`} 
                          style={{ width: `${percentage}%` }}
                        ></div>
                      </div>
                      <div className="text-[8px] text-center mt-0.5 text-slate-500">
                        {stat.totalDelay >= 420 ? 'تم تجاوز 7 ساعات' : stat.totalDelay >= 300 ? 'اقترب من لفت النظر' : 'ضمن الحد المقبول'}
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
            {allStatsData.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2">
                  <td colSpan={2} className="p-2 border text-right">الإجمالي العام</td>
                  <td className="p-2 border text-center bg-amber-100 text-amber-900">{totalDelayDaysMonth} يوم</td>
                  <td className="p-2 border text-center bg-purple-100 text-purple-900">{totalNoCheckoutDaysMonth} يوم</td>
                  <td className="p-2 border text-center">{totalDelayMinutesMonth} د</td>
                  <td className="p-2 border text-center">{Math.floor(totalDelayMinutesMonth / 60)} س و {totalDelayMinutesMonth % 60} د</td>
                  <td className="p-2 border text-center text-[10px] text-slate-500">-</td>
                </tr>
              </tfoot>
            )}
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
          <table className="w-full text-right border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border">التاريخ</th>
                <th className="p-2 border">اسم الموظف</th>
                <th className="p-2 border">وقت الحضور المعتمد</th>
                <th className="p-2 border">وقت الوصول الفعلي</th>
                <th className="p-2 border">وقت الانصراف</th>
                <th className="p-2 border">دقائق التأخير</th>
                <th className="p-2 border">الحالة</th>
                <th className="p-2 border">تفاصيل وملاحظات</th>
              </tr>
            </thead>
            <tbody>
              {filteredHistory.length > 0 ? (
                filteredHistory.map(record => (
                  <tr key={record.id}>
                    <td className="p-2 border">{record.date}</td>
                    <td className="p-2 border font-bold">{record.employeeName}</td>
                    <td className="p-2 border">{record.scheduledTime}</td>
                    <td className="p-2 border font-bold text-amber-700">{record.arrivalTime}</td>
                    <td className="p-2 border font-mono">
                      {record.status === 'no_checkout' ? 'لم يسجل انصراف' : (record.departureTime || '-')}
                    </td>
                    <td className="p-2 border font-bold text-rose-700">{formatMinutes(record.delayMinutes)}</td>
                    <td className="p-2 border">{STATUS_LABELS[record.status]?.label || record.status}</td>
                    <td className="p-2 border text-slate-500">{record.reasonDetails || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="p-4 text-center text-slate-400 font-bold">لا توجد سجلات مطابقة.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>

      {/* Warning Notice Modal (Isolated for CSS Print) */}
      {noticeRecord && (
        (() => {
          const noticeTotalDelay = attendanceRecords
            .filter(r => r.employeeId === noticeRecord.employeeId)
            .reduce((sum, r) => sum + r.delayMinutes, 0);
            
          return (
        <div id="warning-notice-modal" className="fixed inset-0 z-[999] flex items-center justify-center bg-slate-900/80 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Header / Action Bar (Hidden on Print) */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center sticky top-0 z-10 print-hidden-bar">
              <h3 className="font-bold text-slate-800">إشعار لفت نظر</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const printContent = document.getElementById('warning-notice-modal-content');
                    if (printContent) {
                      const printWindow = window.open('', '_blank', 'width=800,height=900,left=200,top=100');
                      if (!printWindow) {
                        alert('الرجاء السماح بالنوافذ المنبثقة (Pop-ups) لطباعة الإشعار.');
                        return;
                      }

                      printWindow.document.write(`
                        <html dir="rtl" lang="ar">
                          <head>
                            <title>إشعار لفت نظر</title>
                            <meta charset="utf-8">
                            <script src="https://cdn.tailwindcss.com"></script>
                            <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap" rel="stylesheet">
                            <style>
                              body {
                                font-family: 'Cairo', sans-serif !important;
                                background-color: white;
                                color: #0f172a;
                                margin: 0;
                              }
                              @media print {
                                @page {
                                  size: A4 portrait;
                                  margin: 1cm;
                                }
                              }
                            </style>
                          </head>
                          <body class="p-8">
                            ${printContent.innerHTML}
                            <script>
                              window.onload = function() {
                                setTimeout(function() {
                                  window.focus();
                                  window.print();
                                  window.onafterprint = function() {
                                    window.close();
                                  };
                                  // Fallback close just in case afterprint doesn't fire
                                  setTimeout(function() { window.close(); }, 30000);
                                }, 1000);
                              };
                            </script>
                          </body>
                        </html>
                      `);
                      printWindow.document.close();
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
                  <p>الموضوع: لفت نظر</p>
                </div>
              </div>

              {/* Title */}
              <div className="text-center space-y-2 pb-4">
                <h2 className="text-2xl font-bold text-slate-900 border-b-2 border-slate-900 inline-block pb-2">إشعار لفت نظر</h2>
              </div>
              
              <div className="space-y-6 text-slate-900 text-lg leading-relaxed">
                <p className="font-bold">المكرم / {noticeRecord.employeeName} <span className="mr-4 text-slate-600 font-normal">المحترم،</span></p>
                
                <p>السلام عليكم ورحمة الله وبركاته،</p>
                
                <p className="text-justify leading-loose">
                  نظراً لتجاوزكم الحد المسموح به للتأخير الصباحي وتراكم التأخيرات لتصل إلى <span className="font-bold px-1">{Math.floor(noticeTotalDelay / 60)} ساعة و {noticeTotalDelay % 60} دقيقة</span> خلال الفترة الماضية (7 ساعات فأكثر)، 
                  حيث كان آخر تأخير مسجل في يوم <span className="font-bold px-1">{getDualDateString(noticeRecord.date)}</span>.
                </p>

                <p className="text-justify leading-loose">
                  عليه، نأمل منكم الحرص والالتزام بمواعيد الدوام الرسمي وفقاً للأنظمة والتعليمات المنظمة لذلك، وتفادي تكرار ذلك مستقبلاً لضمان سير العملية التعليمية والإدارية بالشكل المطلوب.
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
    </div>
  );
};
