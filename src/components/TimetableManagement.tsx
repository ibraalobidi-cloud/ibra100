import React, { useState } from 'react';
import { 
  CalendarRange, PlusCircle, Trash2, AlertTriangle, Printer, Filter, CheckCheck, UserCheck, BookOpen, X, LayoutGrid, List, Wand2, RefreshCw, Zap, Sliders, ShieldCheck, Search
} from 'lucide-react';
import { TimetableSlot, Employee, Classroom, DayOfWeek, SchoolStage, SchoolSettings } from '../types';
import { DAYS_MAP, checkScheduleConflict, isTeacherRole, splitSubjectsByRole } from '../utils/helpers';
import { generateSmartTimetable, SmartDistributionResult } from '../utils/smartTimetableGenerator';
import { teacherFitsStage } from '../utils/subjects';
import { triggerPrint } from '../utils/printService';
import { PrintPreviewModal } from './PrintPreviewModal';

// ترتيب الفصول في مجموعات حسب الصف (الصف الأول: أ، ب، ج، د ...) لقوائم الاختيار
const GRADE_NAMES = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر', 'الحادي عشر', 'الثاني عشر'];
const parseClassName = (name: string) => {
  const m = (name || '').match(/(\d+)\s*\/\s*([^)\s]+)/);
  return m ? { grade: parseInt(m[1], 10), section: m[2] } : null;
};
export const groupClassroomsByGrade = (list: Classroom[]) => {
  const groups: { key: string; label: string; order: number; items: Classroom[] }[] = [];
  for (const c of list) {
    const parsed = parseClassName(c.name);
    const label = (c.gradeLevel && c.gradeLevel.trim())
      || (parsed ? `الصف ${GRADE_NAMES[parsed.grade - 1] || parsed.grade}${c.stage ? ` ${c.stage}` : ''}` : 'فصول أخرى');
    const key = `${c.stage || ''}|${label}`;
    let g = groups.find(x => x.key === key);
    if (!g) {
      const stageOrder = c.stage === 'ابتدائي' ? 0 : c.stage === 'متوسط' ? 1 : c.stage === 'ثانوي' ? 2 : 3;
      g = { key, label, order: stageOrder * 100 + (parsed?.grade ?? 99), items: [] };
      groups.push(g);
    }
    g.items.push(c);
  }
  groups.sort((a, b) => a.order - b.order);
  groups.forEach(g => g.items.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar')));
  return groups;
};
/** خيارات قائمة الفصول مجمّعة حسب الصف */
const renderClassroomOptions = (list: Classroom[]) =>
  groupClassroomsByGrade(list).map(g => (
    <optgroup key={g.key} label={g.label}>
      {g.items.map(c => (
        <option key={c.id} value={c.id}>{c.name}</option>
      ))}
    </optgroup>
  ));

interface TimetableManagementProps {
  timetableSlots: TimetableSlot[];
  employees: Employee[];
  classrooms: Classroom[];
  settings?: SchoolSettings;
  selectedEmployeeId?: string | null;
  onAddSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  onDeleteSlot: (slotId: string) => void;
  onBulkSetSlots?: (slots: TimetableSlot[]) => void;
}

const PERIODS = [1, 2, 3, 4, 5, 6, 7];
const DAYS: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];



// قائمة المواد المقترحة في نموذج إضافة حصة (تُضاف إليها تخصصات المعلمين كما كُتبت)
const STAGE_SUBJECTS_MAPPING: Record<string, string[]> = {
  'ابتدائي': ['القرآن الكريم', 'الدراسات الإسلامية', 'التربية الإسلامية', 'اللغة العربية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية', 'التربية الفنية', 'التربية البدنية', 'المهارات الرقمية', 'لغتي', 'لغتي الجميلة', 'التوحيد', 'الفقه', 'الحديث'],
  'متوسط': ['القرآن الكريم', 'الدراسات الإسلامية', 'التربية الإسلامية', 'اللغة العربية', 'الرياضيات', 'العلوم', 'اللغة الإنجليزية', 'التربية الفنية', 'التربية البدنية', 'المهارات الرقمية', 'التفكير الناقد', 'لغتي الخالدة', 'التوحيد', 'الفقه', 'الحديث', 'التفسير', 'الدراسات الاجتماعية', 'الحاسب الآلي'],
  'ثانوي': ['القرآن الكريم', 'الدراسات الإسلامية', 'التربية الإسلامية', 'اللغة العربية', 'الرياضيات', 'الفيزياء', 'الكيمياء', 'الأحياء', 'اللغة الإنجليزية', 'التربية الفنية', 'التربية البدنية', 'المهارات الرقمية', 'التقنية الرقمية', 'التفكير الناقد', 'البحث ومصادر المعلومات', 'علم البيئة', 'المهارات الإدارية', 'الكفايات اللغوية', 'التاريخ', 'الجغرافيا', 'الحاسب الآلي', 'التربية المهنية']
};

