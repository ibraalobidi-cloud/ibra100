import { useDateMode } from '../lib/dateMode';
import React, { useState } from 'react';
import { 
  Calendar as CalendarIcon, Plus, ChevronRight, ChevronLeft, Bell, Clock, MapPin, 
  Users, AlertCircle, Trash2, Edit, Sparkles, Printer, FileSpreadsheet, Filter, Check, X,
  Briefcase, GraduationCap, Award, CalendarDays, ShieldCheck
} from 'lucide-react';
import { AcademicEvent, AcademicEventType, SchoolSettings, UserSession, TimetableSlot, SupervisionDuty, SubstituteAssignment, DayOfWeek } from '../types';
import { PrintPreviewModal } from './PrintPreviewModal';
import { triggerPrint } from '../utils/printService';
import { exportToCSV } from '../utils/helpers';
import { sendNotification } from '../utils/notificationService';
import { motion, AnimatePresence } from 'motion/react';

interface SchoolCalendarProps {
  timetableSlots?: TimetableSlot[];
  supervisionDuties?: SupervisionDuty[];
  substituteAssignments?: SubstituteAssignment[];
  events: AcademicEvent[];
  onAddEvent: (event: Omit<AcademicEvent, 'id'>) => void;
  onUpdateEvent: (event: AcademicEvent) => void;
  onDeleteEvent: (eventId: string) => void;
  settings: SchoolSettings;
  userSession: UserSession;
  onAddNotificationHistory?: (item: { title: string; body: string; type: 'period' | 'duty' | 'system' }) => void;
}

