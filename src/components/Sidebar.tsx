import React from 'react';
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
  CalendarDays, 
  LogOut, 
  LayoutDashboard,
  ChevronRight,
  ChevronLeft,
  X,
  ShieldCheck
} from 'lucide-react';
import { SchoolSettings, UserSession } from '../types';
import { TabType } from './Header';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
  settings: SchoolSettings;
  userSession: UserSession;
  uncoveredCount: number;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenSettings: () => void;
  onLogout: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  settings,
  userSession,
  uncoveredCount,
  isDarkMode,
  onToggleDarkMode,
  onOpenSettings,
  onLogout,
  isMobileOpen,
  onCloseMobile,
  isCollapsed,
  onToggleCollapse,
}) => {
  const TABS = [
    { 
      id: 'manager' as TabType, 
      label: 'لوحة المدير', 
      icon: LayoutDashboard, 
      role: ['admin', 'staff'],
      description: 'نظرة عامة ومؤشرات الانضباط'
    },
    { 
      id: 'employees' as TabType, 
      label: 'الموظفين', 
      icon: UsersRound, 
      role: ['admin', 'receptionist', 'staff'],
      description: 'إدارة المعلمين والإداريين'
    },
    { 
      id: 'timetable' as TabType, 
      label: 'الجدول الدراسي', 
      icon: CalendarRange, 
      role: ['admin', 'staff'],
      description: 'جدول الحصص الأسبوعي'
    },
    { 
      id: 'substitutes' as TabType, 
      label: 'حصص الانتظار', 
      icon: ArrowLeftRight, 
      badge: uncoveredCount, 
      role: ['admin', 'staff'],
      description: 'إسناد وتغطية البدلاء الذكية'
    },
    { 
      id: 'supervision' as TabType, 
      label: 'المناوبة والإشراف', 
      icon: Eye, 
      role: ['admin', 'receptionist', 'staff'],
      description: 'متابعة نوبات الإشراف المدرسي'
    },
    { 
      id: 'attendance' as TabType, 
      label: 'الحضور والانصراف', 
      icon: Fingerprint, 
      role: ['admin', 'receptionist', 'staff'],
      description: 'رصد البصمة والتأخير والغياب'
    },
    { 
      id: 'tasks' as TabType, 
      label: 'مهامي الشخصية', 
      icon: ListTodo, 
      role: ['teacher'],
      description: 'حصصي ومناوباتي اليومية'
    },
    { 
      id: 'reports' as TabType, 
      label: 'التقارير والإحصاء', 
      icon: TrendingUp, 
      role: ['admin', 'staff'],
      description: 'كشوف الحضور والتحليلات'
    },
    { 
      id: 'calendar' as TabType, 
      label: 'التقويم الأكاديمي', 
      icon: CalendarDays, 
      role: ['admin', 'staff'],
      description: 'الفعاليات والمناسبات المدرسية'
    },
  ];

  const allowedTabs = TABS.filter(tab => tab.role.includes(userSession.role));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-[#0f172a] border-l border-slate-200/80 dark:border-slate-800/80 transition-all select-none">
      {/* 1. Brand & Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-600 flex items-center justify-center text-white shadow-sm ring-1 ring-white/20 shrink-0">
            <GraduationCap className="w-5 h-5" strokeWidth={1.75} />
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <h1 className="text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                {settings.schoolName || 'الإدارة المدرسية'}
              </h1>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold truncate mt-0.5">
                نظام إدارة البيئة المدرسية
              </p>
            </div>
          )}
        </div>

        {/* Desktop Collapse Toggle */}
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          title={isCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
        >
          {isCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* Mobile Close Button */}
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 2. Navigation Items (القائمة الجانبية) */}
      <div className="flex-1 py-4 px-3 overflow-y-auto space-y-1.5 no-scrollbar">
        <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 px-3 mb-2">
          {!isCollapsed ? 'القوائم والأقسام' : '•••'}
        </div>

        {allowedTabs.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                onCloseMobile();
              }}
              title={isCollapsed ? tab.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all relative group ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-sm font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
              } ${isCollapsed ? 'justify-center px-2' : ''}`}
            >
              <Icon 
                className={`w-4 h-4 shrink-0 transition-transform ${isActive ? 'text-white scale-110' : 'text-slate-500 dark:text-slate-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400'}`} 
                strokeWidth={isActive ? 2.2 : 1.75} 
              />
              
              {!isCollapsed && (
                <div className="flex-1 text-right flex items-center justify-between overflow-hidden">
                  <span className="truncate">{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-2xs ${
                      isActive 
                        ? 'bg-white text-emerald-800' 
                        : 'bg-rose-500 text-white animate-pulse'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </div>
              )}

              {/* Floating notification dot when collapsed */}
              {isCollapsed && tab.badge !== undefined && tab.badge > 0 && (
                <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-white dark:border-slate-900"></span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Footer / User & System Controls */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 space-y-2 shrink-0">
        {/* User Session Mini Card */}
        <div className={`flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/60 dark:border-slate-700/60 ${isCollapsed ? 'justify-center p-1.5' : ''}`}>
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-2xs">
            {userSession.userName.charAt(0)}
          </div>
          {!isCollapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {userSession.userName}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-emerald-600" />
                <span className="capitalize">{userSession.role === 'admin' ? 'مدير النظام' : userSession.role === 'teacher' ? 'معلم' : 'إداري'}</span>
              </p>
            </div>
          )}
        </div>

        {/* Quick Tools Row */}
        <div className={`grid ${isCollapsed ? 'grid-cols-1' : 'grid-cols-3'} gap-1.5 pt-1`}>
          <button
            onClick={onToggleDarkMode}
            className="flex items-center justify-center p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            title={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
          >
            {isDarkMode ? <SunMedium className="w-4 h-4 text-amber-400" /> : <MoonStar className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            title="الإعدادات"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            onClick={onLogout}
            className="flex items-center justify-center p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
            title="تسجيل الخروج"
          >
            <LogOut className="w-4 h-4 text-rose-500" />
          </button>
        </div>

        {/* PWA Install Button */}
        {!isCollapsed && (
          <div className="pt-1">
            <PWAInstallButton variant="header-icon" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar (Fixed side) */}
      <aside 
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-all duration-300 ease-in-out z-30 ${
          isCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Overlay) */}
      {isMobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" dir="rtl">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
            onClick={onCloseMobile}
          />
          {/* Drawer content */}
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl animate-in slide-in-from-right duration-200">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
