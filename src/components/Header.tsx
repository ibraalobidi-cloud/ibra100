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

  return (
    <header className="bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 sticky top-0 z-20 print:hidden transition-colors w-full">
      <div className="w-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          
          {/* Zone 1 (Right in RTL): Mobile Toggle + Active Section Info */}
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Button */}
            <button
              onClick={onToggleMobileSidebar}
              className="lg:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200/60 dark:border-slate-700/60"
              aria-label="فتح القائمة الجانبية"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Current Section Title & Subtitle */}
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/60 dark:border-emerald-800/60 flex items-center justify-center text-emerald-700 dark:text-emerald-400 shrink-0">
                <TabIcon className="w-4 h-4" strokeWidth={2} />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight">
                  {currentTabInfo.title}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block truncate">
                  {currentTabInfo.subtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Zone 2 (Center in RTL): Date Badge */}
          <button
            type="button"
            onClick={cycleDateMode}
            title={`طريقة عرض التاريخ: ${DATE_MODE_LABELS[dateMode]} — اضغط للتبديل إلى ${DATE_MODE_LABELS[NEXT_DATE_MODE[dateMode]]}`}
            className="hidden md:flex items-center gap-2 px-3 py-1.5 bg-slate-50 dark:bg-slate-800/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200/60 dark:border-slate-700/60 hover:border-emerald-300 dark:hover:border-emerald-800 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{getDualDateString(new Date())}</span>
            <span className="flex items-center gap-1 ps-2 ms-1 border-s border-slate-200 dark:border-slate-700 text-[10px] text-emerald-700 dark:text-emerald-400">
              <ArrowLeftRight className="w-3 h-3" />
              {DATE_MODE_LABELS[dateMode]}
            </span>
          </button>

          {/* Zone 3 (Left in RTL): Stats, Alerts, Controls */}
          <div className="flex items-center gap-2">
            {/* Admin Stats Pill */}
            {userSession.role === 'admin' && (
              <div className="hidden xl:flex items-center gap-3 px-3 py-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200/60 dark:border-slate-800/60 text-xs">
                <div className="flex items-center gap-1">
                  <span className="text-slate-500 dark:text-slate-400">الكادر:</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">{stats.totalEmployees}</span>
                </div>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
                <div className="flex items-center gap-1">
                  <span className="text-slate-500 dark:text-slate-400">تأخير اليوم:</span>
                  <span className={`font-bold tabular-nums ${stats.todayLateCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                    {stats.todayLateCount}
                  </span>
                </div>
              </div>
            )}

            {/* Email Alerts Modal Button */}
            {onOpenEmailAlertsModal && userSession.role === 'admin' && (
              <button
                onClick={onOpenEmailAlertsModal}
                className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200/60 dark:border-slate-700/60"
                title="تنبيهات البريد الإلكتروني العاجلة"
              >
                <MailCheck className="w-4 h-4" strokeWidth={1.75} />
                {vacantEmailAlertsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
                )}
              </button>
            )}

            {/* Help Guide (شرح طريقة الاستخدام للصفحة الحالية) */}
            <button
              onClick={() => setIsHelpOpen(true)}
              className="flex items-center gap-1.5 px-2.5 py-2 text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 rounded-xl transition-colors border border-emerald-200/70 dark:border-emerald-800/70 text-xs font-semibold"
              title="شرح طريقة الاستخدام لهذه الصفحة"
              aria-label="شرح طريقة الاستخدام لهذه الصفحة"
            >
              <CircleHelp className="w-4 h-4" strokeWidth={1.75} />
              <span className="hidden sm:inline">شرح</span>
            </button>

            {/* Notifications Bell */}
            <button
              onClick={onOpenNotifications}
              className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200/60 dark:border-slate-700/60"
              title="مركز الإشعارات والتنبيهات المدرسية"
            >
              <BellRing className="w-4 h-4" strokeWidth={1.75} />
              {uncoveredCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full"></span>
              )}
            </button>

            {/* Theme Toggle */}
            <button
              onClick={onToggleDarkMode}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200/60 dark:border-slate-700/60"
              title={isDarkMode ? 'التحويل للوضع الفاتح' : 'التحويل للوضع الداكن'}
            >
              {isDarkMode ? (
                <SunMedium className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
              ) : (
                <MoonStar className="w-4 h-4 text-slate-600" strokeWidth={1.75} />
              )}
            </button>

            {/* Settings Trigger */}
            <button
              onClick={onOpenSettings}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-slate-200/60 dark:border-slate-700/60"
              title="إعدادات النظام والمنشأة"
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </button>

            {/* User Profile / Logout */}
            <div className="flex items-center gap-1.5 pr-1 border-r border-slate-200 dark:border-slate-800">
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-700 hover:text-rose-700 dark:text-slate-300 dark:hover:text-rose-300 rounded-xl transition-all border border-slate-200/80 dark:border-slate-700/80 text-xs font-semibold"
                title="تسجيل الخروج"
              >
                <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {userSession.userName.charAt(0)}
                </div>
                <span className="hidden sm:inline font-medium text-slate-900 dark:text-white max-w-[80px] truncate">
                  {userSession.userName}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
              </button>
            </div>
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
