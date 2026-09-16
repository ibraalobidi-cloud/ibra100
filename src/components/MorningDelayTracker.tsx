import React, { useState, useEffect } from 'react';
import { 
  Clock, AlertCircle, CheckCircle2, UserCheck, Calendar, Filter, Plus, 
  FileSpreadsheet, Search, ShieldAlert, Check, X, FileText, Printer, UserX, AlertTriangle
} from 'lucide-react';
import { MorningAttendanceRecord, Employee, SchoolSettings, DelayReasonCategory, AttendanceStatus, AcademicEvent } from '../types';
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
  academicEvents: AcademicEvent[];
  onAddRecord: (record: Omit<MorningAttendanceRecord, 'id'>) => void;
  onUpdateRecord: (record: MorningAttendanceRecord) => void;
  onDeleteRecord: (recordId: string) => void;
}

export const MorningDelayTracker: React.FC<MorningDelayTrackerProps> = ({
  attendanceRecords,
  employees,
  settings,
  academicEvents,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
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

  // Single Entry Form Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [editingRecord, setEditingRecord] = useState<MorningAttendanceRecord | null>(null);

  const [formData, setFormData] = useState({
    date: todayStr,
    employeeId: employees[0]?.id || '',
    arrivalTime: '07:30',
    status: 'late' as AttendanceStatus,
    reasonCategory: 'traffic' as DelayReasonCategory,
    reasonDetails: '',
    isApproved: true,
  });

  const currentHoliday = React.useMemo(() => {
    return academicEvents.find(
      e => e.type === 'holiday' && e.startDate <= selectedDate && (!e.endDate || e.endDate >= selectedDate)
    );
  }, [academicEvents, selectedDate]);

  const isHoliday = !!currentHoliday;

  // Calculate stats
  const selectedDateRecords = attendanceRecords.filter(r => r.date === selectedDate);

  const lateTodayCount = selectedDateRecords.filter(r => r.status === 'late' || r.status === 'excused').length;
  const onTimeTodayCount = selectedDateRecords.filter(r => r.status === 'on_time').length;

  const currentMonth = selectedDate.substring(0, 7); // YYYY-MM
  const monthlyRecords = attendanceRecords.filter(r => r.date.startsWith(currentMonth));
  const monthlyLateMinutes = monthlyRecords.reduce((acc, r) => acc + r.delayMinutes, 0);

  // Quick Gate Check-in handler
  const handleQuickRegister = (employee: Employee, arrivalTimeStr: string, status: AttendanceStatus, reasonCategory: DelayReasonCategory, reasonDetails: string, isApproved: boolean) => {
    const delayMins = calculateDelayMinutes(arrivalTimeStr, settings.morningStartTime);

    // Check if record exists for today
    const existing = attendanceRecords.find(r => r.date === selectedDate && r.employeeId === employee.id);

    const payload = {
      date: selectedDate,
      employeeId: employee.id,
      employeeName: employee.name,
      arrivalTime: arrivalTimeStr,
      scheduledTime: settings.morningStartTime,
      status: delayMins > settings.lateGracePeriodMinutes ? (status === 'on_time' ? 'late' : status) : 'on_time',
      delayMinutes: status === 'on_time' ? 0 : delayMins,
      reasonCategory,
      reasonDetails,
      isApproved,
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
      status: 'late',
      reasonCategory: 'traffic',
      reasonDetails: '',
      isApproved: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (record: MorningAttendanceRecord) => {
    setEditingRecord(record);
    setFormData({
      date: record.date,
      employeeId: record.employeeId,
      arrivalTime: record.arrivalTime,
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

    const payload = {
      date: formData.date,
      employeeId: formData.employeeId,
      employeeName: emp.name,
      arrivalTime: formData.arrivalTime,
      scheduledTime: settings.morningStartTime,
      status: formData.status,
      delayMinutes: formData.status === 'on_time' ? 0 : delayMins,
      reasonCategory: formData.reasonCategory,
      reasonDetails: formData.reasonDetails,
      isApproved: formData.isApproved,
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
      'دقائق التأخير': r.delayMinutes,
      'الحالة': STATUS_LABELS[r.status].label,
      'سبب التأخير': REASON_LABELS[r.reasonCategory],
      'تفاصيل العذر': r.reasonDetails || '-',
      'قبول العذر': r.isApproved ? 'مقبول' : 'غير مقبول',
    }));
    exportToCSV(`سجل_التأخير الصباحي_${selectedDate}.csv`, rows);
  };

  const filteredHistory = attendanceRecords.filter(r => {
    const matchesSearch = r.employeeName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = filterStatus === 'all' || r.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const { chartData, allStatsData } = React.useMemo(() => {
    const monthRecords = attendanceRecords.filter(r => r.date.startsWith(chartMonth) && r.delayMinutes > 0);
    const stats: Record<string, { employeeName: string; totalDelay: number; delayCount: number }> = {};
    
    monthRecords.forEach(r => {
      if (!stats[r.employeeId]) {
        stats[r.employeeId] = { employeeName: r.employeeName, totalDelay: 0, delayCount: 0 };
      }
      stats[r.employeeId].totalDelay += r.delayMinutes;
      stats[r.employeeId].delayCount += 1;
    });

    const sortedStats = Object.values(stats).sort((a, b) => b.totalDelay - a.totalDelay);

    return {
      allStatsData: sortedStats,
      chartData: sortedStats.slice(0, 10)
    };
  }, [attendanceRecords, chartMonth]);

  return (
    <div className="space-y-6">
      {/* Top Banner & Stats Overview */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h2 className="text-[12px] leading-[20px] font-bold text-slate-900 flex items-center gap-2">
              سجل ومتابعة التأخير الصباحي للموظفين
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              توثيق وقت الحضور الفعلي عند بوابة المدرسة، احتساب دقائق التأخير، وتدوين الأسباب والاعتذارات.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
              <Calendar className="w-4 h-4 text-emerald-600" />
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
              id="add-delay-record-btn"
              onClick={handleOpenAddModal}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل حالة تأخير</span>
            </button>
          </div>
        </div>

        {/* Analytics Mini Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
          <div className="bg-amber-50/80 p-3.5 rounded-xl border border-amber-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center font-bold">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-amber-800 font-medium">حالات التأخير بتاريخ ({getDualDateString(selectedDate)})</p>
              <p className="text-lg font-extrabold text-amber-900">{lateTodayCount} موظفين</p>
            </div>
          </div>

          <div className="bg-emerald-50/80 p-3.5 rounded-xl border border-emerald-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-emerald-800 font-medium">الحضور المنضبط اليوم</p>
              <p className="text-lg font-extrabold text-emerald-900">{onTimeTodayCount} موظف</p>
            </div>
          </div>

          <div className="bg-blue-50/80 p-3.5 rounded-xl border border-blue-200/60 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold">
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
                الوقت الرسمي المحدد لبداية الطابور: <strong className="text-emerald-700">{settings.morningStartTime} صباحاً</strong> (مهلة {settings.lateGracePeriodMinutes} دقائق)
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
                disabled={isHoliday}
              />
            </div>
          </div>

          {isHoliday ? (
            <div className="p-12 text-center flex flex-col items-center justify-center bg-emerald-50/50">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mb-4">
                <Calendar className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">إجازة رسمية: {currentHoliday?.title}</h3>
              <p className="text-sm text-slate-500 max-w-md">
                التاريخ المحدد يقع ضمن الإجازات الرسمية المعتمدة في التقويم المدرسي. تم إيقاف رصد الغياب والتأخير لهذا اليوم.
              </p>
            </div>
          ) : (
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
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        <span className="text-slate-500 font-medium">وصول:</span>
                        <input
                          type="time"
                          defaultValue={currentArrTime}
                          onBlur={e => {
                            const timeVal = e.target.value;
                            const mins = calculateDelayMinutes(timeVal, settings.morningStartTime);
                            const newStatus: AttendanceStatus = mins > settings.lateGracePeriodMinutes ? 'late' : 'on_time';
                            handleQuickRegister(
                              emp,
                              timeVal,
                              newStatus,
                              record?.reasonCategory || 'traffic',
                              record?.reasonDetails || '',
                              record?.isApproved ?? true
                            )
                          }}
                          className="font-bold text-slate-900 bg-transparent focus:outline-none"
                        />
                      </div>

                      {/* Status Indicator */}
                      {record ? (
                        <div className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 border ${STATUS_LABELS[record.status].bg} ${STATUS_LABELS[record.status].text} ${STATUS_LABELS[record.status].border}`}>
                          {record.status === 'on_time' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {record.status === 'late' && <AlertCircle className="w-3.5 h-3.5" />}
                          <span>{STATUS_LABELS[record.status].label}</span>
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
                            false
                          )
                        }}
                        className={`px-2.5 py-1 rounded-xl text-xs font-bold flex items-center gap-1 border transition-colors ${
                          record?.status === 'absent'
                            ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
                            : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                        }`}
                        title={record?.status === 'absent' ? 'إلغاء الغياب' : 'تسجيل غياب اليوم للتنبيه الفوري'}
                      >
                        <UserX className="w-3.5 h-3.5" />
                        <span>{record?.status === 'absent' ? 'غائب اليوم' : 'تسجيل غياب'}</span>
                      </button>

                      {/* Quick Reason Trigger */}
                      {record && isLate && (
                        <button
                          onClick={() => handleOpenEditModal(record)}
                          className="text-xs text-amber-700 hover:text-amber-900 font-semibold underline flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>تعديل العذر ({REASON_LABELS[record.reasonCategory]})</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
                className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700"
              >
                <option value="all">جميع الحالات</option>
                <option value="late">تأخير صباحي</option>
                <option value="on_time">حضور منتظم</option>
                <option value="excused">بعذر رسمي</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                  <th className="p-3">التاريخ</th>
                  <th className="p-3">الموظف</th>
                  <th className="p-3">وقت الوصول</th>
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
                    <td className="p-3 font-mono text-slate-700">{record.arrivalTime} ص</td>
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
                );
              })}
              </tbody>
            </table>
          </div>

          {filteredHistory.length === 0 && (
            <div className="p-8 text-center text-slate-400 text-xs">
              لا توجد سجلاّت تأخير مطابقة للبحث.
            </div>
          )}
        </div>
      )}

      {/* Mode 3: Stats */}
      {activeTab === 'stats' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-3">
            <h3 className="font-bold text-slate-900 text-sm">
              إحصائيات أكثر الموظفين تأخراً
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
                <Printer className="w-4 h-4" />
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
                  <h4 className="font-bold text-slate-900 mb-4 text-sm">تفاصيل إجمالي التأخير لجميع الموظفين ({chartMonth})</h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-right border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                          <th className="p-3">م</th>
                          <th className="p-3">اسم الموظف</th>
                          <th className="p-3 text-center">عدد مرات التأخير</th>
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
                        )
                })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-12 text-slate-400 text-xs">
                لا توجد بيانات تأخير للشهر المحدد.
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
              <h3 className="font-bold text-slate-900 text-base">
                {editingRecord ? 'تعديل حالة التأخير' : 'تسجيل حالة تأخير صباحي'}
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
                <label className="block font-medium text-slate-700 mb-1">حالة الحضور</label>
                <select
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value as AttendanceStatus })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                >
                  <option value="late">تأخير صباحي</option>
                  <option value="excused">تأخير بعذر رسمى</option>
                  <option value="on_time">منتظم</option>
                  <option value="absent">غياب اليوم</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">تفاصيل العذر والملاحظات</label>
                <textarea
                  rows={2}
                  placeholder="مثال: مراجعة المستشفى صباحاً برفق كتاب استئذان..."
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
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-medium shadow-sm"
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
                <th className="p-2 border text-center">عدد مرات التأخير</th>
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
                );
              })
              ) : (
                <tr>
                  <td colSpan={6} className="p-4 text-center text-slate-400 font-bold">لا توجد بيانات تأخير للشهر المحدد.</td>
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
        title="سجل الحضور والتأخير الصباحي للموظفين"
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
                <th className="p-2 border">دقائق التأخير</th>
                <th className="p-2 border">الحالة</th>
                <th className="p-2 border">تفاصيل العذر</th>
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
                    <td className="p-2 border font-bold text-rose-700">{formatMinutes(record.delayMinutes)}</td>
                    <td className="p-2 border">{STATUS_LABELS[record.status]?.label || record.status}</td>
                    <td className="p-2 border text-slate-500">{record.reasonDetails || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-slate-400 font-bold">لا توجد سجلات تأخير مطابقة.</td>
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