export const EVENT_TYPE_CONFIG: Record<AcademicEventType, { label: string; bg: string; text: string; border: string; icon: string }> = {
  holiday: { label: 'عطلة رسمية / إجازة', bg: 'bg-rose-50 dark:bg-rose-950/60', text: 'text-rose-700 dark:text-rose-300', border: 'border-rose-200 dark:border-rose-800', icon: '🌴' },
  exam: { label: 'اختبارات وتقييم', bg: 'bg-amber-50 dark:bg-amber-950/60', text: 'text-amber-800 dark:text-amber-300', border: 'border-amber-200 dark:border-amber-800', icon: '📝' },
  meeting: { label: 'اجتماع مجلس المعلمين', bg: 'bg-blue-50 dark:bg-blue-950/60', text: 'text-blue-700 dark:text-blue-300', border: 'border-blue-200 dark:border-blue-800', icon: '🤝' },
  workshop: { label: 'ورشة عمل وتطوير', bg: 'bg-purple-50 dark:bg-purple-950/60', text: 'text-purple-700 dark:text-purple-300', border: 'border-purple-200 dark:border-purple-800', icon: '🎓' },
  event: { label: 'فاعلية / يوم مفتوح', bg: 'bg-emerald-50 dark:bg-emerald-950/60', text: 'text-emerald-700 dark:text-emerald-300', border: 'border-emerald-200 dark:border-emerald-800', icon: '🌟' },
  other: { label: 'حدث عام / أخرى', bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-700 dark:text-slate-300', border: 'border-slate-200 dark:border-slate-700', icon: '📌' },
};

export const TARGET_AUDIENCE_LABELS: Record<string, string> = {
  all: 'الجميع (طلاب وكادر)',
  teachers: 'الكادر التعليمي فقط',
  admins: 'الكادر الإداري فقط',
  students: 'الطلاب وأولياء الأمور',
};

const TEMPLATE_EVENTS = [
  {
    title: 'اجتماع مجلس المعلمين والإدارة الدوري',
    type: 'meeting' as AcademicEventType,
    startTime: '09:30',
    endTime: '11:00',
    location: 'قاعة الاجتماعات الرئيسية',
    description: 'مناقشة سير العملية التعليمية وتقارير الانضباط ومتابعة خطط الحصص.',
    targetAudience: 'teachers' as const,
    notifyBeforeHours: 24,
  },
  {
    title: 'إجازة نهاية أسبوع مطولة لكادر المدرسة',
    type: 'holiday' as AcademicEventType,
    description: 'إجازة مطولة رسمية معتمدة لكافة منسوبي المدرسة.',
    targetAudience: 'all' as const,
    notifyBeforeHours: 24,
  },
  {
    title: 'بداية اختبارات منتصف الفصل الدراسي',
    type: 'exam' as AcademicEventType,
    startTime: '07:30',
    endTime: '11:30',
    location: 'قاعات الاختبارات',
    description: 'بدء الجداول التحريرية الشاملة للطلاب.',
    targetAudience: 'all' as const,
    notifyBeforeHours: 48,
  },
  {
    title: 'ورشة تطوير مهني: استخدام التقنية في التعليم',
    type: 'workshop' as AcademicEventType,
    startTime: '10:00',
    endTime: '12:00',
    location: 'معمل الحاسب والابتكار',
    description: 'ورشة عمل تدريبية رفع كفاءة واستراتيجيات التدريس الرقمي.',
    targetAudience: 'teachers' as const,
    notifyBeforeHours: 12,
  },
];

export const SchoolCalendar: React.FC<SchoolCalendarProps> = ({
  timetableSlots,
  supervisionDuties,
  substituteAssignments,
  events,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  settings,
  userSession,
  onAddNotificationHistory,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEvent | null>(null);

  // Form state
  const [eventToDelete, setEventToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    type: 'meeting' as AcademicEventType,
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
    startTime: '09:00',
    endTime: '10:00',
    location: '',
    description: '',
    targetAudience: 'all' as 'all' | 'teachers' | 'students' | 'admins',
    notifyBeforeHours: 24,
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    'يناير (1)', 'فبراير (2)', 'مارس (3)', 'أبريل (4)', 'مايو (5)', 'يونيو (6)',
    'يوليو (7)', 'أغسطس (8)', 'سبتمبر (9)', 'أكتوبر (10)', 'نوفمبر (11)', 'ديسمبر (12)'
  ];

  const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const dateMode = useDateMode();
  // الأشهر الهجرية التي يغطيها هذا الشهر الميلادي، مثل: «جمادى الآخرة - رجب 1448 هـ»
  const hijriMonthRange = (() => {
    try {
      const fmt = (d: Date) => new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { month: 'long', year: 'numeric', numberingSystem: 'latn' } as Intl.DateTimeFormatOptions).formatToParts(d);
      const a = fmt(new Date(year, month, 1, 12));
      const b = fmt(new Date(year, month, daysInMonth, 12));
      const mA = a.find(p => p.type === 'month')?.value, yA = a.find(p => p.type === 'year')?.value;
      const mB = b.find(p => p.type === 'month')?.value, yB = b.find(p => p.type === 'year')?.value;
      if (!mA || !yA) return '';
      if (mA === mB) return `${mA} ${yA} هـ`;
      return yA === yB ? `${mA} - ${mB} ${yB} هـ` : `${mA} ${yA} - ${mB} ${yB} هـ`;
    } catch {
      return '';
    }
  })();

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  const openAddModal = (dateStr?: string) => {
    setEditingEvent(null);
    setFormData({
      title: '',
      type: 'meeting',
      startDate: dateStr || new Date().toISOString().split('T')[0],
      endDate: '',
      startTime: '09:00',
      endTime: '10:00',
      location: '',
      description: '',
      targetAudience: 'all',
      notifyBeforeHours: 24,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (event: AcademicEvent) => {
    setEditingEvent(event);
    setFormData({
      title: event.title,
      type: event.type,
      startDate: event.startDate,
      endDate: event.endDate || '',
      startTime: event.startTime || '09:00',
      endTime: event.endTime || '10:00',
      location: event.location || '',
      description: event.description || '',
      targetAudience: event.targetAudience || 'all',
      notifyBeforeHours: event.notifyBeforeHours || 24,
    });
    setIsModalOpen(true);
  };

  const handleApplyTemplate = (tmpl: typeof TEMPLATE_EVENTS[0]) => {
    setFormData(prev => ({
      ...prev,
      title: tmpl.title,
      type: tmpl.type,
      startTime: tmpl.startTime || '',
      endTime: tmpl.endTime || '',
      location: tmpl.location || '',
      description: tmpl.description || '',
      targetAudience: tmpl.targetAudience,
      notifyBeforeHours: tmpl.notifyBeforeHours,
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title.trim() || !formData.startDate) {
      alert('يرجى كتابة عنوان الحدث وتحديد تاريخ البداية.');
      return;
    }

    if (editingEvent) {
      onUpdateEvent({
        ...editingEvent,
        ...formData,
      });
    } else {
      onAddEvent({
        ...formData,
        createdBy: userSession.userName || 'مدير المدرسة',
      });
    }

    setIsModalOpen(false);
  };

  const handleSendInstantNotification = (event: AcademicEvent) => {
    const config = EVENT_TYPE_CONFIG[event.type];
    const notifyTitle = `📢 إشعار تقويم مدرسي: ${event.title}`;
    const notifyBody = `${config.icon} التاريخ: ${event.startDate}${event.startTime ? ` الساعة ${event.startTime}` : ''} | ${event.description || 'تذكير بحدث تقويم المدرسة'}`;

    sendNotification(notifyTitle, notifyBody, undefined, settings.enableSoundNotifications !== false);
    if (onAddNotificationHistory) {
      onAddNotificationHistory({
        title: notifyTitle,
        body: notifyBody,
        type: 'system',
      });
    }

    alert(`تم إرسال إشعار فوري لجميع المستخدمين بنجاح! 🚀\n"${event.title}"`);
  };

  const filteredEvents = events.filter(e => {
    if (selectedTypeFilter !== 'all' && e.type !== selectedTypeFilter) return false;
    return true;
  });

  const yearMonthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
  const monthEvents = filteredEvents.filter(e => e.startDate.startsWith(yearMonthStr));

  const handleExportEvents = () => {
    const rows = filteredEvents.map(e => ({
      'عنوان الحدث': e.title,
      'نوع الحدث': EVENT_TYPE_CONFIG[e.type]?.label || e.type,
      'تاريخ البداية': e.startDate,
      'تاريخ النهاية': e.endDate || e.startDate,
      'التوقيت': e.startTime ? `${e.startTime} - ${e.endTime || ''}` : 'طوال اليوم',
      'المكان': e.location || 'غير محدد',
      'الفئة المستهدفة': TARGET_AUDIENCE_LABELS[e.targetAudience || 'all'],
      'الوصف': e.description || '',
    }));
    exportToCSV(`التقويم_الدراسي_${yearMonthStr}.csv`, rows);
  };

  const handlePrintCalendar = () => {
    setIsPrintModalOpen(true);
  };

  const todayStr = new Date().toISOString().split('T')[0];
  
  const todayDayIdx = new Date().getDay();
  const daysArr: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  const todayDayName = (todayDayIdx >= 0 && todayDayIdx <= 4) ? daysArr[todayDayIdx] : null;

  const myClasses = (timetableSlots || [])
    .filter(s => s.employeeId === userSession.employeeId && s.day === todayDayName)
    .sort((a, b) => a.periodNumber - b.periodNumber);
    
  const myDuties = (supervisionDuties || [])
    .filter(d => d.day === todayDayName && d.assignedEmployees.some(e => e.employeeId === userSession.employeeId));
    
  const mySubstitutes = (substituteAssignments || [])
    .filter(s => s.substituteTeacherId === userSession.employeeId && s.date === todayStr);

  const hasAnyTasks = myClasses.length > 0 || myDuties.length > 0 || mySubstitutes.length > 0;

  const SHIFT_NAMES: Record<string, string> = {
    morning_assembly: 'طابور الصباح',
    first_recess: 'الفسحة الأولى',
    second_recess: 'الفسحة الثانية',
    dismissal: 'الانصراف',
    general_corridors: 'الممرات'
  };

  return (
    <div className="space-y-6">
      {/* Daily Tasks Panel */}
      {userSession.employeeId && (
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs print:hidden">
          <div className="flex items-center gap-2 mb-4">
            <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">المهام اليومية</h2>
          </div>
          
          {!hasAnyTasks ? (
            <div className="text-slate-500 dark:text-slate-400 text-sm py-4 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-700">
              لا توجد مهام مسجلة لك لهذا اليوم.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Classes */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <GraduationCap className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  الحصص الأساسية
                </h3>
                {myClasses.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500">لا يوجد حصص اليوم</p>
                ) : (
                  <div className="space-y-2">
                    {myClasses.map(c => (
                      <div key={c.id} className="p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/50 rounded-xl flex justify-between items-center">
                        <div>
                          <p className="font-bold text-emerald-900 dark:text-emerald-100 text-xs">{c.subject}</p>
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">{c.className}</p>
                        </div>
                        <span className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs font-bold shrink-0">
                          {c.periodNumber}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              
              {/* Substitutes */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  حصص الانتظار
                </h3>
                {mySubstitutes.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500">لا يوجد حصص انتظار</p>
                ) : (
                  <div className="space-y-2">
                    {mySubstitutes.map(s => (
                      <div key={s.id} className="p-3 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/50 rounded-xl flex justify-between items-center">
                        <div>
                          <p className="font-bold text-amber-900 dark:text-amber-100 text-xs">بديل لـ: {s.absentTeacherName}</p>
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">{s.className}</p>
                        </div>
                        <span className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-300 flex items-center justify-center text-xs font-bold shrink-0">
                          {s.periodNumber}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Supervision */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  المناوبة والإشراف
                </h3>
                {myDuties.length === 0 ? (
                  <p className="text-xs text-slate-400 dark:text-slate-500">لا يوجد مناوبة اليوم</p>
                ) : (
                  <div className="space-y-2">
                    {myDuties.map(d => {
                      const isLeader = d.assignedEmployees.find(e => e.employeeId === userSession.employeeId)?.isLeader;
                      return (
                        <div key={d.id} className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/50 rounded-xl space-y-1">
                          <div className="flex justify-between items-start">
                            <p className="font-bold text-blue-900 dark:text-blue-100 text-xs">{SHIFT_NAMES[d.shiftType] || d.shiftType}</p>
                            {isLeader && (
                              <span className="text-[9px] px-1.5 py-0.5 bg-blue-200 dark:bg-blue-800 text-blue-800 dark:text-blue-200 rounded font-bold">مشرف</span>
                            )}
                          </div>
                          <p className="text-[10px] text-blue-600 dark:text-blue-400 flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            <span className="truncate">{d.zone}</span>
                          </p>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

            </div>
          )}
        </div>
      )}
      {/* Top Banner & Main Controls */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 print:hidden">
        <div>
          <h2 className="text-[12px] leading-[20px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>التقويم الدراسي والأحداث المدرسية</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            جدولة الفعاليات، العطل الرسمية، مواعيد الاختبارات، واجتماعات مجلس المعلمين مع تفعيل التنبيهات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userSession.role === 'admin' && (
            <button
              onClick={() => openAddModal()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة حدث للتقويم</span>
            </button>
          )}

          <button
            onClick={handleExportEvents}
            className="px-3.5 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-medium text-xs flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>تصدير CSV</span>
          </button>

          <button
            onClick={handlePrintCalendar}
            className="px-3.5 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl font-medium text-xs flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة التقويم</span>
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar text-xs">
        <button
          onClick={() => setSelectedTypeFilter('all')}
          className={`px-3.5 py-1.5 rounded-xl font-bold border transition-colors shrink-0 ${
            selectedTypeFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900 dark:border-slate-100'
              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
          }`}
        >
          كل الأحداث ({events.length})
        </button>

        {(Object.keys(EVENT_TYPE_CONFIG) as AcademicEventType[]).map(typeKey => {
          const cfg = EVENT_TYPE_CONFIG[typeKey];
          const count = events.filter(e => e.type === typeKey).length;
          return (
            <button
              key={typeKey}
              onClick={() => setSelectedTypeFilter(typeKey)}
              className={`px-3 py-1.5 rounded-xl font-semibold border transition-colors shrink-0 flex items-center gap-1.5 ${
                selectedTypeFilter === typeKey
                  ? `${cfg.bg} ${cfg.text} ${cfg.border} ring-2 ring-emerald-500/20`
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>{cfg.icon}</span>
              <span>{cfg.label}</span>
              <span className="font-mono text-[10px] opacity-80 bg-black/5 dark:bg-white/10 px-1.5 py-0.2 rounded-full">
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Main Grid & Events Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Calendar Month View */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col">
          {/* Calendar Month Header */}
          <div className="p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h3 className="font-extrabold text-slate-900 dark:text-slate-100 text-base font-mono">
                {dateMode === 'hijri' ? hijriMonthRange : `${monthNames[month]} ${year}`}
              </h3>
              {dateMode === 'both' && (
                <span className="text-[11px] text-slate-500 font-bold">{hijriMonthRange}</span>
              )}
              <button
                onClick={handleToday}
                className="px-2.5 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-emerald-700 dark:text-emerald-400 text-[11px] font-bold rounded-lg border border-slate-200 dark:border-slate-700 transition-colors"
              >
                اليوم
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={handlePrevMonth}
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
                title="الشهر السابق"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <button
                onClick={handleNextMonth}
                className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 rounded-lg transition-colors"
                title="الشهر التالي"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Days of Week Header */}
          <div className="grid grid-cols-7 text-center bg-slate-100/70 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold text-slate-600 dark:text-slate-400 py-2">
            <div>الأحد</div>
            <div>الإثنين</div>
            <div>الثلاثاء</div>
            <div>الأربعاء</div>
            <div>الخميس</div>
            <div className="text-slate-400 dark:text-slate-500">الجمعة</div>
            <div className="text-slate-400 dark:text-slate-500">السبت</div>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 auto-rows-fr bg-slate-100 dark:bg-slate-800 gap-[1px]">
            {/* Blank padding cells for start of month */}
            {Array.from({ length: firstDayOfMonth }).map((_, i) => (
              <div key={`blank-${i}`} className="bg-slate-50/50 dark:bg-slate-950/40 min-h-[75px] sm:min-h-[90px]" />
            ))}

            {/* Days of month */}
            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1;
              const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
              const isToday = dateStr === todayStr;

              const dayEvents = filteredEvents.filter(e => {
                if (e.startDate === dateStr) return true;
                if (e.endDate && e.startDate <= dateStr && e.endDate >= dateStr) return true;
                return false;
              });

              const hijriDayStr = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', numberingSystem: 'latn' } as Intl.DateTimeFormatOptions).format(new Date(year, month, dayNum));

              return (
                <div
                  key={dayNum}
                  onClick={() => userSession.role === 'admin' && openAddModal(dateStr)}
                  className={`bg-white dark:bg-slate-900 min-h-[75px] sm:min-h-[90px] p-1.5 transition-colors relative flex flex-col justify-between group cursor-pointer ${
                    isToday ? 'ring-2 ring-emerald-500 ring-inset bg-emerald-50/20 dark:bg-emerald-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-xs font-mono font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                          isToday
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {dateMode === 'hijri' ? hijriDayStr : dayNum}
                      </span>
                      {dateMode !== 'gregorian' && (
                        <span className="text-[9px] text-slate-400 font-bold">{dateMode === 'hijri' ? dayNum : hijriDayStr}</span>
                      )}
                    </div>
                    {userSession.role === 'admin' && (
                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                        + حدث
                      </span>
                    )}
                  </div>

                  {/* Day Events Indicators */}
                  <div className="space-y-1 mt-1 flex-1 overflow-y-auto max-h-[55px] no-scrollbar">
                    {dayEvents.map(ev => {
                      const cfg = EVENT_TYPE_CONFIG[ev.type];
                      return (
                        <div
                          key={ev.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(ev);
                          }}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border truncate flex items-center gap-1 ${cfg.bg} ${cfg.text} ${cfg.border}`}
                          title={`${ev.title} (${cfg.label})`}
                        >
                          <span className="shrink-0">{cfg.icon}</span>
                          <span className="truncate">{ev.title}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Events Feed & Quick Templates */}
        <div className="space-y-4">
          {/* Quick Event Templates Card (for Admin) */}
          {userSession.role === 'admin' && (
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-bold text-xs border-b border-slate-100 dark:border-slate-800 pb-2">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>نماذج سريعة لإضافة الأحداث الشائعة</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TEMPLATE_EVENTS.map((tmpl, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      openAddModal();
                      handleApplyTemplate(tmpl);
                    }}
                    className="p-2 bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200/80 dark:border-slate-700/60 rounded-xl text-right transition-all group"
                  >
                    <div className="font-bold text-[11px] text-slate-800 dark:text-slate-200 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 flex items-center justify-between">
                      <span className="truncate">{tmpl.title}</span>
                      <Plus className="w-3 h-3 shrink-0 opacity-60" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Month Events List Feed */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>أحداث وفعاليات الشهر المعروض ({monthEvents.length})</span>
              </h3>
            </div>

            {monthEvents.length > 0 ? (
              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-0.5">
                {monthEvents.map(ev => {
                  const cfg = EVENT_TYPE_CONFIG[ev.type];
                  return (
                    <div
                      key={ev.id}
                      className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${cfg.bg} ${cfg.border}`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div className="space-y-1">
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border bg-white/60 dark:bg-slate-900/60 ${cfg.text} ${cfg.border}`}>
                            <span>{cfg.icon}</span>
                            <span>{cfg.label}</span>
                          </span>
                          <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100 leading-snug">
                            {ev.title}
                          </h4>
                        </div>

                        {/* Action buttons */}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleSendInstantNotification(ev)}
                            className="p-1.5 bg-white dark:bg-slate-900 hover:bg-emerald-50 text-emerald-600 dark:text-emerald-400 rounded-lg border border-emerald-200 dark:border-emerald-800 transition-colors shadow-2xs"
                            title="إرسال إشعار فوري لجميع المستخدمين عبر النظام"
                          >
                            <Bell className="w-3.5 h-3.5" />
                          </button>
                          {userSession.role === 'admin' && (
                            <>
                              <button
                                onClick={() => openEditModal(ev)}
                                className="p-1.5 bg-white dark:bg-slate-900 hover:bg-slate-100 text-slate-600 dark:text-slate-300 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors shadow-2xs"
                                title="تعديل"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setEventToDelete(ev.id)}
                                className="p-1.5 bg-white dark:bg-slate-900 hover:bg-rose-50 text-rose-600 rounded-lg border border-rose-200 dark:border-rose-900 transition-colors shadow-2xs"
                                title="حذف"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Event Meta Details */}
                      <div className="grid grid-cols-2 gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-400 pt-1 border-t border-slate-200/50 dark:border-slate-700/50">
                        <div className="flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>{ev.startDate}{ev.startTime ? ` (${ev.startTime})` : ''}</span>
                        </div>
                        {ev.location && (
                          <div className="flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{ev.location}</span>
                          </div>
                        )}
                      </div>

                      {ev.description && (
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white/40 dark:bg-slate-900/40 p-2 rounded-xl text-justify border border-white/20 dark:border-slate-800/20">
                          {ev.description}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-8 text-center text-slate-400 space-y-2">
                <CalendarIcon className="w-8 h-8 mx-auto opacity-40" />
                <p className="text-xs">لا توجد أحداث مجدولة لهذا الشهر حتى الآن.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Event Modal */}
      <AnimatePresence>
        {/* Delete Confirmation Modal */}
      {eventToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-sm border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="p-6 text-center space-y-4">
              <div className="w-16 h-16 bg-rose-50 dark:bg-rose-900/20 rounded-full flex items-center justify-center mx-auto text-rose-600 dark:text-rose-400">
                <Trash2 className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">تأكيد الحذف</h3>
              <p className="text-slate-600 dark:text-slate-400 text-sm">
                هل أنت متأكد من حذف هذا الحدث؟ لا يمكن التراجع عن هذا الإجراء.
              </p>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEventToDelete(null)}
                  className="px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEvent(eventToDelete);
                    setEventToDelete(null);
                  }}
                  className="px-4 py-2 text-sm font-bold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors"
                >
                  نعم، احذف الحدث
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-fade-in print:hidden">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                    <CalendarIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-white">
                      {editingEvent ? 'تعديل حدث التقويم الدراسي' : 'إضافة حدث جديد للتقويم الدراسي'}
                    </h3>
                    <p className="text-[11px] text-slate-400">تحديد المواعيد والفعاليات والتنبيهات المدرسية</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    عنوان الحدث / المناسبة <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثلاً: اجتماع مجلس المعلمين الثاني، اختبار العلوم..."
                    value={formData.title}
                    onChange={e => setFormData({ ...formData, title: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      نوع الحدث
                    </label>
                    <select
                      value={formData.type}
                      onChange={e => setFormData({ ...formData, type: e.target.value as AcademicEventType })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    >
                      {(Object.keys(EVENT_TYPE_CONFIG) as AcademicEventType[]).map(t => (
                        <option key={t} value={t}>{EVENT_TYPE_CONFIG[t].icon} {EVENT_TYPE_CONFIG[t].label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الفئة المستهدفة
                    </label>
                    <select
                      value={formData.targetAudience}
                      onChange={e => setFormData({ ...formData, targetAudience: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    >
                      <option value="all">الجميع (كادر وطلاب)</option>
                      <option value="teachers">الكادر التعليمي والمعلمون</option>
                      <option value="admins">الكادر الإداري</option>
                      <option value="students">الطلاب وأولياء الأمور</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ البداية <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      required
                      value={formData.startDate}
                      onChange={e => setFormData({ ...formData, startDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      تاريخ النهاية (اختياري)
                    </label>
                    <input
                      type="date"
                      value={formData.endDate}
                      onChange={e => setFormData({ ...formData, endDate: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      وقت البداية (اختياري)
                    </label>
                    <input
                      type="time"
                      value={formData.startTime}
                      onChange={e => setFormData({ ...formData, startTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      وقت النهاية (اختياري)
                    </label>
                    <input
                      type="time"
                      value={formData.endTime}
                      onChange={e => setFormData({ ...formData, endTime: e.target.value })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    الموقع / المقر
                  </label>
                  <input
                    type="text"
                    placeholder="مثلاً: قاعة الاجتماعات، معمل الحاسب، المسرح..."
                    value={formData.location}
                    onChange={e => setFormData({ ...formData, location: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    توقيت إرسال التنبيه التلقائي للنظام
                  </label>
                  <select
                    value={formData.notifyBeforeHours}
                    onChange={e => setFormData({ ...formData, notifyBeforeHours: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                  >
                    <option value={1}>قبل الموعد بـ ساعة واحدة</option>
                    <option value={12}>قبل الموعد بـ 12 ساعة</option>
                    <option value={24}>قبل الموعد بـ 24 ساعة (يوم كامل)</option>
                    <option value={48}>قبل الموعد بـ 48 ساعة (يومين)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تفاصيل وملاحظات إضافية
                  </label>
                  <textarea
                    rows={3}
                    placeholder="اكتب تفاصيل جدول الأعمال أو تعليمات الحضور..."
                    value={formData.description}
                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium focus:outline-none focus:border-emerald-500 dark:text-white"
                  />
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>{editingEvent ? 'حفظ التغييرات' : 'إضافة للتقويم'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <PrintPreviewModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        title="جدول التقويم الدراسي والفعاليات المدرسية"
        subtitle={`شهر ${monthNames[month]} - العام الدراسي ${settings.academicYear}`}
        settings={settings}
        orientation="landscape"
      >
        <div className="space-y-4">
          <table className="w-full text-center border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="p-2 border">اسم الفاعلية / الحدث</th>
                <th className="p-2 border">النوع</th>
                <th className="p-2 border">التاريخ</th>
                <th className="p-2 border">الوقت</th>
                <th className="p-2 border">الموقع</th>
                <th className="p-2 border">الفئة المستهدفة</th>
              </tr>
            </thead>
            <tbody>
              {monthEvents.length > 0 ? (
                monthEvents.map(e => (
                  <tr key={e.id}>
                    <td className="p-2 border font-bold text-slate-800">{e.title}</td>
                    <td className="p-2 border">{EVENT_TYPE_CONFIG[e.type]?.label || e.type}</td>
                    <td className="p-2 border">{e.startDate}{e.endDate && e.endDate !== e.startDate ? ` إلى ${e.endDate}` : ''}</td>
                    <td className="p-2 border">{e.startTime ? `${e.startTime} - ${e.endTime || ''}` : 'طوال اليوم'}</td>
                    <td className="p-2 border">{e.location || '-'}</td>
                    <td className="p-2 border">{TARGET_AUDIENCE_LABELS[e.targetAudience || 'all']}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="p-4 text-slate-500 font-bold bg-slate-50">لا توجد أحداث مسجلة لهذا الشهر</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </PrintPreviewModal>
    </div>
  );
};
