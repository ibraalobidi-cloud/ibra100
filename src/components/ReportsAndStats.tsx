import React, { useState, useEffect } from 'react';
import { 
  BarChart3, FileSpreadsheet, Printer, Users, Clock, AlertCircle, Award, CheckCircle, PieChart,
  SlidersHorizontal, ArrowUp, ArrowDown, Eye, EyeOff, RotateCcw, X, GripVertical, Check, Sparkles, ShieldCheck, FileText
} from 'lucide-react';
import { Employee, TimetableSlot, MorningAttendanceRecord, SchoolSettings } from '../types';
import { ROLE_LABELS, REASON_LABELS, formatMinutes, exportToCSV } from '../utils/helpers';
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
}

export const ReportsAndStats: React.FC<ReportsAndStatsProps> = ({
  employees,
  timetableSlots,
  attendanceRecords,
  settings,
}) => {
  const [selectedMonth, setSelectedMonth] = useState<string>(new Date().toISOString().substring(0, 7));
  const [activeTab, setActiveTab] = useState<'dashboard' | 'monthly_report'>('dashboard');
  const [delayFilter, setDelayFilter] = useState<'all' | 'critical' | 'within_limit'>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isCustomizing, setIsCustomizing] = useState(false);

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
      exceedsLimit: totalMins > settings.maxAllowedMonthlyDelayMinutes,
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

  const handleExportDelayReport = () => {
    const rows = employeeDelayStats.map(stat => ({
      'اسم الموظف': stat.employee.name,
      'الرقم الوظيفي': stat.employee.nationalId,
      'التخصص': stat.employee.subject,
      'إجمالي الحصص الإسبوعية': stat.assignedSlots,
      'عدد أيام التأخير': stat.totalLateDays,
      'مجموع دقائق التأخير': stat.totalLateMinutes,
      'حالة تجاوز الحد المسموح (120 دقيقة)': stat.exceedsLimit ? 'متجاوز للحد' : 'ضمن الحد',
    }));
    exportToCSV(`تقرير_التأخير_الشهري_${selectedMonth}.csv`, rows);
  };

  const handlePrint = () => {
    setIsPrintModalOpen(true);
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
              <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي الحصص المسندة</p>
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 font-mono mt-0.5">{timetableSlots.length} حصة</h3>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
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
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">المعلمون المنضبطون تماماً</p>
                <h3 className="text-lg font-bold text-emerald-700 dark:text-emerald-400 font-mono mt-0.5">{compliantEmployees.length} معلم</h3>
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
                <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>تقرير التأخير الصباحي التراكمي لشهر ({selectedMonth})</span>
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                الحد الأقصى المسموح به شهرياً: <strong className="text-rose-600 dark:text-rose-400">{settings.maxAllowedMonthlyDelayMinutes} دقيقة</strong>
              </span>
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
                        ) : stat.exceedsLimit ? (
                          <span className="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <AlertCircle className="w-3 h-3" />
                            تجاوز الحد المسموح
                          </span>
                        ) : stat.totalLateMinutes === 0 ? (
                          <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit">
                            <Award className="w-3 h-3" />
                            منضبط تماماً
                          </span>
                        ) : (
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-full text-[10px] font-bold w-fit block">
                            ضمن الحد الطبيعي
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
              <PieChart className="w-4 h-4 text-blue-600 dark:text-blue-400" />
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
          onClick={() => setActiveTab('dashboard')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all ${
            activeTab === 'dashboard'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          لوحة الإحصائيات الشاملة
        </button>
        <button
          onClick={() => setActiveTab('monthly_report')}
          className={`px-4 py-2 font-bold text-xs rounded-xl transition-all flex items-center gap-2 ${
            activeTab === 'monthly_report'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>إصدار تقرير التأخير الشهري (PDF)</span>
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

      {activeTab === 'monthly_report' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden animate-fade-in">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">تقرير التأخير الشهري المفصل</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">يستعرض دقائق التأخير والموظفين المتجاوزين لـ 7 ساعات.</p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="month"
                value={selectedMonth}
                onChange={e => setSelectedMonth(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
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
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'all' ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  الكل
                </button>
                <button
                  onClick={() => setDelayFilter('critical')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'critical' ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  متجاوزين 7 ساعات
                </button>
                <button
                  onClick={() => setDelayFilter('within_limit')}
                  className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${delayFilter === 'within_limit' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  ضمن الحد
                </button>
              </div>
            </div>
            {delayFilter !== 'all' && (
              <span className="text-[11px] font-bold text-slate-400 bg-white dark:bg-slate-800 px-3 py-1 rounded-full border border-slate-200 dark:border-slate-700">
                {delayFilter === 'critical' 
                  ? `عدد المتجاوزين: ${employeeDelayStats.filter(s => s.totalLateMinutes >= 420).length} موظف`
                  : `عدد المتأخرين (ضمن الحد): ${employeeDelayStats.filter(s => s.totalLateMinutes < 420).length} موظف`}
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
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {employeeDelayStats
                  .filter(stat => {
                    if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                    if (delayFilter === 'within_limit') return stat.totalLateMinutes < 420;
                    return true;
                  })
                  .map((stat, index) => {
                  const isCritical = stat.totalLateMinutes >= 420; // 7 hours
                  return (
                    <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50 dark:bg-rose-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'}`}>
                      <td className="p-4 text-slate-500 dark:text-slate-400 font-mono font-bold text-center w-12">{index + 1}</td>
                      <td className={`p-4 font-bold ${isCritical ? 'text-rose-900 dark:text-rose-300' : 'text-slate-900 dark:text-slate-100'}`}>
                        {stat.employee.name}
                      </td>
                      <td className={`p-4 ${isCritical ? 'text-rose-700 dark:text-rose-400' : 'text-slate-600 dark:text-slate-400'}`}>
                        {ROLE_LABELS[stat.employee.role]} • {stat.employee.subject}
                      </td>
                      <td className={`p-4 text-center font-bold font-mono ${isCritical ? 'text-rose-800 dark:text-rose-300' : 'text-slate-800 dark:text-slate-200'}`}>
                        {stat.totalLateDays} يوم
                      </td>
                      <td className={`p-4 text-center font-bold font-mono ${isCritical ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'}`}>
                        {formatMinutes(stat.totalLateMinutes)}
                      </td>
                      <td className="p-4 text-center">
                        <div className="flex justify-center">
                          {isCritical ? (
                            <span className="bg-rose-200 dark:bg-rose-900/60 text-rose-900 dark:text-rose-200 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <AlertCircle className="w-3.5 h-3.5" />
                              تجاوز 7 ساعات (إنذار)
                            </span>
                          ) : stat.exceedsLimit ? (
                            <span className="bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <AlertCircle className="w-3.5 h-3.5" />
                              متجاوز للحد المسموح
                            </span>
                          ) : stat.totalLateMinutes === 0 ? (
                            <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-3 py-1.5 rounded-lg text-[10px] font-extrabold flex items-center gap-1.5 w-fit">
                              <Award className="w-3.5 h-3.5" />
                              منضبط تماماً
                            </span>
                          ) : (
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1.5 w-fit">
                              <CheckCircle className="w-3.5 h-3.5" />
                              ضمن الحد الطبيعي
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="التقرير الإحصائي الشامل للجاهزية والانضباط"
        subtitle={`سجل شهر: ${selectedMonth}`}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-8 print-content">
          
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
              <span>سجل التأخير الصباحي التراكمي لشهر ({selectedMonth})</span>
            </h3>
            <div className="rounded-xl border border-slate-300 overflow-hidden">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100/80 font-extrabold text-slate-800">
                    <th className="p-3 border-b border-slate-300">اسم الموظف</th>
                    <th className="p-3 border-b border-slate-300">عدد أيام التأخير</th>
                    <th className="p-3 border-b border-slate-300">مجموع الدقائق</th>
                    <th className="p-3 border-b border-slate-300 text-center">الحالة التكليفية والحد المسموح (120 د)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {employeeDelayStats
                  .filter(stat => {
                    if (delayFilter === 'critical') return stat.totalLateMinutes >= 420;
                    if (delayFilter === 'within_limit') return stat.totalLateMinutes < 420;
                    return true;
                  })
                  .map(stat => {
                    const isCritical = stat.totalLateMinutes >= 420;
                    return (
                    <tr key={stat.employee.id} className={`transition-colors ${isCritical ? 'bg-rose-50' : 'hover:bg-slate-50/50'}`}>
                      <td className={`p-3 font-bold ${isCritical ? 'text-rose-900' : 'text-slate-900'}`}>{stat.employee.name}</td>
                      <td className={`p-3 font-mono font-semibold ${isCritical ? 'text-rose-800' : 'text-slate-700'}`}>{stat.totalLateDays} يوم</td>
                      <td className={`p-3 font-mono font-semibold ${isCritical ? 'text-rose-800' : 'text-slate-700'}`}>{formatMinutes(stat.totalLateMinutes)}</td>
                      <td className="p-3 text-center">
                        {isCritical ? (
                          <span className="px-2.5 py-1 bg-rose-200 text-rose-900 font-extrabold rounded-lg text-[10px]">تجاوز 7 ساعات (إنذار)</span>
                        ) : stat.exceedsLimit ? (
                          <span className="px-2.5 py-1 bg-amber-100 text-amber-900 font-extrabold rounded-lg text-[10px]">متجاوز للحد المسموح</span>
                        ) : stat.totalLateMinutes === 0 ? (
                          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-extrabold rounded-lg text-[10px]">منضبط تماماً</span>
                        ) : (
                          <span className="px-2.5 py-1 bg-slate-100 text-slate-800 font-extrabold rounded-lg text-[10px]">ضمن الحد</span>
                        )}
                      </td>
                    </tr>
                  )})}
                </tbody>
              </table>
            </div>
          </div>
          
        </div>
      </PrintPreviewModal>
    </div>
  );
};
