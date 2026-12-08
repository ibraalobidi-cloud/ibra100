import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpGuideModal } from './HelpGuideModal';
import { 
  CircleHelp,
  Menu, 
  BellRing, 
  MailCheck, 
  SunMedium, 
  MoonStar, 
  SlidersHorizontal,
  LogOut,
  CalendarDays,
  LayoutDashboard,
  UsersRound,
  CalendarRange,
  ArrowLeftRight,
  Eye,
  Fingerprint,
  ListTodo,
  TrendingUp
} from 'lucide-react';
import { SchoolSettings, UserSession } from '../types';
import { getDualDateString } from '../utils/helpers';
import { useDateMode, cycleDateMode, DATE_MODE_LABELS, DateMode } from '../lib/dateMode';
import { PWAInstallButton } from './PWAInstallButton';

const NEXT_DATE_MODE: Record<DateMode, DateMode> = { both: 'hijri', hijri: 'gregorian', gregorian: 'both' };

export type TabType = 'employees' | 'timetable' | 'substitutes' | 'supervision' | 'attendance' | 'calendar' | 'reports' | 'tasks' | 'manager';

interface HeaderProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  settings: SchoolSettings;
  onOpenSettings: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenNotifications: () => void;
  onOpenEmailAlertsModal?: () => void;
  vacantEmailAlertsCount?: number;
  userSession: UserSession;
  onLogout: () => void;
  uncoveredCount: number;
  onToggleMobileSidebar: () => void;
  stats: {
    totalEmployees: number;
    todayLateCount: number;
    totalSlots: number;
  };
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  settings,
  onOpenSettings,
  isDarkMode,
  onToggleDarkMode,
  onOpenNotifications,
  onOpenEmailAlertsModal,
  vacantEmailAlertsCount = 0,
  userSession,
  onLogout,
  uncoveredCount,
  onToggleMobileSidebar,
  stats,
}) => {
  const dateMode = useDateMode();
  const TAB_TITLES: Record<TabType, { title: string; subtitle: string; icon: React.ElementType }> = {
    manager: { title: 'لوحة المدير والقيادة المدرسية', subtitle: 'مؤشرات الانضباط ومتابعة اليوم الدراسي', icon: LayoutDashboard },
    employees: { title: 'إدارة الكادر التعليمي والإداري', subtitle: 'بيانات المعلمين، التخصصات، وأرقام التواصل', icon: UsersRound },
    timetable: { title: 'الجدول المدرسي العام', subtitle: 'توزيع الحصص الأسبوعية والفصول والمعلمين', icon: CalendarRange },
    substitutes: { title: 'حصص الانتظار وتغطية البدلاء', subtitle: 'التوزيع الذكي المتساوي للرصيد ونموذج T الفوري', icon: ArrowLeftRight },
    supervision: { title: 'المناوبة والإشراف اليومي', subtitle: 'جدول النوبات الصباحية والفسح وتأمين الانصراف', icon: Eye },
    attendance: { title: 'رصد الحضور الصباحي والتأخير', subtitle: 'سجل البصمة، دقائق التأخير، والأعذار المعتمدة', icon: Fingerprint },
    tasks: { title: 'مهامي وجدولي الشخصي', subtitle: 'استعراض الحصص والمناوبات اليومية الخاصة بك', icon: ListTodo },
    reports: { title: 'التقارير والإحصاءات المدرسية', subtitle: 'كشوف التحليل الشهري والطباعة المعتمدة', icon: TrendingUp },
    calendar: { title: 'التقويم الأكاديمي والفعاليات', subtitle: 'مواعيد الاختبارات، الإجازات، والاجتماعات', icon: CalendarDays },
  };

  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const currentTabInfo = TAB_TITLES[activeTab] || TAB_TITLES.manager;
  const TabIcon = currentTabInfo.icon;

  const iconBtn = 'relative w-9 h-9 shrink-0 flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-emerald-700 dark:hover:text-white hover:shadow-xs';

  return (
    <header className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800 sticky top-0 z-20 print:hidden w-full">
      <div className="w-full px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[4.25rem] gap-3">

          {/* القسم الحالي */}
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              onClick={onToggleMobileSidebar}
              className="lg:hidden w-10 h-10 shrink-0 flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl"
              aria-label="فتح القائمة الجانبية"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:flex w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 ring-1 ring-emerald-200/70 dark:ring-emerald-800/60 items-center justify-center text-emerald-700 dark:text-emerald-300 shrink-0">
                <TabIcon className="w-[18px] h-[18px]" strokeWidth={1.9} />
              </div>
              <div className="min-w-0">
                <p className="hidden sm:block text-[10.5px] font-semibold text-slate-400 dark:text-slate-500 leading-none mb-1">
                  {settings.schoolName || 'نظام إدارة البيئة المدرسية'}
                </p>
                <h2 className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-tight truncate">
                  {currentTabInfo.title}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden lg:block truncate mt-0.5">
                  {currentTabInfo.subtitle}
                </p>
              </div>
            </div>
          </div>

          {/* التاريخ (اضغط للتبديل بين الهجري والميلادي) */}
          <button
            type="button"
            onClick={cycleDateMode}
            title={`طريقة عرض التاريخ: ${DATE_MODE_LABELS[dateMode]} — اضغط للتبديل إلى ${DATE_MODE_LABELS[NEXT_DATE_MODE[dateMode]]}`}
            className="hidden md:flex shrink-0 whitespace-nowrap items-center gap-2.5 ps-1.5 pe-3 py-1.5 bg-white dark:bg-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 border border-slate-200 dark:border-slate-700 rounded-full text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
              <CalendarDays className="w-3.5 h-3.5" />
            </span>
            <span className="tabular-nums">{getDualDateString(new Date())}</span>
            <span className="flex items-center gap-1 ps-2 border-s border-slate-200 dark:border-slate-700 text-[10px] text-emerald-700 dark:text-emerald-300">
              <ArrowLeftRight className="w-3 h-3" />
              {DATE_MODE_LABELS[dateMode]}
            </span>
          </button>

          {/* الإحصاءات والأدوات */}
          <div className="flex items-center gap-2 shrink-0">
            {userSession.role === 'admin' && (
              <div className="hidden 2xl:flex items-center gap-1.5 text-xs whitespace-nowrap">
                <span className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                  <UsersRound className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-slate-500 dark:text-slate-400">الكادر:</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">{stats.totalEmployees}</span>
                </span>
                <span className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${stats.todayLateCount > 0 ? 'bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900' : 'bg-slate-50 border-slate-200/80 dark:bg-slate-800 dark:border-slate-700'}`}>
                  <Fingerprint className={`w-3.5 h-3.5 ${stats.todayLateCount > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
                  <span className="text-slate-500 dark:text-slate-400">تأخير اليوم:</span>
                  <span className={`font-bold tabular-nums ${stats.todayLateCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-700 dark:text-slate-300'}`}>
                    {stats.todayLateCount}
                  </span>
                </span>
              </div>
            )}

            <button
              onClick={() => setIsHelpOpen(true)}
              className="flex shrink-0 items-center gap-1.5 h-9 px-2.5 text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl ring-1 ring-emerald-200/70 dark:ring-emerald-800/70 text-xs font-semibold"
              title="شرح طريقة الاستخدام لهذه الصفحة"
              aria-label="شرح طريقة الاستخدام لهذه الصفحة"
            >
              <CircleHelp className="w-4 h-4" strokeWidth={1.8} />
              <span className="hidden xl:inline">شرح</span>
            </button>

            {/* مجموعة الأيقونات */}
            <div className="flex items-center gap-0.5 p-0.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800 ring-1 ring-slate-200/70 dark:ring-slate-700">
              {onOpenEmailAlertsModal && userSession.role === 'admin' && (
                <button
                  onClick={onOpenEmailAlertsModal}
                  className={`${iconBtn} max-sm:hidden`}
                  title="تنبيهات البريد الإلكتروني العاجلة"
                >
                  <MailCheck className="w-4 h-4" strokeWidth={1.8} />
                  {vacantEmailAlertsCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
                  )}
                </button>
              )}

              <button
                onClick={onOpenNotifications}
                className={iconBtn}
                title="مركز الإشعارات والتنبيهات المدرسية"
              >
                <BellRing className="w-4 h-4" strokeWidth={1.8} />
                {uncoveredCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full ring-2 ring-white dark:ring-slate-800"></span>
                )}
              </button>

              <button
                onClick={onToggleDarkMode}
                className={`${iconBtn} max-sm:hidden`}
                title={isDarkMode ? 'التحويل للوضع الفاتح' : 'التحويل للوضع الداكن'}
              >
                {isDarkMode ? (
                  <SunMedium className="w-4 h-4 text-amber-400" strokeWidth={1.8} />
                ) : (
                  <MoonStar className="w-4 h-4" strokeWidth={1.8} />
                )}
              </button>

              <button
                onClick={onOpenSettings}
                className={`${iconBtn} max-sm:hidden`}
                title="إعدادات النظام والمنشأة"
              >
                <SlidersHorizontal className="w-4 h-4" strokeWidth={1.8} />
              </button>
            </div>

            {/* المستخدم / تسجيل الخروج */}
            <button
              onClick={onLogout}
              className="group hidden sm:flex items-center gap-2 h-10 ps-1 pe-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold"
              title="تسجيل الخروج"
            >
              <span className="w-8 h-8 rounded-xl bg-emerald-700 text-amber-300 flex items-center justify-center text-xs font-bold">
                {userSession.userName.charAt(0)}
              </span>
              <span className="hidden sm:inline text-slate-900 dark:text-white max-w-[90px] truncate">
                {userSession.userName}
              </span>
              <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-500" strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </div>
      {isHelpOpen && createPortal(
        <HelpGuideModal activeTab={activeTab} onClose={() => setIsHelpOpen(false)} />,
        document.body
      )}
    </header>
  );
};
