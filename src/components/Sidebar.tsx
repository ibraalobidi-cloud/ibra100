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
  pendingNoticesCount?: number;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  uiTheme?: 'male' | 'female';
  onChangeUiTheme?: (theme: 'male' | 'female') => void;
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
  pendingNoticesCount = 0,
  isDarkMode,
  onToggleDarkMode,
  uiTheme = 'male',
  onChangeUiTheme,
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
      badge: pendingNoticesCount,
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
    <div className="flex flex-col h-full bg-emerald-950 text-emerald-50 border-l border-white/5 transition-all select-none">
      {/* 1. Brand & Header */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-amber-300 ring-1 ring-white/15 shrink-0 overflow-hidden">
            {settings.appLogoUrl ? (
              <img src={settings.appLogoUrl} alt="" className="w-full h-full object-contain p-1" />
            ) : (
              <GraduationCap className="w-5 h-5" strokeWidth={1.75} />
            )}
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <h1 className="text-sm font-bold text-white truncate leading-tight">
                {settings.schoolName || 'الإدارة المدرسية'}
              </h1>
              <p className="text-[11px] text-emerald-200/75 font-medium truncate mt-0.5">
                نظام إدارة البيئة المدرسية
              </p>
            </div>
          )}
        </div>

        {/* Desktop Collapse Toggle */}
        <button
          onClick={onToggleCollapse}
          className="hidden lg:flex p-1.5 text-emerald-200/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
          title={isCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
        >
          {isCollapsed ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {/* Mobile Close Button */}
        <button
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-emerald-200/60 hover:text-white hover:bg-white/10 rounded-lg transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 2. Navigation Items (القائمة الجانبية) */}
      <div className="flex-1 py-4 px-3 overflow-y-auto space-y-1.5 no-scrollbar">
        <div className="text-[11px] font-medium text-emerald-200/50 px-3 mb-2">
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
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs transition-colors relative group ${
                isActive
                  ? 'bg-white/10 text-white font-semibold before:absolute before:right-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-full before:bg-amber-300'
                  : 'text-emerald-50/80 font-medium hover:bg-white/5 hover:text-white'
              } ${isCollapsed ? 'justify-center px-2' : ''}`}
            >
              <Icon 
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-emerald-300/70 group-hover:text-emerald-100'}`} 
                strokeWidth={isActive ? 2.2 : 1.75} 
              />
              
              {!isCollapsed && (
                <div className="flex-1 text-right flex items-center justify-between overflow-hidden">
                  <span className="truncate">{tab.label}</span>
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-2xs ${
                      isActive 
                        ? 'bg-amber-300 text-emerald-950' 
                        : 'bg-rose-500 text-white'
                    }`}>
                      {tab.badge}
                    </span>
                  )}
                </div>
              )}

              {/* Floating notification dot when collapsed */}
              {isCollapsed && tab.badge !== undefined && tab.badge > 0 && (
                <span className="absolute top-1.5 left-1.5 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-emerald-950"></span>
              )}
            </button>
          );
        })}
      </div>

      {/* 3. Footer / User & System Controls */}
      <div className="p-3 border-t border-white/10 bg-black/10 space-y-2 shrink-0">
        {/* User Session Mini Card */}
        <div className={`flex items-center gap-2.5 p-2 rounded-xl bg-white/5 border border-white/10 ${isCollapsed ? 'justify-center p-1.5' : ''}`}>
          <div className="w-8 h-8 rounded-lg bg-amber-300 text-emerald-950 font-bold flex items-center justify-center text-xs shrink-0">
            {userSession.userName.charAt(0)}
          </div>
          {!isCollapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="text-xs font-bold text-white truncate">
                {userSession.userName}
              </p>
              <p className="text-[10px] text-emerald-200/70 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-amber-300" />
                <span className="capitalize">{userSession.role === 'admin' ? 'مدير النظام' : userSession.role === 'teacher' ? 'معلم' : 'إداري'}</span>
              </p>
            </div>
          )}
        </div>

        {/* اختيار التصميم: رجالي / نسائي */}
        {onChangeUiTheme && !isCollapsed && (
          <div className="flex items-center gap-1 p-1 rounded-lg bg-white/5 border border-white/10" role="group" aria-label="تصميم الواجهة">
            <span className="text-[10px] text-emerald-200/70 px-1.5 whitespace-nowrap">التصميم</span>
            {([['male', 'رجالي'], ['female', 'نسائي']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onChangeUiTheme(value)}
                aria-pressed={uiTheme === value}
                className={`flex-1 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  uiTheme === value ? 'bg-amber-300 text-emerald-950' : 'text-emerald-100 hover:bg-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* Quick Tools Row */}
        <div className={`grid ${isCollapsed ? 'grid-cols-1' : 'grid-cols-3'} gap-1.5 pt-1`}>
          <button
            onClick={onToggleDarkMode}
            className="flex items-center justify-center p-2 rounded-lg bg-white/5 border border-white/10 text-emerald-100 hover:text-amber-300 hover:bg-white/10 transition-colors"
            title={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
          >
            {isDarkMode ? <SunMedium className="w-4 h-4 text-amber-400" /> : <MoonStar className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center p-2 rounded-lg bg-white/5 border border-white/10 text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
            title="الإعدادات"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            onClick={onLogout}
            className="flex items-center justify-center p-2 rounded-lg bg-white/5 border border-white/10 text-emerald-100 hover:bg-rose-500/20 transition-colors"
            title="تسجيل الخروج"
          >
            <LogOut className="w-4 h-4 text-rose-300" />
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
