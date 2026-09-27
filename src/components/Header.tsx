import React, { useState } from 'react';
import { 
  UsersRound, 
  CalendarRange, 
  ArrowLeftRight, 
  TrendingUp, 
  SlidersHorizontal, 
  Eye, 
  GraduationCap, 
  Fingerprint, 
  ListTodo, 
  SunMedium, 
  MoonStar, 
  BellRing, 
  Menu, 
  X, 
  CalendarDays, 
  MailCheck, 
  LogOut, 
  LayoutDashboard
} from 'lucide-react';
import { SchoolSettings, UserSession } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { getDualDateString } from '../utils/helpers';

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
  stats: {
    totalEmployees: number;
    todayLateCount: number;
    totalSlots: number;
  };
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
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
  stats,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const TABS = [
    { id: 'manager' as TabType, label: 'لوحة المدير', icon: LayoutDashboard, role: ['admin', 'staff'] },
    { id: 'employees' as TabType, label: 'الموظفين', icon: UsersRound, role: ['admin', 'receptionist', 'staff'] },
    { id: 'timetable' as TabType, label: 'الجدول الدراسي', icon: CalendarRange, role: ['admin', 'staff'] },
    { id: 'substitutes' as TabType, label: 'حصص الانتظار', icon: ArrowLeftRight, badge: uncoveredCount, role: ['admin', 'staff'] },
    { id: 'supervision' as TabType, label: 'المناوبة والإشراف', icon: Eye, role: ['admin', 'receptionist', 'staff'] },
    { id: 'attendance' as TabType, label: 'الحضور والانصراف', icon: Fingerprint, role: ['admin', 'receptionist', 'staff'] },
    { id: 'tasks' as TabType, label: 'مهامي الشخصية', icon: ListTodo, role: ['teacher'] },
    { id: 'reports' as TabType, label: 'التقارير والإحصاء', icon: TrendingUp, role: ['admin', 'staff'] },
    { id: 'calendar' as TabType, label: 'التقويم الأكاديمي', icon: CalendarDays, role: ['admin', 'staff'] },
  ];

  const allowedTabs = TABS.filter(tab => tab.role.includes(userSession.role));

  return (
    <header className="bg-white/95 dark:bg-[#0f172a]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 sticky top-0 z-40 print:hidden transition-colors w-full">
      <div className="w-full max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          
          {/* Zone 1: Brand & School Title */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 flex items-center justify-center text-white shadow-sm ring-1 ring-white/20">
              <GraduationCap className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight tracking-tight">
                {settings.schoolName}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1.5 mt-0.5">
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">بوابة الإدارة المدرسية</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                <span>{getDualDateString(new Date())}</span>
              </div>
            </div>
          </div>

          {/* Zone 2: Navigation Segmented Control */}
          <nav 
            className="hidden xl:flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-slate-900/90 rounded-xl border border-slate-200/60 dark:border-slate-800/60"
            aria-label="التنقل الرئيسي"
          >
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap relative ${
                    isActive 
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs font-bold' 
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={isActive ? 2 : 1.75} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" title={`${tab.badge} تنبيهات غير معالجة`}></span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Actions & Profile */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Quick Unboxed Admin Stats */}
            {userSession.role === 'admin' && (
              <div className="hidden md:flex items-center gap-3 px-3 py-1 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200/60 dark:border-slate-800/60 text-xs">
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
                className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                title="تنبيهات البريد الإلكتروني العاجلة"
                aria-label="تنبيهات البريد"
              >
                <MailCheck className="w-4 h-4" strokeWidth={1.75} />
                {vacantEmailAlertsCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full animate-ping"></span>
                )}
              </button>
            )}

            {/* Notifications Bell */}
            <button
              onClick={onOpenNotifications}
              className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
              title="مركز الإشعارات والتنبيهات المدرسية"
              aria-label="مركز الإشعارات"
            >
              <BellRing className="w-4 h-4" strokeWidth={1.75} />
              {uncoveredCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-rose-500 rounded-full"></span>
              )}
            </button>

            {/* Theme Toggle (Light / Dark) */}
            <button
              onClick={onToggleDarkMode}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
              title={isDarkMode ? 'التحويل إلى الوضع الفاتح' : 'التحويل إلى الوضع الداكن'}
              aria-label="تبديل مظهر العرض"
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
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
              title="إعدادات النظام والمنشأة"
              aria-label="الإعدادات"
            >
              <SlidersHorizontal className="w-4 h-4" strokeWidth={1.75} />
            </button>

            {/* User Profile & Sign Out */}
            <div className="flex items-center gap-2 pr-1 border-r border-slate-200 dark:border-slate-800">
              <button
                onClick={onLogout}
                className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/40 text-slate-700 hover:text-rose-700 dark:text-slate-300 dark:hover:text-rose-300 rounded-xl transition-all border border-slate-200/80 dark:border-slate-700/80 text-xs font-semibold"
                title="تسجيل الخروج من الحساب"
              >
                <div className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px] font-bold">
                  {userSession.userName.charAt(0)}
                </div>
                <span className="hidden sm:inline font-medium text-slate-900 dark:text-white max-w-[90px] truncate">
                  {userSession.userName}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-600" strokeWidth={1.75} />
              </button>
            </div>

            {/* PWA Button */}
            <PWAInstallButton variant="header-icon" />

            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="xl:hidden p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              aria-label="القائمة الجانبية"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Dropdown */}
      {isMobileMenuOpen && (
        <div className="xl:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <nav className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 p-2.5 rounded-xl font-semibold text-xs justify-center transition-all ${
                    isActive 
                      ? 'bg-slate-900 text-white dark:bg-emerald-600 dark:text-white shadow-xs font-bold' 
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.75} />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
};
