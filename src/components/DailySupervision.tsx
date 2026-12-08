import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Eye,
  CheckCheck,
  ArrowLeftRight,
  Timer,
  CalendarRange,
  PlusCircle,
  Wand2,
  BellRing,
  Trash2, 
  Printer, 
  XCircle, 
  UserRoundPlus, 
  UserCheck, 
  AlertTriangle,
  Search,
  Users,
  Building2,
  Bus,
  Sun,
  Utensils,
  Award,
  Edit2,
  X,
  Bell
} from 'lucide-react';
import { 
  Employee, 
  SupervisionDuty, 
  DailySupervisionLog, 
  DayOfWeek, 
  SchoolSettings 
} from '../types';
import { DAYS_MAP, isTeacherRole } from '../utils/helpers';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';

interface DailySupervisionProps {
  employees: Employee[];
  supervisionDuties: SupervisionDuty[];
  supervisionLogs: DailySupervisionLog[];
  settings: SchoolSettings;
  userRole?: string;
  onAddDuty: (duty: Omit<SupervisionDuty, 'id'>) => void;
  onDeleteDuty: (dutyId: string) => void;
  onClearDuties?: () => void;
  onUpdateLogStatus: (
    dutyId: string, 
    employeeId: string, 
    date: string, 
    day: DayOfWeek, 
    zone: string, 
    shiftType: string,
    status: 'present' | 'absent' | 'substituted', 
    substituteEmployeeId?: string, 
    substituteEmployeeName?: string,
    notes?: string
  ) => void;
  onOpenNotifications?: () => void;
  onSimulate30MinDutyAlert?: () => void;
  enable30MinDutyAlert?: boolean;
}

const SHIFT_TYPES_MAP: Record<string, { label: string; icon: any; color: string; badgeBg: string }> = {
  morning_assembly: { 
    label: 'طابور الصباح والاصطفاف', 
    icon: Sun, 
    color: 'text-amber-600',
    badgeBg: 'bg-amber-50 text-amber-800 border-amber-200' 
  },
  first_recess: { 
    label: 'الفسحة الأولى', 
    icon: Utensils, 
    color: 'text-emerald-600',
    badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200' 
  },
  second_recess: { 
    label: 'الفسحة الثانية', 
    icon: Utensils, 
    color: 'text-teal-600',
    badgeBg: 'bg-teal-50 text-teal-800 border-teal-200' 
  },
  dismissal: { 
    label: 'الانصراف وركوب الحافلات', 
    icon: Bus, 
    color: 'text-indigo-600',
    badgeBg: 'bg-indigo-50 text-indigo-800 border-indigo-200' 
  },
  general_corridors: { 
    label: 'الإشراف العام والممرات', 
    icon: Building2, 
    color: 'text-slate-600',
    badgeBg: 'bg-slate-100 text-slate-800 border-slate-200' 
  },
  daily_admin_supervision: {
    label: 'الإشراف اليومي (إداريين)',
    icon: ShieldCheck,
    color: 'text-rose-600',
    badgeBg: 'bg-rose-50 text-rose-800 border-rose-200'
  }
};

const DAYS: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

