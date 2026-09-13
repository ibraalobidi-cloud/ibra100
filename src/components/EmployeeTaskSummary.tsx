import React, { useState } from 'react';
import { 
  FileText, Search, User, CalendarDays, ShieldCheck, UserX, 
  Printer, CheckCircle2, AlertCircle, Clock, MapPin, Award, 
  Layers, Filter, ChevronLeft, Sparkles, BookOpen
} from 'lucide-react';
import { 
  Employee, TimetableSlot, SubstituteAssignment, SupervisionDuty, DayOfWeek, SchoolSettings 
} from '../types';
import { DAY_LABELS, SHIFT_LABELS, ROLE_LABELS, isTeacherRole, getDualDateString } from '../utils/helpers';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';

interface EmployeeTaskSummaryProps {
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  substituteAssignments: SubstituteAssignment[];
  supervisionDuties: SupervisionDuty[];
  settings?: SchoolSettings;
  initialSelectedEmployeeId?: string;
  onSelectTeacherForSchedule?: (teacherId: string) => void;
}

export const EmployeeTaskSummary: React.FC<EmployeeTaskSummaryProps> = ({
  employees,
  timetableSlots,
  substituteAssignments,
  supervisionDuties,
  settings = {
    schoolName: 'المدرسة السعودية',
    academicYear: '1447-1448 هـ',
    principalName: 'مدير المدرسة',
    reportPreparerName: 'معد التقرير',
    morningStartTime: '07:15',
    lateGracePeriodMinutes: 15,
    periodDurationMinutes: 45,
    totalPeriodsPerDay: 7,
    supervisionZones: [],
    enableNotifications: true,
  },
  initialSelectedEmployeeId,
  onSelectTeacherForSchedule,
}) => {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    initialSelectedEmployeeId || (employees.length > 0 ? employees[0].id : '')
  );

  React.useEffect(() => {
    if (initialSelectedEmployeeId) {
      setSelectedEmployeeId(initialSelectedEmployeeId);
    }
  }, [initialSelectedEmployeeId]);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDayFilter, setSelectedDayFilter] = useState<'all' | DayOfWeek>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'teachers' | 'admins'>('all');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Filter employee list
  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.nationalId.includes(searchTerm) ||
      emp.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.department.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (!matchesSearch) return false;
    
    if (roleFilter === 'teachers') return isTeacherRole(emp.role);
    if (roleFilter === 'admins') return !isTeacherRole(emp.role);
    return true;
  });

  const selectedEmployee = employees.find(e => e.id === selectedEmployeeId) || filteredEmployees[0] || employees[0];

  if (!selectedEmployee) {
    return (
      <div className="p-8 text-center text-slate-500 bg-white rounded-3xl border border-slate-200">
        <AlertCircle className="w-12 h-12 text-slate-400 mx-auto mb-3" />
        <p className="font-bold">لا يوجد موظفون في النظام لعرض ملخص المهام.</p>
      </div>
    );
  }

  // Calculate tasks for selected employee
  const empSlots = timetableSlots.filter(s => s.employeeId === selectedEmployee.id);
  const empSubstitutes = substituteAssignments.filter(s => s.substituteTeacherId === selectedEmployee.id);
  const empDuties = supervisionDuties.filter(d => 
    d.assignedEmployees.some(ae => ae.employeeId === selectedEmployee.id)
  );

  const totalWeeklyPeriods = empSlots.length;
  const maxQuota = selectedEmployee.maxPeriodsPerWeek || 24;
  const periodPercentage = Math.round((totalWeeklyPeriods / (maxQuota || 1)) * 100);

  // Filter slots & duties by day if day filter active
  const daysList: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];

  const handlePrintTaskSummary = () => {
    setIsPrintModalOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden print:hidden">
        <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
        
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-[12px] leading-[20px] font-bold tracking-tight">ملخص المهام والواجبات المدرسية للموظف</h2>
              <p className="text-xs text-slate-300 mt-0.5">
                استعراض شامل وشخصي لجميع الحصص الدراسية، حصص الانتظار، والمهام الإشرافية لكل موظف.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="print-employee-tasks-btn"
              onClick={handlePrintTaskSummary}
              className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-md"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة بطاقة مهام الموظف</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid: Left Selector, Right Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Employees Selector Sidebar */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200/80 dark:border-slate-800 shadow-xs space-y-4 print:hidden">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>قائمة الموظفين والمعلمين ({filteredEmployees.length})</span>
            </h3>
          </div>

          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="ابحث باسم الموظف أو التخصص..."
              className="w-full pr-9 pl-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-800 dark:text-slate-100 placeholder-slate-400"
            />
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-1.5 text-xs">
            <button
              onClick={() => setRoleFilter('all')}
              className={`px-3 py-1 rounded-lg font-semibold text-[11px] transition-colors ${
                roleFilter === 'all' ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              الكل
            </button>
            <button
              onClick={() => setRoleFilter('teachers')}
              className={`px-3 py-1 rounded-lg font-semibold text-[11px] transition-colors ${
                roleFilter === 'teachers' ? 'bg-emerald-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              المعلمون فقط
            </button>
            <button
              onClick={() => setRoleFilter('admins')}
              className={`px-3 py-1 rounded-lg font-semibold text-[11px] transition-colors ${
                roleFilter === 'admins' ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              الإداريون
            </button>
          </div>

          {/* Employees List */}
          <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1 scrollbar-thin">
            {filteredEmployees.map(emp => {
              const isSelected = emp.id === selectedEmployee.id;
              const slotsCount = timetableSlots.filter(s => s.employeeId === emp.id).length;
              const dutiesCount = supervisionDuties.filter(d => d.assignedEmployees.some(ae => ae.employeeId === emp.id)).length;

              return (
                <button
                  key={emp.id}
                  onClick={() => setSelectedEmployeeId(emp.id)}
                  className={`w-full text-right p-3 rounded-2xl transition-all border flex items-center justify-between ${
                    isSelected
                      ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 ring-2 ring-emerald-400/20 shadow-xs'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-9 h-9 rounded-xl ${emp.avatarColor || 'bg-emerald-600'} text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs`}>
                      {emp.name.charAt(0)}
                    </div>
                    <div>
                      <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">{emp.name}</h4>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">{emp.subject} • {ROLE_LABELS[emp.role]}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold rounded-md border border-emerald-200 dark:border-emerald-800" title="الحصص">
                      {slotsCount} ح
                    </span>
                    {dutiesCount > 0 && (
                      <span className="px-2 py-0.5 bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-[10px] font-bold rounded-md border border-amber-200 dark:border-amber-800" title="مناوبات">
                        {dutiesCount} م
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Employee Detailed Summary View */}
        <div className="lg:col-span-8 space-y-6">
          {/* Printable Header Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-4">
                <div className={`w-14 h-14 rounded-2xl ${selectedEmployee.avatarColor || 'bg-emerald-600'} text-white flex items-center justify-center font-extrabold text-xl shadow-md`}>
                  {selectedEmployee.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{selectedEmployee.name}</h3>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {ROLE_LABELS[selectedEmployee.role]}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-3 font-medium">
                    <span>التخصص: <strong className="text-slate-700 dark:text-slate-200">{selectedEmployee.subject}</strong></span>
                    <span>القسم: <strong className="text-slate-700 dark:text-slate-200">{selectedEmployee.department}</strong></span>
                    <span>السجل: <strong className="text-slate-700 dark:text-slate-200 font-mono">{selectedEmployee.nationalId}</strong></span>
                  </p>
                </div>
              </div>

              {/* Day Filter Toolbar */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs print:hidden">
                <button
                  onClick={() => setSelectedDayFilter('all')}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                    selectedDayFilter === 'all' ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  كامل الأسبوع
                </button>
                {daysList.map(d => (
                  <button
                    key={d}
                    onClick={() => setSelectedDayFilter(d)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold transition-all ${
                      selectedDayFilter === d ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-400 shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {DAY_LABELS[d]}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Metrics Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {/* Metric 1: Primary Classes */}
              <div className="p-4 bg-gradient-to-br from-emerald-50 to-teal-50/40 rounded-2xl border border-emerald-200/80 space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-emerald-900">
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-emerald-600" />
                    الحصص الأساسية المسندة
                  </span>
                  <span className="text-emerald-700 font-black text-sm">{totalWeeklyPeriods} / {maxQuota}</span>
                </div>
                <div className="w-full bg-emerald-200/60 rounded-full h-2 overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all ${
                      periodPercentage > 100 ? 'bg-rose-500' : periodPercentage >= 90 ? 'bg-amber-500' : 'bg-emerald-600'
                    }`} 
                    style={{ width: `${Math.min(periodPercentage, 100)}%` }} 
                  />
                </div>
                <p className="text-[11px] text-emerald-800 font-medium">
                  نسبة إشغال النصاب الأسبوعي: <strong>{periodPercentage}%</strong>
                </p>
              </div>

              {/* Metric 2: Supervision Duties */}
              <div className="p-4 bg-gradient-to-br from-amber-50 to-orange-50/40 rounded-2xl border border-amber-200/80 space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-amber-900">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    مهام الإشراف والمناوبة
                  </span>
                  <span className="text-amber-800 font-black text-sm">{empDuties.length} مهام</span>
                </div>
                <p className="text-[11px] text-amber-800 font-medium">
                  أيام الإشراف: <strong>{empDuties.map(d => DAY_LABELS[d.day]).join('، ') || 'لا توجد مناوبات'}</strong>
                </p>
              </div>

              {/* Metric 3: Substitutes */}
              <div className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50/40 rounded-2xl border border-blue-200/80 space-y-2">
                <div className="flex justify-between items-center text-xs font-bold text-blue-900">
                  <span className="flex items-center gap-1.5">
                    <UserX className="w-4 h-4 text-blue-600" />
                    حصص الانتظار البديلة
                  </span>
                  <span className="text-blue-800 font-black text-sm">{empSubstitutes.length} حصص</span>
                </div>
                <p className="text-[11px] text-blue-800 font-medium">
                  إجمالي الحصص المغطاة كبديل
                </p>
              </div>
            </div>

            {/* Section 1: Timetable Grid for selected Employee */}
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CalendarDays className="w-4.5 h-4.5 text-emerald-600" />
                  <span>جدول الحصص الأسبوعي الخاص بالمعلم</span>
                </h4>
                <span className="text-xs text-slate-500 font-medium">
                  إجمالي الحصص: {empSlots.length} حصة
                </span>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3 text-center border-r border-slate-200/60 w-20">اليوم</th>
                      {[1, 2, 3, 4, 5, 6, 7].map(p => (
                        <th key={p} className="p-3 text-center border-r border-slate-200/60">
                          الحصة {p}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {daysList
                      .filter(d => selectedDayFilter === 'all' || selectedDayFilter === d)
                      .map(d => (
                        <tr key={d} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 font-bold text-slate-800 text-center bg-slate-50 border-r border-slate-200/80">
                            {DAY_LABELS[d]}
                          </td>
                          {[1, 2, 3, 4, 5, 6, 7].map(periodNum => {
                            const slot = empSlots.find(s => s.day === d && s.periodNumber === periodNum);
                            const subSlot = empSubstitutes.find(s => s.day === d && s.periodNumber === periodNum);

                            return (
                              <td key={periodNum} className="p-2 border-r border-slate-100 align-top h-20">
                                {slot ? (
                                  <div className="bg-emerald-50 border border-emerald-200 p-2 rounded-xl h-full flex flex-col justify-between shadow-2xs">
                                    <span className="font-extrabold text-emerald-900 text-[11px] truncate">
                                      {slot.subject}
                                    </span>
                                    <span className="inline-block px-1.5 py-0.5 bg-emerald-200/60 text-emerald-950 font-bold text-[10px] rounded self-start mt-1">
                                      {slot.className}
                                    </span>
                                  </div>
                                ) : subSlot ? (
                                  <div className="bg-amber-50 border border-amber-300 p-2 rounded-xl h-full flex flex-col justify-between shadow-2xs">
                                    <span className="font-bold text-amber-900 text-[10px]">
                                      انتظار: {subSlot.className}
                                    </span>
                                    <span className="text-[9px] text-amber-700 font-medium">
                                      بديل لـ {subSlot.absentTeacherName}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="w-full h-full border border-dashed border-slate-100 rounded-xl flex items-center justify-center text-slate-300 text-[10px]">
                                    فراغ
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section 2: Supervision Duties Table */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-4.5 h-4.5 text-amber-600" />
                <span>جدول مهام الإشراف والمناوبة اليومية المكلّف بها</span>
              </h4>

              {empDuties.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 text-center text-xs text-slate-500 font-medium">
                  لا توجد مهام إشراف أو مناوبة مسندة لهذا الموظف في الجدول الحاضر.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {empDuties
                    .filter(d => selectedDayFilter === 'all' || selectedDayFilter === d.day)
                    .map(duty => {
                      const isLeader = duty.assignedEmployees.find(ae => ae.employeeId === selectedEmployee.id)?.isLeader;
                      return (
                        <div key={duty.id} className="p-3.5 bg-amber-50/60 border border-amber-200/90 rounded-2xl flex items-start justify-between gap-3 shadow-2xs">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-amber-950">{DAY_LABELS[duty.day]}</span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-200/80 text-amber-900">
                                {SHIFT_LABELS[duty.shiftType]}
                              </span>
                            </div>
                            <p className="text-xs text-amber-900 font-medium flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>الموقع/المنطقة: <strong>{duty.zone}</strong></span>
                            </p>
                          </div>

                          {isLeader && (
                            <span className="px-2.5 py-1 bg-amber-600 text-white font-extrabold text-[10px] rounded-lg shadow-2xs">
                              👑 قائد المناوبة
                            </span>
                          )}
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            {/* Section 3: Substitute Assignments list */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <UserX className="w-4.5 h-4.5 text-blue-600" />
                <span>حصص الانتظار والتغطيات المسندة لهذا الموظف</span>
              </h4>

              {empSubstitutes.length === 0 ? (
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 text-center text-xs text-slate-500 font-medium">
                  لم يتم إسناد أي حصص انتظار طارئة لهذا الموظف مؤخراً.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                      <tr>
                        <th className="p-3">التاريخ واليوم</th>
                        <th className="p-3">الحصة</th>
                        <th className="p-3">الفصل</th>
                        <th className="p-3">المعلم الغائب</th>
                        <th className="p-3">سبب الغياب</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {empSubstitutes.map(sub => (
                        <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-3 font-bold text-slate-800">{getDualDateString(sub.date)} ({DAY_LABELS[sub.day]})</td>
                          <td className="p-3 font-extrabold text-blue-700">الحصة {sub.periodNumber}</td>
                          <td className="p-3 font-bold text-slate-900">{sub.className}</td>
                          <td className="p-3 text-slate-700 font-medium">{sub.absentTeacherName}</td>
                          <td className="p-3 text-slate-500">{sub.absenceReason || 'غياب عام'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Official Footer signature for Print View */}
            <div className="pt-6 border-t border-slate-200 hidden print:block text-xs text-slate-800 space-y-4">
              <div className="flex justify-between items-center font-bold">
                <div>توقيع الموظف بالاستلام: ..............................</div>
                <div>مُعد التقرير: {settings.reportPreparerName || '..............................'}</div>
                <div>اعتماد مدير المدرسة: ..............................</div>
              </div>
              <p className="text-[10px] text-slate-500 text-center pt-2">
                وثيقة رسمية مستخرجة من نظام إدارة الجدول والمواظبة المدرسية
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title={`بطاقة المهام والواجبات المدرسية: ${selectedEmployee.name}`}
        subtitle={`الوظيفة / التخصص: ${ROLE_LABELS[selectedEmployee.role]} - ${selectedEmployee.subject || 'بدون تخصص'}`}
        settings={settings}
        orientation="portrait"
      >
        <div className="space-y-6 text-xs text-right">
          {/* Employee Info Header Box */}
          <div className="grid grid-cols-2 gap-4 border p-4 rounded-xl bg-slate-50">
            <div>
              <span className="text-slate-500 font-bold block">اسم الموظف / المعلم:</span>
              <span className="text-sm font-bold text-slate-900">{selectedEmployee.name}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block">رقم الهوية الوطنية:</span>
              <span className="text-sm font-bold text-slate-900">{selectedEmployee.nationalId || '-'}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block">المسمى الوظيفي:</span>
              <span className="font-bold text-slate-900">{ROLE_LABELS[selectedEmployee.role]}</span>
            </div>
            <div>
              <span className="text-slate-500 font-bold block">النصاب الأسبوعي:</span>
              <span className="font-bold text-emerald-800">{empSlots.length} / {selectedEmployee.maxPeriodsPerWeek || 24} حصة</span>
            </div>
          </div>

          {/* Timetable Table */}
          <div>
            <h3 className="font-bold text-sm mb-2 text-slate-800">1. جدول الحصص الأسبوعية:</h3>
            <table className="w-full text-center border-collapse">
              <thead>
                <tr className="bg-slate-100 font-bold">
                  <th className="p-2 border">اليوم / الحصة</th>
                  {[1, 2, 3, 4, 5, 6, 7].map(p => (
                    <th key={p} className="p-2 border">الحصة {p}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {daysList.map(day => (
                  <tr key={day}>
                    <td className="p-2 border font-bold bg-slate-50">{DAY_LABELS[day]}</td>
                    {[1, 2, 3, 4, 5, 6, 7].map(period => {
                      const slot = empSlots.find(s => s.day === day && s.periodNumber === period);
                      return (
                        <td key={period} className="p-2 border align-middle">
                          {slot ? (
                            <div>
                              <div className="font-bold text-emerald-900">{slot.subject}</div>
                              <div className="text-[10px] text-slate-600">{slot.className}</div>
                            </div>
                          ) : (
                            <span className="text-slate-300">-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Supervision Duties */}
          <div>
            <h3 className="font-bold text-sm mb-2 text-slate-800">2. تكليفات المناوبة والإشراف اليومي:</h3>
            {empDuties.length > 0 ? (
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="p-2 border">اليوم</th>
                    <th className="p-2 border">فترة المناوبة</th>
                    <th className="p-2 border">منطقة الإشراف</th>
                    <th className="p-2 border">الصفة في الفريق</th>
                  </tr>
                </thead>
                <tbody>
                  {empDuties.map(duty => {
                    const ae = duty.assignedEmployees.find(e => e.employeeId === selectedEmployee.id);
                    return (
                      <tr key={duty.id}>
                        <td className="p-2 border font-bold">{DAY_LABELS[duty.day]}</td>
                        <td className="p-2 border">{SHIFT_LABELS[duty.shiftType] || duty.shiftType}</td>
                        <td className="p-2 border font-bold">{duty.zone}</td>
                        <td className="p-2 border">{ae?.isLeader ? 'رئيس فرقة المناوبة ⭐' : 'عضو مناوب'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="text-slate-500 italic border p-3 rounded-xl">لا توجد تكليفات مناوبة مسجلة هذا الأسبوع.</p>
            )}
          </div>
        </div>
      </PrintPreviewModal>
    </div>
  );
};