export const TimetableManagement: React.FC<TimetableManagementProps> = ({
  timetableSlots,
  employees,
  classrooms,
  settings = {
    schoolName: 'المدرسة النموذجية',
    academicYear: '1447-1448 هـ',
    principalName: 'مدير المدرسة',
    reportPreparerName: 'معد التقرير',
    morningStartTime: '07:00',
    lateGracePeriodMinutes: 15,
    periodDurationMinutes: 45,
    totalPeriodsPerDay: 7,
    supervisionZones: [],
    enableNotifications: true,
  },
  selectedEmployeeId,
  onAddSlot,
  onDeleteSlot,
  onBulkSetSlots,
}) => {
  const [viewMode, setViewMode] = useState<'class' | 'teacher'>('class');
  const [layoutFormat, setLayoutFormat] = useState<'grid' | 'list'>('grid');
  const [selectedStage, setSelectedStage] = useState<'all' | SchoolStage>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>(classrooms[0]?.id || 'cls-1');
  const [activeTeacherFilter, setActiveTeacherFilter] = useState<string>(selectedEmployeeId || employees[0]?.id || 'emp-1');
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  // Filter classrooms by selected stage
  const filteredClassrooms = classrooms.filter(c => selectedStage === 'all' || c.stage === selectedStage);

  const teachers = employees.filter(e => isTeacherRole(e.role));

  // Advanced Search & Filter state

  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubject, setFilterSubject] = useState('all');
  const [filterClassId, setFilterClassId] = useState('all');
  const [filterTeacherId, setFilterTeacherId] = useState('all');
  const [filterDay, setFilterDay] = useState<string>('all');

  const availableSubjects = Array.from(
    new Set([
      ...timetableSlots.map(s => s.subject),
      ...employees.map(e => e.subject),
    ])
  ).filter(Boolean).sort();

  const searchFilteredSlots = timetableSlots.filter(slot => {
    if (searchQuery.trim() !== '') {
      const q = searchQuery.trim().toLowerCase();
      const matchTeacher = slot.employeeName.toLowerCase().includes(q);
      const matchSubject = slot.subject.toLowerCase().includes(q);
      const matchClass = slot.className.toLowerCase().includes(q);
      const matchRoom = slot.room ? slot.room.toLowerCase().includes(q) : false;
      if (!matchTeacher && !matchSubject && !matchClass && !matchRoom) {
        return false;
      }
    }
    if (filterSubject !== 'all' && slot.subject !== filterSubject) {
      return false;
    }
    if (filterClassId !== 'all' && slot.classId !== filterClassId) {
      return false;
    }
    if (filterTeacherId !== 'all' && slot.employeeId !== filterTeacherId) {
      return false;
    }
    if (filterDay !== 'all' && slot.day !== filterDay) {
      return false;
    }
    return true;
  });

  const isFilterActive = searchQuery.trim() !== '' || filterSubject !== 'all' || filterClassId !== 'all' || filterTeacherId !== 'all' || filterDay !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setFilterSubject('all');
    setFilterClassId('all');
    setFilterTeacherId('all');
    setFilterDay('all');
  };
  const [isSlotModalOpen, setIsSlotModalOpen] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  // Smart Auto-Distribution Modal State
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isSmartModalOpen, setIsSmartModalOpen] = useState(false);
  const [smartMode, setSmartMode] = useState<'replace_all' | 'fill_empty' | 'single_class'>('replace_all');
  const [smartTargetStage, setSmartTargetStage] = useState<'all' | SchoolStage>('all');
  const [smartPreferCoreInMorning, setSmartPreferCoreInMorning] = useState(true);
  const [smartMaxConsecutive, setSmartMaxConsecutive] = useState(3);
  const [smartAllowCrossSubject, setSmartAllowCrossSubject] = useState(false);
  const [smartPreviewResult, setSmartPreviewResult] = useState<SmartDistributionResult | null>(null);

  const [slotFormData, setSlotFormData] = useState({
    day: 'Sunday' as DayOfWeek,
    periodNumber: 1,
    classId: classrooms[0]?.id || '',
    employeeId: employees[0]?.id || '',
    subject: employees[0]?.subject || 'اللغة العربية',
    room: '',
  });

  const handleOpenAddModal = (day?: DayOfWeek, periodNumber?: number) => {
    const defaultClass = classrooms.find(c => c.id === selectedClassId) || classrooms[0];
    const defaultTeacher = teachers.find(t => t.id === activeTeacherFilter) || teachers[0];

    setSlotFormData({
      day: day || 'Sunday',
      periodNumber: periodNumber || 1,
      classId: viewMode === 'class' ? selectedClassId : defaultClass?.id || '',
      employeeId: viewMode === 'teacher' ? activeTeacherFilter : defaultTeacher?.id || '',
      subject: (viewMode === 'teacher' ? defaultTeacher?.subject : defaultTeacher?.subject) || 'اللغة العربية',
      room: '',
    });
    setConflictWarning(null);
    setIsSlotModalOpen(true);
  };

  const handleTeacherChangeInForm = (empId: string) => {
    const selectedEmp = employees.find(e => e.id === empId);
    setSlotFormData(prev => ({
      ...prev,
      employeeId: empId,
      subject: selectedEmp ? selectedEmp.subject : prev.subject,
    }));
  };

  const handleSaveSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const selectedEmp = employees.find(e => e.id === slotFormData.employeeId);
    const selectedCls = classrooms.find(c => c.id === slotFormData.classId);

    if (!selectedEmp || !selectedCls) return;

    const newSlotPayload = {
      day: slotFormData.day,
      periodNumber: slotFormData.periodNumber,
      classId: slotFormData.classId,
      className: selectedCls.name,
      employeeId: slotFormData.employeeId,
      employeeName: selectedEmp.name,
      subject: slotFormData.subject,
      room: slotFormData.room || selectedCls.name,
    };

    const conflictCheck = checkScheduleConflict(timetableSlots, newSlotPayload);
    if (conflictCheck.hasConflict) {
      setConflictWarning(conflictCheck.message || 'تعارض في الجدول!');
      return;
    }

    onAddSlot(newSlotPayload);
    setIsSlotModalOpen(false);
  };

  const handlePrint = () => {
    setIsPrintModalOpen(true);
  };

  const handleClearAllSlots = () => {
    if (onBulkSetSlots) {
      onBulkSetSlots([]);
    }
    setIsClearConfirmOpen(false);
  };

  const handleOpenSmartModal = () => {
    setSmartTargetStage(selectedStage);
    setSmartPreviewResult(null);
    setIsSmartModalOpen(true);
  };

  const handleRunSmartGenerator = () => {
    const result = generateSmartTimetable(classrooms, employees, timetableSlots, {
      mode: smartMode,
      targetClassId: selectedClassId,
      targetStage: smartTargetStage,
      preferCoreInMorning: smartPreferCoreInMorning,
      maxConsecutiveLessonsPerTeacher: smartMaxConsecutive,
      allowCrossSubjectFill: smartAllowCrossSubject,
    });
    setSmartPreviewResult(result);
  };

  const handleApplySmartDistribution = () => {
    if (smartPreviewResult && onBulkSetSlots) {
      onBulkSetSlots(smartPreviewResult.slots);
      setIsSmartModalOpen(false);
      setSmartPreviewResult(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, slot: TimetableSlot) => {
    e.dataTransfer.setData('application/json', JSON.stringify(slot));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('bg-emerald-50/70', 'dark:bg-emerald-900/30');
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.currentTarget.classList.remove('bg-emerald-50/70', 'dark:bg-emerald-900/30');
  };

  const handleDrop = (e: React.DragEvent, targetDay: DayOfWeek, targetPeriodNumber: number) => {
    e.preventDefault();
    e.currentTarget.classList.remove('bg-emerald-50/70', 'dark:bg-emerald-900/30');
    
    try {
      const slotData = e.dataTransfer.getData('application/json');
      if (!slotData) return;
      
      const draggedSlot = JSON.parse(slotData) as TimetableSlot;
      
      if (draggedSlot.day === targetDay && draggedSlot.periodNumber === targetPeriodNumber) return;

      const otherSlots = timetableSlots.filter(s => s.id !== draggedSlot.id);
      
      const existingSlotInTarget = timetableSlots.find(s => 
        s.day === targetDay && 
        s.periodNumber === targetPeriodNumber && 
        (viewMode === 'class' ? s.classId === selectedClassId : s.employeeId === activeTeacherFilter)
      );

      let updatedSlots = [...otherSlots];
      
      if (existingSlotInTarget) {
        // Swap scenario
        updatedSlots = updatedSlots.filter(s => s.id !== existingSlotInTarget.id);
        
        const newDraggedSlot = {
          ...draggedSlot,
          day: targetDay,
          periodNumber: targetPeriodNumber
        };
        
        const newTargetSlot = {
          ...existingSlotInTarget,
          day: draggedSlot.day,
          periodNumber: draggedSlot.periodNumber
        };
        
        // We need to check conflict with updatedSlots WITHOUT both existing and dragged
        // We do this by checking against updatedSlots
        const conflictCheck1 = checkScheduleConflict(updatedSlots, newDraggedSlot);
        if (conflictCheck1.hasConflict) {
           alert("لا يمكن التبديل: " + conflictCheck1.message);
           return;
        }
        
        // check second slot against updatedSlots + newDraggedSlot
        const conflictCheck2 = checkScheduleConflict([...updatedSlots, newDraggedSlot], newTargetSlot);
        if (conflictCheck2.hasConflict) {
           alert("لا يمكن التبديل: " + conflictCheck2.message);
           return;
        }
        
        updatedSlots.push(newDraggedSlot, newTargetSlot);
      } else {
        // Move scenario
        const newSlotPayload = {
          ...draggedSlot,
          day: targetDay,
          periodNumber: targetPeriodNumber
        };
        
        const conflictCheck = checkScheduleConflict(otherSlots, newSlotPayload);
        if (conflictCheck.hasConflict) {
          alert(conflictCheck.message || 'تعارض في الجدول!');
          return;
        }
        updatedSlots.push(newSlotPayload);
      }
      
      if (onBulkSetSlots) {
        onBulkSetSlots(updatedSlots);
      } else {
        // Fallback if no bulk (might have race conditions, but normally onBulkSetSlots exists)
        if (existingSlotInTarget) {
           onDeleteSlot(existingSlotInTarget.id);
           onDeleteSlot(draggedSlot.id);
           onAddSlot({ ...existingSlotInTarget, day: draggedSlot.day, periodNumber: draggedSlot.periodNumber });
           onAddSlot({ ...draggedSlot, day: targetDay, periodNumber: targetPeriodNumber });
        } else {
           onDeleteSlot(draggedSlot.id);
           onAddSlot({ ...draggedSlot, day: targetDay, periodNumber: targetPeriodNumber });
        }
      }
    } catch (err) {
      console.error('Drop error', err);
    }
  };

  return (
    <div className="space-y-6 relative">
      {/* Top Header & View Controls */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4 print:hidden">
        <div>
          <h2 className="text-[12px] leading-[20px] font-bold text-slate-900 flex items-center gap-2">
            جدول الحصص المدرسي التفاعلي
          </h2>
          <p className="text-xs text-slate-500 mt-1 flex flex-col sm:flex-row sm:items-center gap-2">
            <span>تنظيم وتوزيع حصص المعلمين والفصول، كشف التعارضات تلقائياً، والتوزيع الذكي المتوازن.</span>
            <span className="bg-emerald-50 text-emerald-700 px-2.5 py-0.5 rounded-full font-bold text-[10px] border border-emerald-200 shadow-2xs flex items-center gap-1 w-max">
              <span className="animate-pulse">💡</span> جديد: يمكنك تغيير الحصص بالسحب والإفلات!
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Smart Auto Distribution Button */}
          <button
            id="smart-auto-distribution-btn"
            onClick={handleOpenSmartModal}
            className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm border border-emerald-500"
          >
            <Wand2 className="w-4 h-4 text-emerald-200 animate-pulse" />
            <span>التوزيع الذكي والآلي للجدول ⚡</span>
          </button>

          {/* View Mode Toggle */}
          <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1 text-xs">
            <button
              id="view-mode-class"
              onClick={() => setViewMode('class')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                viewMode === 'class' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              حسب الفصل الدراسي
            </button>
            <button
              id="view-mode-teacher"
              onClick={() => setViewMode('teacher')}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
                viewMode === 'teacher' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              حسب المعلم
            </button>
          </div>

          {/* Layout Format Toggle Switch */}
          <div className="bg-slate-100 p-1 rounded-xl border border-slate-200 flex items-center gap-1 text-xs">
            <button
              id="layout-grid-btn"
              onClick={() => setLayoutFormat('grid')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                layoutFormat === 'grid' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="عرض مصفوفة جدول المدرسي التقليدي"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>جدول تقليـدي (يوم/حصة)</span>
            </button>
            <button
              id="layout-list-btn"
              onClick={() => setLayoutFormat('list')}
              className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition-all ${
                layoutFormat === 'list' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
              }`}
              title="عرض قائمة الحصص الطولية"
            >
              <List className="w-3.5 h-3.5" />
              <span>قائمة الحصص الطولية</span>
            </button>
          </div>

          {onBulkSetSlots && (
            <button
              onClick={() => setIsClearConfirmOpen(true)}
              className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-xl font-medium text-xs flex items-center gap-2 transition-colors border border-rose-200"
              title="تفريغ الجدول بالكامل"
            >
              <Trash2 className="w-4 h-4 text-rose-600" />
              <span>تفريغ الجدول</span>
            </button>
          )}


          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-xs flex items-center gap-2 transition-colors border border-slate-200"
            title="طباعة الجدول"
          >
            <Printer className="w-4 h-4 text-emerald-600" />
            <span>طباعة الجدول</span>
          </button>

          <button
            id="add-timetable-slot-btn"
            onClick={() => handleOpenAddModal()}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium text-xs flex items-center gap-2 transition-colors shadow-sm"
          >
            <PlusCircle className="w-4 h-4" />
            <span>إضافة حصة جديدة</span>
          </button>
        </div>
      </div>

      {/* Selector Dropdown for Class or Teacher & Stage Filter */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <span className="px-2 text-slate-500 dark:text-slate-400 font-bold">المرحلة:</span>
              {(['all', 'ابتدائي', 'متوسط', 'ثانوي'] as const).map(stg => (
                <button
                  key={stg}
                  type="button"
                  onClick={() => {
                    setSelectedStage(stg);
                    const matching = classrooms.filter(c => stg === 'all' || c.stage === stg);
                    if (matching.length > 0 && !matching.some(m => m.id === selectedClassId)) {
                      setSelectedClassId(matching[0].id);
                    }
                    const matchingTeachers = teachers.filter(t => teacherFitsStage(t.subject, stg));
                    if (matchingTeachers.length > 0 && !matchingTeachers.some(m => m.id === activeTeacherFilter)) {
                      setActiveTeacherFilter(matchingTeachers[0].id);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                    selectedStage === stg ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {stg === 'all' ? 'الكل' : stg}
                </button>
              ))}
            </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              {viewMode === 'class' ? 'اختر الفصل لعرض جدوله:' : 'اختر المعلم لعرض جدوله:'}
            </span>

            {viewMode === 'class' ? (
              <select
                id="select-classroom-filter"
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-400 focus:outline-none focus:border-emerald-500 w-full sm:w-64"
              >
                {renderClassroomOptions(filteredClassrooms)}
              </select>
            ) : (
              <select
                id="select-teacher-filter"
                value={activeTeacherFilter}
                onChange={e => setActiveTeacherFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-emerald-800 dark:text-emerald-400 focus:outline-none focus:border-emerald-500 w-full sm:w-64"
              >
                {teachers.filter(t => teacherFitsStage(t.subject, selectedStage)).map(t => {
                  const count = timetableSlots.filter(s => s.employeeId === t.id).length;
                  return (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subject}) - [{count} حصص]
                    </option>
                  );
                })}
              </select>
            )}
          </div>
        </div>

        {/* Selected Summary Info */}
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
          {viewMode === 'class' ? (
            <span className="bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-3 py-1 rounded-lg border border-emerald-100 dark:border-emerald-800 font-medium">
              إجمالي الحصص المسجلة لهذا الفصل: {timetableSlots.filter(s => s.classId === selectedClassId).length} حصة
            </span>
          ) : (
            (() => {
              const teacher = employees.find(e => e.id === activeTeacherFilter);
              const count = timetableSlots.filter(s => s.employeeId === activeTeacherFilter).length;
              return (
                <span className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-lg border border-blue-100 dark:border-blue-800 font-medium">
                  نصاب المعلم: {count} من {teacher?.maxPeriodsPerWeek || 0} حصة أسبوعياً
                </span>
              );
            })()
          )}
        </div>
      </div>

      {/* Advanced Search & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2 text-slate-900 dark:text-white font-bold text-xs">
            <Sliders className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>شريط البحث والتصفية المتقدم للجدول المدرسي</span>
            {isFilterActive && (
              <span className="px-2.5 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-extrabold rounded-full text-[11px] border border-emerald-200 dark:border-emerald-800">
                {searchFilteredSlots.length} حصة مطابقة
              </span>
            )}
          </div>

          {isFilterActive && (
            <button
              onClick={resetFilters}
              className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 flex items-center gap-1 self-end md:self-auto transition-colors"
              id="clear-timetable-filters-btn"
            >
              <X className="w-3.5 h-3.5" />
              <span>إعادة ضبط وتفريغ الفلاتر</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          {/* Text Search Input */}
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              id="timetable-search-input"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ابحث بمعلم، مادة، صف، قاعة..."
              className="w-full pr-9 pl-7 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter by Teacher */}
          <div className="flex flex-col gap-1">
            <select
              id="filter-teacher-select"
              value={filterTeacherId}
              onChange={e => setFilterTeacherId(e.target.value)}
              className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="all">كافة المعلمين</option>
              {teachers.map(t => (
                <option key={t.id} value={t.id}>{t.name} ({t.subject})</option>
              ))}
            </select>
            {filterTeacherId !== 'all' && (
              <button
                onClick={() => {
                  setViewMode('teacher');
                  setActiveTeacherFilter(filterTeacherId);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-[10px] bg-blue-50 text-blue-700 hover:bg-blue-100 py-1 px-2 rounded-lg font-bold border border-blue-200 transition-colors"
              >
                عرض جدول هذا المعلم فقط
              </button>
            )}
          </div>

          {/* Filter by Class */}
          <div className="flex flex-col gap-1">
            <select
              id="filter-class-select"
              value={filterClassId}
              onChange={e => setFilterClassId(e.target.value)}
              className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="all">كافة الفصول والصفوف</option>
              {renderClassroomOptions(classrooms)}
            </select>
            {filterClassId !== 'all' && (
              <button
                onClick={() => {
                  setViewMode('class');
                  setSelectedClassId(filterClassId);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-[10px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 py-1 px-2 rounded-lg font-bold border border-emerald-200 transition-colors"
              >
                عرض جدول هذا الفصل فقط
              </button>
            )}
          </div>

          {/* Filter by Subject */}
          <div>
            <select
              id="filter-subject-select"
              value={filterSubject}
              onChange={e => setFilterSubject(e.target.value)}
              className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="all">كافة المواد الدراسية</option>
              {/* الجدول الدراسي يخص المعلمين فقط: تظهر مواد المعلمين دون تخصصات الإداريين */}
              {splitSubjectsByRole(availableSubjects, employees, timetableSlots.map(sl => sl.subject)).teaching.map(sub => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>
          </div>

          {/* Filter by Day */}
          <div>
            <select
              id="filter-day-select"
              value={filterDay}
              onChange={e => setFilterDay(e.target.value)}
              className="w-full p-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              <option value="all">كافة الأيام</option>
              {DAYS.map(d => (
                <option key={d} value={d}>{DAYS_MAP[d].ar}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Advanced Search Results Card Banner (Shown when active filter exists) */}
      {isFilterActive && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/40 p-5 rounded-2xl border border-emerald-200 dark:border-emerald-800/80 space-y-4 print:hidden animate-fade-in">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                نتائج التصفية المتقدمة ({searchFilteredSlots.length} حصة)
              </h3>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              انقر على أي حصة للانتقال التلقائي لمعلمها أو فصلها
            </span>
          </div>

          {searchFilteredSlots.length === 0 ? (
            <div className="p-4 text-center bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              لم يتم العثور على أي حصص تطابق معايير البحث والفلترة المحددة.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {searchFilteredSlots.map(slot => (
                <div
                  key={slot.id}
                  className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-300/80 dark:border-emerald-700/60 shadow-xs flex flex-col justify-between text-xs hover:border-emerald-500 transition-all group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 bg-emerald-600 text-white font-extrabold rounded text-[10px]">
                        {DAYS_MAP[slot.day]?.ar} - الحصة {slot.periodNumber}
                      </span>
                      <button
                        onClick={() => onDeleteSlot(slot.id)}
                        className="text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 p-1 rounded transition-colors"
                        title="حذف الحصة"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="font-extrabold text-slate-900 dark:text-white text-sm">
                      {slot.subject}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 font-medium">
                      <span>الصف: <strong className="text-emerald-700 dark:text-emerald-300">{slot.className}</strong></span>
                      <span>•</span>
                      <span>المعلم: <strong className="text-slate-800 dark:text-slate-100">{slot.employeeName}</strong></span>
                    </div>

                    {slot.room && (
                      <span className="inline-block text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                        القاعة: {slot.room}
                      </span>
                    )}
                  </div>

                  <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                    <button
                      onClick={() => {
                        setViewMode('class');
                        setSelectedClassId(slot.classId);
                      }}
                      className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline"
                    >
                      عرض جدول الفصل ←
                    </button>

                    <button
                      onClick={() => {
                        setViewMode('teacher');
                        setActiveTeacherFilter(slot.employeeId);
                      }}
                      className="text-blue-700 dark:text-blue-400 font-bold hover:underline"
                    >
                      عرض جدول المعلم ←
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Timetable Display (Grid vs List) */}
      {layoutFormat === 'grid' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden print:shadow-none print:border-none">
          {/* Printable Header */}
          <div className="hidden print:block p-6 text-center border-b border-slate-300">
            <h1 className="text-xl font-bold">{settings?.schoolName || 'المدرسة'} - جدول الحصص الأسبوعي</h1>
            <p className="text-sm text-slate-600 mt-1">
              {viewMode === 'class'
                ? `جدول: ${classrooms.find(c => c.id === selectedClassId)?.name}`
                : `جدول المعلم: ${employees.find(e => e.id === activeTeacherFilter)?.name}`}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-right text-xs">
              <thead>
                <tr className="bg-emerald-800 text-white">
                  <th className="p-3 border border-emerald-700 text-center w-28 font-bold">اليوم / الحصة</th>
                  {PERIODS.map(p => (
                    <th key={p} className="p-3 border border-emerald-700 text-center font-bold min-w-[120px]">
                      الحصة {p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map(day => (
                  <tr key={day} className="hover:bg-slate-50/60 transition-colors border-b border-slate-200">
                    {/* Day Header */}
                    <td className="p-3 bg-slate-100 font-bold text-slate-800 text-center border-l border-slate-200">
                      <div className="font-bold text-sm text-slate-900">{DAYS_MAP[day].ar}</div>
                    </td>

                    {/* Period Cells */}
                    {PERIODS.map(periodNum => {
                      const matchingSlots = timetableSlots.filter(s => {
                        if (viewMode === 'class') {
                          return s.day === day && s.periodNumber === periodNum && s.classId === selectedClassId;
                        } else {
                          return s.day === day && s.periodNumber === periodNum && s.employeeId === activeTeacherFilter;
                        }
                      });

                      const slot = matchingSlots[0];
                      const isSlotMatch = isFilterActive && slot && searchFilteredSlots.some(s => s.id === slot.id);
                      const isSlotDimmed = isFilterActive && slot && !isSlotMatch;

                      return (
                        <td
                          key={periodNum}
                          onDragOver={handleDragOver}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => handleDrop(e, day, periodNum)}
                          className={`p-2 border border-slate-200/80 align-top h-28 relative group transition-all ${
                            isSlotDimmed ? 'opacity-30 blur-[0.3px]' : ''
                          }`}
                        >
                          {slot ? (
                            <div 
                              draggable
                              onDragStart={(e) => handleDragStart(e, slot)}
                              className={`border p-2.5 rounded-xl h-full flex flex-col justify-between transition-all group/card cursor-grab active:cursor-grabbing ${
                              isSlotMatch
                                ? 'bg-gradient-to-b from-emerald-50 to-emerald-100/70 dark:from-emerald-950/80 dark:to-emerald-900/60 border-emerald-500 ring-2 ring-emerald-500/50 shadow-md scale-[1.02] z-10'
                                : 'bg-gradient-to-b from-white to-emerald-50/30 hover:to-emerald-50/70 dark:from-slate-900 dark:to-slate-800 border-emerald-200/90 dark:border-slate-700 hover:border-emerald-400 shadow-2xs hover:shadow-xs'
                            }`}>
                              <div>
                                <div className="font-extrabold text-slate-900 dark:text-white text-xs flex items-center justify-between gap-1">
                                  <span className="text-emerald-800 dark:text-emerald-300 font-black tracking-tight truncate flex items-center gap-1">
                                    {slot.subject}
                                    {isSlotMatch && <span className="text-[9px] bg-emerald-600 text-white px-1 rounded-sm font-bold">مطابق</span>}
                                  </span>
                                  <button
                                    onClick={() => onDeleteSlot(slot.id)}
                                    className="opacity-0 group-hover/card:opacity-100 p-1 text-rose-500 hover:bg-rose-100/80 rounded-md transition-all shrink-0 print:hidden"
                                    title="حذف الحصة"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <div className="mt-1">
                                  <span className="inline-block px-2 py-0.5 bg-emerald-100/80 text-emerald-900 text-[11px] font-bold rounded-md border border-emerald-200/70 shadow-2xs">
                                    {(() => {
                                      const match = slot.className?.match(/\(([^)]+)\)/);
                                      return match ? `(${match[1]})` : slot.className;
                                    })()}
                                  </span>
                                </div>
                              </div>

                              {/* Teacher Name & Room */}
                              <div className="text-[10.5px] text-slate-700 mt-2 pt-1.5 border-t border-slate-200/60 flex items-center justify-between gap-1 font-semibold">
                                <span className="truncate flex items-center gap-1.5 text-slate-800">
                                  <span className="text-emerald-600 text-[11px]">👤</span>
                                  {slot.employeeName}
                                </span>
                                {slot.room && slot.room !== 'الفصل الرئيسي' && slot.room !== 'القاعة الأساسية' && (
                                  <span className="text-[9px] text-slate-500 shrink-0 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200/50 font-normal">
                                    {slot.room}
                                  </span>
                                )}
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => handleOpenAddModal(day, periodNum)}
                              className="w-full h-full border-2 border-dashed border-slate-200/90 rounded-xl flex flex-col items-center justify-center text-slate-400 hover:text-emerald-600 hover:border-emerald-400 hover:bg-emerald-50/40 transition-all p-2 print:hidden group/empty"
                            >
                              <PlusCircle className="w-4 h-4 transition-transform group-hover/empty:scale-110" />
                              <span className="text-[10px] font-bold mt-0.5">شاغر (إضافة)</span>
                            </button>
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
      ) : (
        /* Vertical List View (قائمة الحصص الطولية) */
        <div className="space-y-4">
          {DAYS.map(day => {
            const daySlots = PERIODS.map(periodNum => {
              const matching = timetableSlots.find(s => {
                if (viewMode === 'class') {
                  return s.day === day && s.periodNumber === periodNum && s.classId === selectedClassId;
                } else {
                  return s.day === day && s.periodNumber === periodNum && s.employeeId === activeTeacherFilter;
                }
              });
              return { periodNum, slot: matching };
            });

            const activeDaySlotsCount = daySlots.filter(item => item.slot).length;

            return (
              <div key={day} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="bg-emerald-700 text-white px-5 py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CalendarRange className="w-4 h-4 text-emerald-400" />
                    <h3 className="font-bold text-sm">{DAYS_MAP[day].ar}</h3>
                  </div>
                  <span className="text-xs bg-slate-800 text-emerald-300 px-2.5 py-1 rounded-full border border-slate-700">
                    {activeDaySlotsCount} من 7 حصص مسجلة
                  </span>
                </div>

                <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
                  {daySlots.map(({ periodNum, slot }) => (
                    <div
                      key={periodNum}
                      draggable={!!slot}
                      onDragStart={slot ? (e) => handleDragStart(e, slot) : undefined}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, day, periodNum)}
                      className={`p-3 rounded-xl border flex flex-col justify-between min-h-[110px] transition-all ${slot ? 'cursor-grab active:cursor-grabbing' : ''} ${
                        slot
                          ? 'bg-emerald-50/40 border-emerald-200/80 hover:border-emerald-400 shadow-2xs'
                          : 'bg-slate-50/50 border-slate-200/60 border-dashed hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-bold px-2 py-0.5 rounded-md bg-slate-200/70 text-slate-800 text-[11px]">
                          الحصة {periodNum}
                        </span>
                        {slot && (
                          <button
                            onClick={() => onDeleteSlot(slot.id)}
                            className="p-1 text-rose-500 hover:bg-rose-100 rounded transition-colors"
                            title="حذف الحصة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {slot ? (
                        <div className="space-y-1">
                          <p className="font-bold text-emerald-800 text-xs">{slot.subject}</p>
                          <p className="text-[11px] text-slate-800 font-bold">
                            {(() => {
                              const match = slot.className?.match(/\(([^)]+)\)/);
                              return match ? `(${match[1]})` : slot.className;
                            })()}
                          </p>
                          <div className="text-[10px] text-slate-600 font-medium flex items-center gap-1">
                            <span className="text-emerald-600 text-[9px]">👤</span>
                            <span>{slot.employeeName}</span>
                          </div>
                          {slot.room && slot.room !== 'الفصل الرئيسي' && slot.room !== 'القاعة الأساسية' && (
                            <span className="inline-block text-[9px] text-slate-400 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                              {slot.room}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="flex-1 flex flex-col justify-center items-center">
                          <button
                            onClick={() => handleOpenAddModal(day, periodNum)}
                            className="text-xs text-slate-400 hover:text-emerald-600 flex items-center gap-1 transition-colors"
                          >
                            <PlusCircle className="w-3.5 h-3.5" />
                            <span>إضافة حصة</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clear Timetable Confirmation Modal */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
            <h3 className="text-xl font-bold text-slate-900">تأكيد تفريغ الجدول</h3>
            <p className="text-slate-600">
              هل أنت متأكد من رغبتك في مسح كافة الحصص من الجدول؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold transition-colors"
              >
                إلغاء
              </button>
              <button
                onClick={handleClearAllSlots}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition-colors shadow-xs"
              >
                تأكيد التفريغ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Slot Modal */}
      {isSlotModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">إسناد حصة دراسية جديدة</h3>
              <button
                onClick={() => setIsSlotModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {conflictWarning && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{conflictWarning}</span>
              </div>
            )}

            <form onSubmit={handleSaveSlot} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">اليوم *</label>
                  <select
                    value={slotFormData.day}
                    onChange={e => setSlotFormData({ ...slotFormData, day: e.target.value as DayOfWeek })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-bold"
                  >
                    {DAYS.map(d => (
                      <option key={d} value={d}>{DAYS_MAP[d].ar}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">رقم الحصة *</label>
                  <select
                    value={slotFormData.periodNumber}
                    onChange={e => setSlotFormData({ ...slotFormData, periodNumber: Number(e.target.value) })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-bold"
                  >
                    {PERIODS.map(p => (
                      <option key={p} value={p}>الحصة {p}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الفصل الدراسي *</label>
                <select
                  value={slotFormData.classId}
                  onChange={e => setSlotFormData({ ...slotFormData, classId: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-bold"
                >
                  {renderClassroomOptions(classrooms)}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">المعلم المكلف *</label>
                <select
                  value={slotFormData.employeeId}
                  onChange={e => handleTeacherChangeInForm(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-bold text-emerald-800"
                >
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.subject})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">المادة الدراسية</label>
                <select
                  required
                  value={slotFormData.subject}
                  onChange={e => setSlotFormData({ ...slotFormData, subject: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                >
                  <option value="" disabled>اختر المادة...</option>
                  {Array.from(new Set([
                    // تخصص المعلم المختار أولاً، ثم تخصصات بقية المعلمين، ثم قائمة المرحلة
                    ...(slotFormData.subject ? [slotFormData.subject] : []),
                    ...teachers.map(t => t.subject).filter(Boolean),
                    ...(selectedStage === 'all' ? Object.values(STAGE_SUBJECTS_MAPPING).flat() : STAGE_SUBJECTS_MAPPING[selectedStage] || []),
                  ])).map(sub => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الفصل / المكان (اختياري)</label>
                <input
                  type="text"
                  placeholder="مثال: فصل 1/أ، فصل 2/م/أ، معامل الحاسب"
                  value={slotFormData.room}
                  onChange={e => setSlotFormData({ ...slotFormData, room: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSlotModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium shadow-sm"
                >
                  حفظ الحصة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Smart Auto-Distribution Modal */}
      {isSmartModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-5 border border-slate-200 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-gradient-to-br from-emerald-500 to-teal-700 text-white rounded-xl">
                  <Wand2 className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">محرك التوزيع الذكي والآلي للحصص</h3>
                  <p className="text-xs text-slate-500">توزيع الحصص تلقائياً وفق خوارزمية توازن النصاب وتمنع التعارضات</p>
                </div>
              </div>
              <button
                onClick={() => setIsSmartModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target Stage Selection */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 block">المرحلة الدراسية المستهدفة للتوزيع:</label>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'all', label: '🏫 جميع المراحل' },
                  { id: 'ابتدائي', label: '🎒 المرحلة الابتدائية' },
                  { id: 'متوسط', label: '📚 المرحلة المتوسطة' },
                  { id: 'ثانوي', label: '🎓 المرحلة الثانوية' },
                ].map(stg => (
                  <button
                    key={stg.id}
                    type="button"
                    onClick={() => {
                      setSmartTargetStage(stg.id as any);
                      setSmartPreviewResult(null);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all border ${
                      smartTargetStage === stg.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-400/30'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {stg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Smart Mode Options */}
            <div className="space-y-3">
              <label className="text-xs font-bold text-slate-700 block">نطاق وآلية التوزيع المطلوب:</label>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSmartMode('replace_all');
                    setSmartPreviewResult(null);
                  }}
                  className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                    smartMode === 'replace_all'
                      ? 'bg-emerald-50/80 border-emerald-500 text-emerald-900 ring-2 ring-emerald-400/30'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div>
                    <span className="font-bold text-xs block mb-1">⚡ إعادة توزيع كاملة</span>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      بناء جدول شامل جديد كلياً لجميع الصفوف والمعلمين بدون تعارضات.
                    </p>
                  </div>
                  {smartMode === 'replace_all' && (
                    <span className="mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md inline-block w-fit">
                      محدد
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSmartMode('fill_empty');
                    setSmartPreviewResult(null);
                  }}
                  className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                    smartMode === 'fill_empty'
                      ? 'bg-emerald-50/80 border-emerald-500 text-emerald-900 ring-2 ring-emerald-400/30'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div>
                    <span className="font-bold text-xs block mb-1">🧩 تعبئة الشواغر فقط</span>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      الحفاظ على الحصص الثابتة الحالية وتعبئة الحصص الفارغة تلقائياً.
                    </p>
                  </div>
                  {smartMode === 'fill_empty' && (
                    <span className="mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md inline-block w-fit">
                      محدد
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSmartMode('single_class');
                    setSmartPreviewResult(null);
                  }}
                  className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                    smartMode === 'single_class'
                      ? 'bg-emerald-50/80 border-emerald-500 text-emerald-900 ring-2 ring-emerald-400/30'
                      : 'bg-white border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <div>
                    <span className="font-bold text-xs block mb-1">🎯 للفصل الحالي فقط</span>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      توزيع حصص فصل ({classrooms.find(c => c.id === selectedClassId)?.name}) فقط.
                    </p>
                  </div>
                  {smartMode === 'single_class' && (
                    <span className="mt-2 text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md inline-block w-fit">
                      محدد
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Rules & Optimization Parameters */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-emerald-600" />
                <span>قواعد ومعايير التوزيع التربوي الذكي:</span>
              </span>

              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer p-2 bg-white rounded-lg border border-slate-200">
                  <input
                    type="checkbox"
                    checked={smartPreferCoreInMorning}
                    onChange={(e) => {
                      setSmartPreferCoreInMorning(e.target.checked);
                      setSmartPreviewResult(null);
                    }}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">☀️ توجيه المواد الأساسية للحصص المبكرة</span>
                    <span className="text-[11px] text-slate-500 block">وضع الرياضيات والعلوم واللغة العربية في الحصص (1 - 4) لزيادة استيعاب الطلاب</span>
                  </div>
                </label>

                <label className={`flex items-center gap-2 cursor-pointer p-2 rounded-lg border ${smartAllowCrossSubject ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200'}`}>
                  <input
                    type="checkbox"
                    checked={smartAllowCrossSubject}
                    onChange={(e) => {
                      setSmartAllowCrossSubject(e.target.checked);
                      setSmartPreviewResult(null);
                    }}
                    className="w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">🔁 إسناد الحصص الشاغرة لمعلم من تخصص آخر</span>
                    <span className="text-[11px] text-slate-500 block">عند عدم وجود معلم متخصص متفرغ: تُسند الحصة للمعلم الأقل نصاباً والمتفرغ في وقتها، دون تجاوز نصابه. تظهر هذه الحصص في قائمة لمراجعتها قبل الاعتماد.</span>
                  </div>
                </label>

                <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200">
                  <div>
                    <span className="font-bold text-slate-800 block">⏳ الحد الأقصى للحصص المتتالية للمعلم</span>
                    <span className="text-[11px] text-slate-500 block">تجنب إرهاق المعلم بحصص متتالية دون استراحة</span>
                  </div>
                  <select
                    value={smartMaxConsecutive}
                    onChange={(e) => {
                      setSmartMaxConsecutive(Number(e.target.value));
                      setSmartPreviewResult(null);
                    }}
                    className="px-3 py-1 bg-slate-100 border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                  >
                    <option value={2}>حصتان متتاليتان</option>
                    <option value={3}>3 حصص متتالية</option>
                    <option value={4}>4 حصص متتالية</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Run Generation Trigger */}
            {!smartPreviewResult && (
              <button
                type="button"
                onClick={handleRunSmartGenerator}
                className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-all shadow-md"
              >
                <Zap className="w-4 h-4 text-emerald-200" />
                <span>بدء توليد التوزيع الذكي ومعاينته</span>
              </button>
            )}

            {/* Smart Preview Result Metrics */}
            {smartPreviewResult && (
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div className="flex justify-between items-center">
                  <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <CheckCheck className="w-4 h-4 text-emerald-600" />
                    <span>تم توليد التوزيع الذكي بنجاح (معاينة التخريج):</span>
                  </h4>
                  <button
                    type="button"
                    onClick={handleRunSmartGenerator}
                    className="text-[11px] text-emerald-700 hover:underline flex items-center gap-1 font-bold"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>إعادة التوليد</span>
                  </button>
                </div>

                {/* Metrics Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-center">
                    <span className="text-[10px] text-emerald-700 font-bold block">إجمالي الحصص</span>
                    <span className="text-lg font-bold text-emerald-900">{smartPreviewResult.metrics.totalGenerated}</span>
                  </div>
                  <div className="bg-teal-50 border border-teal-200 p-3 rounded-xl text-center">
                    <span className="text-[10px] text-teal-700 font-bold block">الحصص المطلوبة المغطاة</span>
                    <span className="text-lg font-bold text-teal-900">{smartPreviewResult.metrics.optimizationScore}%</span>
                  </div>
                  <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-center">
                    <span className="text-[10px] text-amber-700 font-bold block">المواد الأساسية صباحاً</span>
                    <span className="text-lg font-bold text-amber-900">{smartPreviewResult.metrics.coreMorningPercentage}%</span>
                  </div>
                  <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-xl text-center">
                    <span className="text-[10px] text-indigo-700 font-bold block">المعلمون المغطون</span>
                    <span className="text-lg font-bold text-indigo-900">{smartPreviewResult.metrics.teachersAssignedCount} معلم</span>
                  </div>
                </div>

                {smartPreviewResult.crossSubjectAssignments.length > 0 && (
                  <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-1.5">
                    <span className="text-[11px] font-bold text-orange-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>حصص أُسندت لمعلم من غير تخصصه ({smartPreviewResult.crossSubjectAssignments.length}):</span>
                    </span>
                    <div className="max-h-40 overflow-y-auto border border-orange-100 rounded-lg bg-white">
                      <table className="w-full text-right text-[11px]">
                        <thead>
                          <tr className="bg-orange-100/60 text-orange-900">
                            <th className="p-1.5 font-bold">الفصل</th>
                            <th className="p-1.5 font-bold">اليوم / الحصة</th>
                            <th className="p-1.5 font-bold">المادة</th>
                            <th className="p-1.5 font-bold">المعلم (تخصصه)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-orange-50">
                          {smartPreviewResult.crossSubjectAssignments.map((c, i) => (
                            <tr key={i}>
                              <td className="p-1.5 font-bold">{c.className}</td>
                              <td className="p-1.5">{DAYS_MAP[c.day]?.ar || c.day} / {c.periodNumber}</td>
                              <td className="p-1.5 font-bold text-orange-800">{c.subject}</td>
                              <td className="p-1.5">{c.teacherName} ({c.teacherSubject})</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {smartPreviewResult.warnings.length > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1.5">
                    <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>حصص بقيت شاغرة (لا تُسند لمعلم من تخصص آخر):</span>
                    </span>
                    <ul className="list-disc pr-5 space-y-0.5 text-[11px] text-amber-900 leading-relaxed">
                      {smartPreviewResult.warnings.map((w, i) => <li key={i}>{w}</li>)}
                    </ul>
                  </div>
                )}

                {/* Workload breakdown table */}
                <div className="space-y-1">
                  <span className="text-[11px] font-bold text-slate-600 block">توزيع النصاب الناتج للمعلمين:</span>
                  <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl bg-white text-xs">
                    <table className="w-full text-right border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                          <th className="p-2 font-bold">المعلم</th>
                          <th className="p-2 font-bold">المادة</th>
                          <th className="p-2 font-bold text-center">الحصص الحالية</th>
                          <th className="p-2 font-bold text-center">النصاب المستهدف</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {teachers.map(t => {
                          const count = smartPreviewResult.slots.filter(s => s.employeeId === t.id).length;
                          return (
                            <tr key={t.id} className="hover:bg-slate-50">
                              <td className="p-2 font-bold text-slate-800">{t.name}</td>
                              <td className="p-2 text-slate-600">{t.subject}</td>
                              <td className="p-2 text-center font-bold text-emerald-700">{count} حصص</td>
                              <td className="p-2 text-center text-slate-500">{t.weeklyLoad || Math.min(24, t.maxPeriodsPerWeek || 24)} حصة</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Apply Button */}
                <div className="pt-2 flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setIsSmartModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleApplySmartDistribution}
                    className="px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-sm"
                  >
                    <CheckCheck className="w-4 h-4" />
                    <span>تأكيد وتطبيق هذا التوزيع على الجدول</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Print & PDF Preview Modal */}
      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title={viewMode === 'class' ? `جدول حصص الفصل: ${(classrooms.find(c => c.id === selectedClassId) || classrooms[0])?.name || ''}` : `جدول حصص المعلم: ${(employees.find(e => e.id === activeTeacherFilter) || employees[0])?.name || ''}`}
        subtitle="جدول الحصص الأسبوعي المعتمد"
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-4">
          <table className="w-full text-center border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border">اليوم / الحصة</th>
                {PERIODS.map(p => (
                  <th key={p} className="p-2 border">الحصة {p}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS.map(day => (
                <tr key={day}>
                  <td className="p-2 border font-bold bg-slate-50">{DAYS_MAP[day]?.ar}</td>
                  {PERIODS.map(period => {
                    const slot = timetableSlots.find(s => 
                      s.day === day && 
                      s.periodNumber === period && 
                      (viewMode === 'class' ? s.classId === selectedClassId : s.employeeId === activeTeacherFilter)
                    );

                    return (
                      <td key={period} className="p-2 border text-center h-16 align-middle">
                        {slot ? (
                          <div className="space-y-0.5">
                            <div className="font-bold text-emerald-900">{slot.subject}</div>
                            <div className="text-[10px] text-slate-600">
                              {viewMode === 'class' ? slot.employeeName : slot.className}
                            </div>
                            {slot.room && <div className="text-[9px] text-slate-400">({slot.room})</div>}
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
      </PrintPreviewModal>
    </div>
  );
};
