import React, { useState } from 'react';
import { 
  UsersRound, CalendarRange, ArrowLeftRight, TrendingUp, SlidersHorizontal, Eye, 
  GraduationCap, Fingerprint, ListTodo, SunMedium, MoonStar, BellRing, Menu, X, 
  CalendarDays, MailCheck, LogOut, LayoutDashboard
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
    { id: 'timetable' as TabType, label: 'الجدول', icon: CalendarRange, role: ['admin', 'staff'] },
    { id: 'substitutes' as TabType, label: 'الانتظار', icon: ArrowLeftRight, badge: uncoveredCount, role: ['admin', 'staff'] },
    { id: 'supervision' as TabType, label: 'المناوبة', icon: Eye, role: ['admin', 'receptionist', 'staff'] },
    { id: 'attendance' as TabType, label: 'الحضور', icon: Fingerprint, role: ['admin', 'receptionist', 'staff'] },
    { id: 'tasks' as TabType, label: 'مهامي', icon: ListTodo, role: ['teacher'] },
    { id: 'reports' as TabType, label: 'التقارير', icon: TrendingUp, role: ['admin', 'staff'] },
    { id: 'calendar' as TabType, label: 'التقويم', icon: CalendarDays, role: ['admin', 'staff'] },
  ];

  const allowedTabs = TABS.filter(tab => tab.role.includes(userSession.role));

  return (
    <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 print:hidden transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo & Branding */}
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-emerald-500 to-teal-600 p-2 rounded-xl shadow-lg shadow-emerald-500/20 text-white shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-black text-lg text-slate-900 dark:text-white tracking-tight leading-none">
                {settings.schoolName}
              </h1>
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1 flex items-center gap-1.5">
                <span>نظام الإدارة المدرسية الشامل</span>
                <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-700"></span>
                <span className="text-slate-500 dark:text-slate-400">{getDualDateString(new Date())}</span>
              </p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1.5 mr-8 overflow-x-auto pb-2 -mb-2 no-scrollbar">
            {allowedTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl font-bold text-[13px] transition-all whitespace-nowrap ${
                    isActive 
                      ? 'bg-slate-900 text-white dark:bg-emerald-500 dark:text-white shadow-md' 
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="bg-rose-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-black animate-pulse shadow-sm">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* User & Actions */}
          <div className="hidden lg:flex items-center gap-2.5">
            {/* Quick Stats - Only for admins */}
            {userSession.role === 'admin' && (
              <div className="flex items-center gap-3 ml-2 pl-3 border-l border-slate-200 dark:border-slate-800">
                <div className="text-center">
                  <div className="text-xs font-black text-slate-800 dark:text-slate-200">{stats.totalEmployees}</div>
                  <div className="text-[9px] text-slate-500 dark:text-slate-500 font-bold">موظف</div>
                </div>
                <div className="text-center">
                  <div className="text-xs font-black text-rose-600 dark:text-rose-400">{stats.todayLateCount}</div>
                  <div className="text-[9px] text-slate-500 dark:text-slate-500 font-bold">تأخير</div>
                </div>
              </div>
            )}

            {/* Email Alerts Modal Toggle */}
            {onOpenEmailAlertsModal && userSession.role === 'admin' && (
              <button
                onClick={onOpenEmailAlertsModal}
                className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
                title="تنبيهات البريد الإلكتروني"
              >
                <MailCheck className="w-4 h-4" />
                {vacantEmailAlertsCount > 0 && (
                  <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 border-2 border-white dark:border-slate-900 rounded-full animate-pulse"></span>
                )}
              </button>
            )}

            <button
              onClick={onOpenNotifications}
              className="relative p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors border border-transparent hover:border-slate-200 dark:hover:border-slate-700"
              title="مركز الإشعارات والتنبيهات"
            >
              <BellRing className="w-4 h-4" />
              {uncoveredCount > 0 && (
                <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-rose-500 border-2 border-white dark:border-slate-900 rounded-full animate-pulse"></span>
              )}
            </button>
            <button
              onClick={onToggleDarkMode}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
              title="تبديل المظهر"
            >
              {isDarkMode ? <SunMedium className="w-4 h-4 text-amber-400" /> : <MoonStar className="w-4 h-4 text-slate-600" />}
            </button>

            {/* Logout Button */}
            <button
              onClick={onLogout}
              className="flex items-center gap-2 px-2.5 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/60 text-red-900 dark:text-red-100 text-xs font-bold rounded-xl border border-red-200/80 dark:border-red-800/80 transition-all shadow-2xs group"
              title="تسجيل الخروج"
            >
              <div className="w-6 h-6 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-200">
                <LogOut className="w-4 h-4" />
              </div>
              <div className="text-right hidden sm:block">
                <div className="text-[11px] font-extrabold leading-none text-slate-900 dark:text-white flex items-center gap-1">
                  <span>{userSession.userName}</span>
                </div>
                <div className="text-[9px] text-red-700 dark:text-red-400 font-semibold leading-none mt-1">
                  تسجيل الخروج
                </div>
              </div>
            </button>

            <button
              onClick={onOpenSettings}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 transition-colors"
              title="إعدادات النظام"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            {/* PWA Install Button */}
            <PWAInstallButton variant="header-icon" />
          </div>

          {/* Mobile Install & Menu Toggle */}
          <div className="flex items-center gap-2 lg:hidden">
            <PWAInstallButton variant="badge" />
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 rounded-xl"
            >
              {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Navigation */}
      {isMobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-4 space-y-3 animate-fade-in">
          <nav className="grid grid-cols-2 gap-2">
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
                  className={`flex items-center gap-2 p-3 rounded-xl font-bold text-xs justify-center ${
                    isActive 
                      ? 'bg-emerald-600 text-white shadow-md' 
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="bg-rose-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-black ml-1">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            {onOpenEmailAlertsModal && userSession.role === 'admin' && (
              <button
                onClick={() => { onOpenEmailAlertsModal(); setIsMobileMenuOpen(false); }}
                className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                <div className="relative">
                  <MailCheck className="w-5 h-5" />
                  {vacantEmailAlertsCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 bg-rose-500 rounded-full"></span>
                  )}
                </div>
                <span className="text-[10px] font-bold">البريد</span>
              </button>
            )}
            <button
              onClick={() => { onOpenNotifications(); setIsMobileMenuOpen(false); }}
              className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              <div className="relative">
                <BellRing className="w-5 h-5" />
                {uncoveredCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-rose-500 rounded-full"></span>
                )}
              </div>
              <span className="text-[10px] font-bold">التنبيهات</span>
            </button>
            <button
              onClick={onToggleDarkMode}
              className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              {isDarkMode ? <SunMedium className="w-5 h-5 text-amber-500" /> : <MoonStar className="w-5 h-5" />}
              <span className="text-[10px] font-bold">{isDarkMode ? 'فاتح' : 'داكن'}</span>
            </button>
            <button
              onClick={() => { onOpenSettings(); setIsMobileMenuOpen(false); }}
              className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
            >
              <SlidersHorizontal className="w-5 h-5" />
              <span className="text-[10px] font-bold">الإعدادات</span>
            </button>
            
            <div className="col-span-3 pt-1">
              <PWAInstallButton variant="full" />
            </div>

            <button
              onClick={() => { onLogout(); setIsMobileMenuOpen(false); }}
              className="col-span-3 flex items-center justify-center gap-2 p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/80 text-red-700 dark:text-red-400 font-bold"
            >
              <LogOut className="w-5 h-5" />
              <span className="text-[11px]">تسجيل الخروج</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