export const DailySupervision: React.FC<DailySupervisionProps> = ({
  employees,
  supervisionDuties,
  supervisionLogs,
  settings,
  userRole,
  onAddDuty,
  onDeleteDuty,
  onClearDuties,
  onUpdateLogStatus,
  onOpenNotifications,
  onSimulate30MinDutyAlert,
  enable30MinDutyAlert = true,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // Helper to get day name from date string
  const getDayFromDate = (dateStr: string): DayOfWeek => {
    const d = new Date(dateStr);
    const dayIndex = d.getDay(); // 0 is Sunday
    const days: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
    if (dayIndex >= 0 && dayIndex <= 4) {
      return days[dayIndex];
    }
    return 'Sunday';
  };

  const isAdmin = !isTeacherRole(userRole || 'teacher');

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(getDayFromDate(selectedDate));
  const [activeTab, setActiveTab] = useState<'daily_check' | 'weekly_matrix' | 'admin_supervision'>('daily_check');
  const [printType, setPrintType] = useState<'none' | 'daily' | 'weekly'>('none');

  // Add duty modal state
  const [isAddDutyModalOpen, setIsAddDutyModalOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [newShiftType, setNewShiftType] = useState<SupervisionDuty['shiftType']>('morning_assembly');
  const [newZone, setNewZone] = useState('');
  const [newSelectedEmployees, setNewSelectedEmployees] = useState<{ employeeId: string; isLeader: boolean }[]>([]);
  const [newNotes, setNewNotes] = useState('');

  // Substitute modal for duty
  const [substituteModalDutyId, setSubstituteModalDutyId] = useState<string | null>(null);
  const [substituteModalEmpId, setSubstituteModalEmpId] = useState<string | null>(null);
  const [selectedSubTeacherId, setSelectedSubTeacherId] = useState<string>('');

  // Filter employees
  const availableEmployeesAddModal = newShiftType === 'daily_admin_supervision'
    ? employees.filter(e => !isTeacherRole(e.role))
    : employees.filter(e => isTeacherRole(e.role));
    
  const substituteDuty = supervisionDuties.find(d => d.id === substituteModalDutyId);
  const availableEmployeesSubModal = substituteDuty?.shiftType === 'daily_admin_supervision'
    ? employees.filter(e => !isTeacherRole(e.role))
    : employees.filter(e => isTeacherRole(e.role));

  // Duties for selected day
  const dayDuties = supervisionDuties.filter(d => d.day === selectedDay);
  
  const displayedDuties = activeTab === 'admin_supervision'
    ? dayDuties.filter(d => d.shiftType === 'daily_admin_supervision')
    : dayDuties.filter(d => d.shiftType !== 'daily_admin_supervision');

  // Today's logs
  const todaysLogs = supervisionLogs.filter(l => l.date === selectedDate);

  useEffect(() => {
    if (!isAdmin && activeTab === 'admin_supervision') {
      setActiveTab('daily_check');
    }
  }, [isAdmin, activeTab]);

  const handleOpenAddModal = () => {
    setNewShiftType(activeTab === 'admin_supervision' ? 'daily_admin_supervision' : 'morning_assembly');
    setNewZone('');
    setNewSelectedEmployees([]);
    setNewNotes('');
    setIsAddDutyModalOpen(true);
  };

  const handleAddEmployeeToDuty = (empId: string) => {
    if (!empId) return;
    if (newSelectedEmployees.some(e => e.employeeId === empId)) return;
    const isFirst = newSelectedEmployees.length === 0;
    setNewSelectedEmployees(prev => [...prev, { employeeId: empId, isLeader: isFirst }]);
  };

  const handleRemoveEmployeeFromDuty = (empId: string) => {
    setNewSelectedEmployees(prev => prev.filter(e => e.employeeId !== empId));
  };

  const handleToggleLeader = (empId: string) => {
    setNewSelectedEmployees(prev =>
      prev.map(e => ({
        ...e,
        isLeader: e.employeeId === empId ? !e.isLeader : false,
      }))
    );
  };

  const handleSubmitNewDuty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newZone.trim() || newSelectedEmployees.length === 0) return;

    const assignedEmployees = newSelectedEmployees.map(item => {
      const emp = employees.find(e => e.id === item.employeeId);
      return {
        employeeId: item.employeeId,
        employeeName: emp ? emp.name : 'معلم',
        isLeader: item.isLeader,
      };
    });

    onAddDuty({
      day: selectedDay,
      shiftType: newShiftType,
      zone: newZone,
      assignedEmployees,
      notes: newNotes,
    });

    setIsAddDutyModalOpen(false);
  };

  const handlePrint = () => {
    setPrintType(activeTab === 'daily_check' ? 'daily' : 'weekly');
  };

  // Metrics
  const totalAssignedSupervisorsToday = dayDuties.reduce((acc, d) => acc + d.assignedEmployees.length, 0);
  const presentCountToday = todaysLogs.filter(l => l.status === 'present').length;
  const substitutedCountToday = todaysLogs.filter(l => l.status === 'substituted').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-emerald-50/80 via-white to-white dark:from-slate-800/60 dark:via-slate-900 dark:to-slate-900 rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs font-semibold mb-1">
            <Wand2 className="w-4 h-4" />
            <span>نظام ضبط جودة الإشراف المدرسي</span>
          </div>
          <h2 className="text-[12px] leading-[20px] font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">جدول المناوبة والإشراف اليومي</h2>
          <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm mt-1">
            متابعة مناوبة الموظفين في الطابور والفسحة والانصراف وتوزيع مناطق الإشراف المدرسية
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {onSimulate30MinDutyAlert && (
            <button
              onClick={onSimulate30MinDutyAlert}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
              title="تجربة إرسال إشعار تذكير مخصص للمعلم قبل مناوبته بـ 30 دقيقة"
              id="simulate-30m-duty-alert-btn"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-100" />
              <span>تجربة تذكير 30د للمناوبة</span>
            </button>
          )}

          {onOpenNotifications && (
            <button
              onClick={onOpenNotifications}
              className="px-3.5 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              title="ضبط إشعارات وتذكيرات المناوبة الإشرافية بـ 30 دقيقة"
            >
              <Eye className="w-4 h-4 text-amber-500" />
              <span>إشعارات 30د {enable30MinDutyAlert ? 'مفعلة' : 'معطلة'}</span>
            </button>
          )}

          <button
            onClick={handleOpenAddModal}
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-colors shadow-sm"
            id="add-supervision-duty-btn"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة منطقة / تكليف مناوبة جديد</span>
          </button>

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors"
            id="print-supervision-btn"
          >
            <Printer className="w-4 h-4" />
            <span>طباعة الجدول</span>
          </button>
        </div>
      </div>

      {/* Top Metrics & Date Controls */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">إجمالي مكلفي اليوم</span>
            <span className="text-xl font-bold text-slate-900">{totalAssignedSupervisorsToday} مناوب</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
            <CheckCheck className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">تأكيد الحضور للمناوبة</span>
            <span className="text-xl font-bold text-emerald-700">{presentCountToday} معلم</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200/60 flex items-center justify-center font-bold">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <div>
            <span className="text-xs text-slate-500 font-medium block">البدلاء المغطون</span>
            <span className="text-xl font-bold text-slate-900">{substitutedCountToday} بديل</span>
          </div>
        </div>

        {/* Date Selector & View Switcher */}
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
            <span className="px-3 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold flex items-center">
              {DAYS_MAP[selectedDay]?.ar}
            </span>
          </div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border-b border-slate-200 pb-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setActiveTab('daily_check')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'daily_check'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <Timer className="w-4 h-4" />
            <span>متابعة مناوبة اليوم ({DAYS_MAP[selectedDay]?.ar})</span>
          </button>
          {isAdmin && (
            <button
              onClick={() => setActiveTab('admin_supervision')}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                activeTab === 'admin_supervision'
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Eye className="w-4 h-4" />
              <span>الإشراف اليومي (إداريين)</span>
            </button>
          )}
          <button
            onClick={() => setActiveTab('weekly_matrix')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
              activeTab === 'weekly_matrix'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
            }`}
          >
            <CalendarRange className="w-4 h-4" />
            <span>جدول المناوبة الأسبوعي العام</span>
          </button>
        </div>

        {/* Day Selector pills */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 max-w-full overflow-x-auto self-start lg:self-auto">
          {DAYS.map(day => (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                selectedDay === day
                  ? 'bg-white text-emerald-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {DAYS_MAP[day]?.ar}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1 & 3: Daily Check & Admin Supervision Roster */}
      {(activeTab === 'daily_check' || activeTab === 'admin_supervision') && (
        <div className="space-y-6">
          <div className="hidden print:block text-center border-b border-slate-300 pb-4">
            <h1 className="text-xl font-bold">{settings.schoolName}</h1>
            <h2 className="text-lg font-bold text-slate-800 mt-1">
              {activeTab === 'admin_supervision' ? 'جدول الإشراف اليومي للإداريين - يوم' : 'جدول وكشف المناوبة والإشراف اليومي - يوم'} {DAYS_MAP[selectedDay]?.ar} ({selectedDate})
            </h2>
          </div>

          {displayedDuties.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <ShieldCheck className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-sm font-bold text-slate-800">لا يوجد مناوبات مسجلة ليوم {DAYS_MAP[selectedDay]?.ar}</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                انقر على زر "إضافة منطقة / تكليف مناوبة جديد" لتحديد مناطق المناوبة وتعيين الموظفين المناوبين لهذا اليوم.
              </p>
              <button
                onClick={handleOpenAddModal}
                className="mt-2 px-4 py-2 bg-emerald-600 text-white font-bold rounded-xl text-xs inline-flex items-center gap-1 hover:bg-emerald-500"
              >
                <PlusCircle className="w-4 h-4" />
                <span>إضافة تكليف مناوبة</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {displayedDuties.map(duty => {
                const shiftConfig = SHIFT_TYPES_MAP[duty.shiftType] || SHIFT_TYPES_MAP.general_corridors;
                const ShiftIcon = shiftConfig.icon;

                return (
                  <div 
                    key={duty.id} 
                    className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden flex flex-col justify-between"
                  >
                    <div>
                      {/* Card Header */}
                      <div className="p-4 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={`p-2 rounded-xl bg-white border border-slate-200 ${shiftConfig.color}`}>
                            <ShiftIcon className="w-4 h-4" />
                          </div>
                          <div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${shiftConfig.badgeBg}`}>
                              {shiftConfig.label}
                            </span>
                            <h3 className="font-bold text-slate-900 text-sm mt-1">{duty.zone}</h3>
                          </div>
                        </div>

                        <button
                          onClick={() => onDeleteDuty(duty.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors print:hidden"
                          title="حذف هذا التكليف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Card Content: Assigned Supervisors List */}
                      <div className="p-4 space-y-3">
                        <p className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          <span>الموظفون المناوبون المكلفون:</span>
                        </p>

                        <div className="space-y-2">
                          {duty.assignedEmployees.map(emp => {
                            const logEntry = todaysLogs.find(
                              l => l.dutyId === duty.id && l.employeeId === emp.employeeId
                            );
                            const currentStatus = logEntry?.status || 'present';

                            return (
                              <div
                                key={emp.employeeId}
                                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-all ${
                                  currentStatus === 'present'
                                    ? 'bg-emerald-50/40 border-emerald-200/80'
                                    : currentStatus === 'substituted'
                                    ? 'bg-indigo-50/40 border-indigo-200/80'
                                    : 'bg-rose-50/40 border-rose-200/80'
                                }`}
                              >
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900 text-xs">{emp.employeeName}</span>
                                    {emp.isLeader && (
                                      <span className="bg-amber-100 text-amber-800 text-[9px] font-bold px-1.5 py-0.2 rounded border border-amber-200 flex items-center gap-0.5">
                                        <Award className="w-2.5 h-2.5" />
                                        <span>رئيس المناوبة</span>
                                      </span>
                                    )}
                                  </div>

                                  {logEntry?.status === 'substituted' && (
                                    <p className="text-[11px] text-indigo-700 font-semibold mt-0.5">
                                      🔄 تم تغطيتها بواسطة البديل: {logEntry.substituteEmployeeName}
                                    </p>
                                  )}
                                </div>

                                {/* Status Controls */}
                                <div className="flex items-center gap-1 print:hidden">
                                  <button
                                    onClick={() => 
                                      onUpdateLogStatus(
                                        duty.id, 
                                        emp.employeeId, 
                                        selectedDate, 
                                        selectedDay, 
                                        duty.zone, 
                                        duty.shiftType, 
                                        'present'
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                                      currentStatus === 'present'
                                        ? 'bg-emerald-600 text-white shadow-2xs'
                                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    <CheckCheck className="w-3 h-3" />
                                    <span>حاضر</span>
                                  </button>

                                  <button
                                    onClick={() => {
                                      setSubstituteModalDutyId(duty.id);
                                      setSubstituteModalEmpId(emp.employeeId);
                                      setSelectedSubTeacherId('');
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                                      currentStatus === 'substituted'
                                        ? 'bg-indigo-600 text-white shadow-2xs'
                                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    <UserCheck className="w-3 h-3" />
                                    <span>بديل</span>
                                  </button>

                                  <button
                                    onClick={() => 
                                      onUpdateLogStatus(
                                        duty.id, 
                                        emp.employeeId, 
                                        selectedDate, 
                                        selectedDay, 
                                        duty.zone, 
                                        duty.shiftType, 
                                        'absent'
                                      )
                                    }
                                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
                                      currentStatus === 'absent'
                                        ? 'bg-rose-600 text-white shadow-2xs'
                                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    <XCircle className="w-3 h-3" />
                                    <span>غائب</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {duty.notes && (
                      <div className="p-3 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-600 italic">
                        📌 {duty.notes}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Printable Signatures Footer */}
          <div className="hidden print:flex justify-between text-xs text-center border-t border-slate-300 pt-8 mt-12">
            <div>
              <p className="font-bold mb-8">رئيس لجنة الإشراف والمناوبة</p>
              <p>.......................................</p>
            </div>
            <div>
              <p className="font-bold mb-8">وكيل المدرس للشؤون المدرسية</p>
              <p>.......................................</p>
            </div>
            <div>
              <p className="font-bold mb-8">مدير المدرسة</p>
              <p>.......................................</p>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Weekly Roster Matrix */}
      {activeTab === 'weekly_matrix' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:shadow-none print:border-none">
          <div className="p-4 bg-gradient-to-l from-emerald-800 to-emerald-950 text-white flex justify-between items-center">
            <div>
              <h3 className="font-bold text-sm">جدول توزيع المناوبة والاشراف المالي الأسبوعي</h3>
              <p className="text-xs text-slate-400 mt-0.5">جدول شامل لتكليفات جميع أيام الأسبوع</p>
            </div>
            <div className="flex items-center gap-2">
              {onClearDuties && (
                <button
                  onClick={() => {
                    setIsClearConfirmOpen(true);
                  }}
                  className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg print:hidden flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>تفريغ الجدول</span>
                </button>
              )}
              <button
                onClick={handlePrint}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg print:hidden"
              >
                طباعة الجدول الأسبوعي
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-800 border-b border-slate-200">
                  <th className="p-3 border-l border-slate-200 w-32 font-bold text-center">اليوم الأسبوعي</th>
                  <th className="p-3 border-l border-slate-200 font-bold">طابور الصباح</th>
                  <th className="p-3 border-l border-slate-200 font-bold">الفسحة الأولى</th>
                  <th className="p-3 border-l border-slate-200 font-bold">الفسحة الثانية</th>
                  <th className="p-3 border-l border-slate-200 font-bold">الانصراف والحافلات</th>
                  <th className="p-3 border-l border-slate-200 font-bold bg-rose-50 text-rose-800">الإشراف (إداريين)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {DAYS.map(day => {
                  const dutiesForDay = supervisionDuties.filter(d => d.day === day);
                  const morningDuties = dutiesForDay.filter(d => d.shiftType === 'morning_assembly');
                  const firstRecessDuties = dutiesForDay.filter(d => d.shiftType === 'first_recess');
                  const secondRecessDuties = dutiesForDay.filter(d => d.shiftType === 'second_recess');
                  const dismissalDuties = dutiesForDay.filter(d => d.shiftType === 'dismissal');
                  const adminSupervisionDuties = dutiesForDay.filter(d => d.shiftType === 'daily_admin_supervision');

                  return (
                    <tr key={day} className="hover:bg-slate-50/80 transition-colors">
                      <td className="p-3 font-bold text-slate-900 bg-slate-50 text-center border-l border-slate-200">
                        {DAYS_MAP[day]?.ar}
                      </td>

                      {/* Morning */}
                      <td className="p-3 border-l border-slate-200 align-top">
                        {morningDuties.length === 0 ? (
                          <span className="text-slate-300 italic text-[11px]">- لا يوجد -</span>
                        ) : (
                          morningDuties.map(d => (
                            <div key={d.id} className="mb-2 last:mb-0">
                              <p className="font-semibold text-amber-800 text-[11px]">{d.zone}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {d.assignedEmployees.map(e => (
                                  <span key={e.employeeId} className="bg-amber-50 text-amber-900 border border-amber-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {e.employeeName} {e.isLeader ? '(رئيس)' : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </td>

                      {/* First Recess */}
                      <td className="p-3 border-l border-slate-200 align-top">
                        {firstRecessDuties.length === 0 ? (
                          <span className="text-slate-300 italic text-[11px]">- لا يوجد -</span>
                        ) : (
                          firstRecessDuties.map(d => (
                            <div key={d.id} className="mb-2 last:mb-0">
                              <p className="font-semibold text-emerald-800 text-[11px]">{d.zone}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {d.assignedEmployees.map(e => (
                                  <span key={e.employeeId} className="bg-emerald-50 text-emerald-900 border border-emerald-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {e.employeeName} {e.isLeader ? '(رئيس)' : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </td>

                      {/* Second Recess */}
                      <td className="p-3 border-l border-slate-200 align-top">
                        {secondRecessDuties.length === 0 ? (
                          <span className="text-slate-300 italic text-[11px]">- لا يوجد -</span>
                        ) : (
                          secondRecessDuties.map(d => (
                            <div key={d.id} className="mb-2 last:mb-0">
                              <p className="font-semibold text-teal-800 text-[11px]">{d.zone}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {d.assignedEmployees.map(e => (
                                  <span key={e.employeeId} className="bg-teal-50 text-teal-900 border border-teal-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {e.employeeName} {e.isLeader ? '(رئيس)' : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </td>

                      {/* Dismissal */}
                      <td className="p-3 border-l border-slate-200 align-top">
                        {dismissalDuties.length === 0 ? (
                          <span className="text-slate-300 italic text-[11px]">- لا يوجد -</span>
                        ) : (
                          dismissalDuties.map(d => (
                            <div key={d.id} className="mb-2 last:mb-0">
                              <p className="font-semibold text-indigo-800 text-[11px]">{d.zone}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {d.assignedEmployees.map(e => (
                                  <span key={e.employeeId} className="bg-indigo-50 text-indigo-900 border border-indigo-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {e.employeeName} {e.isLeader ? '(رئيس)' : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </td>

                      {/* Admin Supervision */}
                      <td className="p-3 align-top bg-rose-50/30">
                        {adminSupervisionDuties.length === 0 ? (
                          <span className="text-slate-300 italic text-[11px]">- لا يوجد -</span>
                        ) : (
                          adminSupervisionDuties.map(d => (
                            <div key={d.id} className="mb-2 last:mb-0">
                              <p className="font-semibold text-rose-800 text-[11px]">{d.zone}</p>
                              <div className="flex flex-wrap gap-1 mt-1">
                                {d.assignedEmployees.map(e => (
                                  <span key={e.employeeId} className="bg-rose-50 text-rose-900 border border-rose-200 px-1.5 py-0.5 rounded text-[10px] font-bold">
                                    {e.employeeName} {e.isLeader ? '(رئيس)' : ''}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))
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

      {/* Modal: Add New Supervision Duty */}
      {isAddDutyModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>إضافة منطقة وتكليف مناوبة جديد ليوم ({DAYS_MAP[selectedDay]?.ar})</span>
              </h3>
              <button
                onClick={() => setIsAddDutyModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNewDuty} className="space-y-4 text-xs">
              <div>
                <label className="font-bold text-slate-700 block mb-1">فترة المناوبة / الإشراف:</label>
                <select
                  value={newShiftType}
                  onChange={(e) => setNewShiftType(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-emerald-500"
                >
                  <option value="morning_assembly">طابور الصباح والاصطفاف</option>
                  <option value="first_recess">الفسحة الأولى</option>
                  <option value="second_recess">الفسحة الثانية</option>
                  <option value="dismissal">الانصراف وركوب الحافلات</option>
                  <option value="general_corridors">الإشراف العام والممرات</option>
                  <option value="daily_admin_supervision">الإشراف اليومي (إداريين)</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">اسم المنطقة / الموقع:</label>
                <input
                  type="text"
                  required
                  placeholder="مثلاً: الساحة الجنوبية والمقصف، أو الممرات والمختبرات"
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">تحديد الموظفين المناوبين:</label>
                <div className="flex gap-2 mb-2">
                  <select
                    onChange={(e) => {
                      handleAddEmployeeToDuty(e.target.value);
                      e.target.value = '';
                    }}
                    className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="">-- اضغط لاختيار موظف وإضافته للتكليف --</option>
                    {availableEmployeesAddModal.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subject})
                      </option>
                    ))}
                  </select>
                </div>

                {newSelectedEmployees.length > 0 && (
                  <div className="space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-[11px] text-slate-500 block mb-1">الموظفون المضافون:</span>
                    {newSelectedEmployees.map(item => {
                      const emp = employees.find(e => e.id === item.employeeId);
                      return (
                        <div
                          key={item.employeeId}
                          className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-slate-200"
                        >
                          <span className="font-bold text-slate-800">{emp?.name}</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleLeader(item.employeeId)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all ${
                                item.isLeader
                                  ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {item.isLeader ? '★ رئيس المناوبة' : 'جعله رئيساً'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveEmployeeFromDuty(item.employeeId)}
                              className="text-rose-500 hover:text-rose-700 p-0.5"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">تعليمات وتوجيهات الإشراف (اختياري):</label>
                <textarea
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="أي ملاحظات أو مهام خاصة للمناوبة..."
                  rows={2}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-medium text-slate-800 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddDutyModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={newSelectedEmployees.length === 0 || !newZone.trim()}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold rounded-xl"
                >
                  حفظ التكليف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Select Substitute Supervisor */}
      {substituteModalDutyId && substituteModalEmpId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 shadow-xl">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-indigo-600" />
                <span>تحديد معلم بديل للمناوبة</span>
              </h3>
              <button
                onClick={() => {
                  setSubstituteModalDutyId(null);
                  setSubstituteModalEmpId(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <p className="text-slate-600">
                اختر المعلم الذي سيقوم بالتغطية والحلول بدلاً من المعلم (
                <strong className="text-slate-900">
                  {employees.find(e => e.id === substituteModalEmpId)?.name}
                </strong>
                ) اليوم:
              </p>

              <div>
                <label className="font-bold text-slate-700 block mb-1">المكلف البديل:</label>
                <select
                  value={selectedSubTeacherId}
                  onChange={(e) => setSelectedSubTeacherId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">-- اختر الموظف البديل --</option>
                  {availableEmployeesSubModal
                    .filter(t => t.id !== substituteModalEmpId)
                    .map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.subject})
                      </option>
                    ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setSubstituteModalDutyId(null);
                    setSubstituteModalEmpId(null);
                  }}
                  className="px-3 py-1.5 text-xs font-bold text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const duty = supervisionDuties.find(d => d.id === substituteModalDutyId);
                    const subTeacher = employees.find(e => e.id === selectedSubTeacherId);
                    if (duty && subTeacher && substituteModalEmpId) {
                      onUpdateLogStatus(
                        duty.id,
                        substituteModalEmpId,
                        selectedDate,
                        selectedDay,
                        duty.zone,
                        duty.shiftType,
                        'substituted',
                        subTeacher.id,
                        subTeacher.name
                      );
                    }
                    setSubstituteModalDutyId(null);
                    setSubstituteModalEmpId(null);
                    setSelectedSubTeacherId('');
                  }}
                  disabled={!selectedSubTeacherId}
                  className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
                >
                  تأكيد البديل
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={printType !== 'none'}
        onClose={() => setPrintType('none')}
        title={printType === 'daily' ? `جدول المناوبة والإشراف اليومي - يوم ${DAYS_MAP[selectedDay]?.ar || selectedDay}` : 'جدول توزيع المناوبة والاشراف الأسبوعي'}
        subtitle={printType === 'daily' ? `التاريخ: ${selectedDate}` : 'لوحة إعلانات المدرسة'}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-4">
          {printType === 'daily' ? (
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 font-bold">
                  <th className="p-2 border">فترة المناوبة</th>
                  <th className="p-2 border">منطقة الإشراف</th>
                  <th className="p-2 border">الموظف المكلف</th>
                  <th className="p-2 border">المشرف المسؤول (رئيس الفرقة)</th>
                  <th className="p-2 border">حالة الحضور والإنجاز</th>
                </tr>
              </thead>
              <tbody>
                {displayedDuties.map(duty => {
                  const shiftInfo = SHIFT_TYPES_MAP[duty.shiftType] || { label: duty.shiftType };
                  return duty.assignedEmployees.map((ae, idx) => {
                    const log = todaysLogs.find(l => l.dutyId === duty.id && l.employeeId === ae.employeeId);
                    const statusText = log?.status === 'present' ? 'حاضر' : log?.status === 'substituted' ? `بديل (${log.substituteEmployeeName})` : log?.status === 'absent' ? 'غائب' : 'في الانتظار';
                    return (
                      <tr key={`${duty.id}-${ae.employeeId}`}>
                        {idx === 0 && (
                          <>
                            <td className="p-2 border font-bold bg-slate-50" rowSpan={duty.assignedEmployees.length}>
                              {shiftInfo.label}
                            </td>
                            <td className="p-2 border font-bold" rowSpan={duty.assignedEmployees.length}>
                              {duty.zone}
                            </td>
                          </>
                        )}
                        <td className="p-2 border font-bold">{ae.employeeName}</td>
                        <td className="p-2 border">{ae.isLeader ? 'رئيس فرقة المناوبة ⭐' : 'عضو مناوب'}</td>
                        <td className="p-2 border font-bold">{statusText}</td>
                      </tr>
                    );
                  });
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full border-collapse text-right text-[11px]">
              <thead>
                <tr className="bg-slate-100 text-slate-800">
                  <th className="p-2 border w-24 font-bold text-center">اليوم</th>
                  <th className="p-2 border font-bold">طابور الصباح</th>
                  <th className="p-2 border font-bold">الفسحة الأولى</th>
                  <th className="p-2 border font-bold">الفسحة الثانية</th>
                  <th className="p-2 border font-bold">الانصراف والحافلات</th>
                  <th className="p-2 border font-bold bg-slate-200">الإشراف (إداريين)</th>
                </tr>
              </thead>
              <tbody>
                {(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'] as const).map(day => {
                  const dutiesForDay = supervisionDuties.filter(d => d.day === day);
                  const morningDuties = dutiesForDay.filter(d => d.shiftType === 'morning_assembly');
                  const firstRecessDuties = dutiesForDay.filter(d => d.shiftType === 'first_recess');
                  const secondRecessDuties = dutiesForDay.filter(d => d.shiftType === 'second_recess');
                  const dismissalDuties = dutiesForDay.filter(d => d.shiftType === 'dismissal');
                  const adminSupervisionDuties = dutiesForDay.filter(d => d.shiftType === 'daily_admin_supervision');
                  
                  const renderDutyCell = (duties: typeof supervisionDuties) => (
                    <td className="p-2 border align-top">
                      {duties.length > 0 ? (
                        <div className="space-y-1.5">
                          {duties.map(d => (
                            <div key={d.id} className="border border-slate-200 rounded p-1 bg-white">
                              <div className="text-[10px] font-bold text-emerald-800 border-b border-slate-100 pb-0.5 mb-0.5">{d.zone}</div>
                              <div className="text-[9px] space-y-0.5 leading-tight">
                                {d.assignedEmployees.map(ae => (
                                  <div key={ae.employeeId} className={ae.isLeader ? 'font-bold text-slate-900' : 'text-slate-600'}>
                                    {ae.employeeName} {ae.isLeader && '⭐'}
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 text-center py-2">-</div>
                      )}
                    </td>
                  );

                  return (
                    <tr key={day} className="bg-white hover:bg-slate-50 transition-colors">
                      <td className="p-2 font-bold text-slate-900 bg-slate-50 text-center border">
                        {DAYS_MAP[day]?.ar}
                      </td>
                      {renderDutyCell(morningDuties)}
                      {renderDutyCell(firstRecessDuties)}
                      {renderDutyCell(secondRecessDuties)}
                      {renderDutyCell(dismissalDuties)}
                      {renderDutyCell(adminSupervisionDuties)}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </PrintPreviewModal>

      {/* Clear Confirmation Modal */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl text-right">
            <h3 className="text-xl font-bold text-slate-900">تأكيد تفريغ الجدول</h3>
            <p className="text-slate-600 text-sm">
              هل أنت متأكد من رغبتك في تفريغ جدول المناوبات بالكامل؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors text-xs"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  if(onClearDuties) onClearDuties();
                  setIsClearConfirmOpen(false);
                }}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-colors shadow-xs text-xs"
              >
                تأكيد التفريغ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
