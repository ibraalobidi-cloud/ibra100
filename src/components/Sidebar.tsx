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

  // تجميع الأقسام في مجموعات واضحة
  const GROUPS: { title: string; ids: TabType[] }[] = [
    { title: 'الرئيسية', ids: ['manager', 'tasks'] },
    { title: 'الكادر والجدولة', ids: ['employees', 'timetable', 'substitutes', 'supervision'] },
    { title: 'الانضباط والمتابعة', ids: ['attendance'] },
    { title: 'التقارير والتخطيط', ids: ['reports', 'calendar'] },
  ];
  const groupedTabs = GROUPS
    .map(g => ({ title: g.title, tabs: allowedTabs.filter(t => g.ids.includes(t.id)) }))
    .filter(g => g.tabs.length > 0);

  const roleLabel = userSession.role === 'admin' ? 'مدير النظام' : userSession.role === 'teacher' ? 'معلم' : 'إداري';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-l border-slate-200/80 dark:border-slate-800 transition-all select-none">
      {/* 1. الهوية */}
      <div className={`px-3 pt-4 pb-3 shrink-0 ${isCollapsed ? 'flex flex-col items-center gap-2' : ''}`}>
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} gap-2`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-amber-300 shadow-md ring-1 ring-emerald-900/10 shrink-0 overflow-hidden">
              {settings.appLogoUrl ? (
                <img src={settings.appLogoUrl} alt="" className="w-full h-full object-contain p-1 bg-white" />
              ) : (
                <GraduationCap className="w-6 h-6" strokeWidth={1.75} />
              )}
            </div>
            {!isCollapsed && (
              <div className="overflow-hidden">
                <h1 className="text-[13px] font-bold text-slate-900 dark:text-white truncate leading-tight">
                  {settings.schoolName || 'الإدارة المدرسية'}
                </h1>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                  نظام إدارة البيئة المدرسية
                </p>
              </div>
            )}
          </div>

          {/* زر إغلاق القائمة على الجوال */}
          <button
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
            aria-label="إغلاق القائمة"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* زر طي القائمة على الكمبيوتر */}
        <button
          onClick={onToggleCollapse}
          className={`hidden lg:flex items-center justify-center gap-1.5 mt-3 ${isCollapsed ? 'w-9 h-9' : 'w-full py-1.5'} rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-slate-400 hover:text-emerald-700 hover:border-emerald-300 hover:bg-emerald-50/60 dark:hover:bg-slate-800 text-[11px] font-semibold`}
          title={isCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
        >
          {isCollapsed ? <ChevronLeft className="w-4 h-4" /> : <><ChevronRight className="w-3.5 h-3.5" /><span>طي القائمة</span></>}
        </button>
      </div>

      {/* 2. الأقسام */}
      <nav className="flex-1 px-3 pb-3 overflow-y-auto no-scrollbar" aria-label="أقسام النظام">
        {groupedTabs.map((group, gi) => (
          <div key={group.title} className={gi > 0 ? 'mt-4' : 'mt-1'}>
            {!isCollapsed ? (
              <p className="px-3 mb-1.5 text-[10.5px] font-bold text-slate-400 dark:text-slate-500 tracking-wide">
                {group.title}
              </p>
            ) : (
              gi > 0 && <div className="mx-auto mb-2 w-6 border-t border-slate-200 dark:border-slate-800" />
            )}
            <div className="space-y-1">
              {group.tabs.map(tab => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => {
                      setActiveTab(tab.id);
                      onCloseMobile();
                    }}
                    title={isCollapsed ? tab.label : tab.description}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-3 rounded-xl text-[13px] relative group ${
                      isCollapsed ? 'justify-center p-2' : 'px-2 py-1.5'
                    } ${
                      isActive
                        ? 'bg-emerald-700 text-white font-semibold shadow-md shadow-emerald-900/15'
                        : 'text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-white/15 text-amber-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-white dark:group-hover:bg-slate-700 group-hover:text-emerald-700 dark:group-hover:text-emerald-300'
                    }`}>
                      <Icon className="w-4 h-4" strokeWidth={isActive ? 2.2 : 1.8} />
                    </span>

                    {!isCollapsed && (
                      <span className="flex-1 min-w-0 text-right flex items-center justify-between gap-2">
                        <span className="truncate">{tab.label}</span>
                        {tab.badge !== undefined && tab.badge > 0 && (
                          <span className={`min-w-[1.375rem] h-5 px-1.5 rounded-full text-[10px] font-extrabold flex items-center justify-center tabular-nums ${
                            isActive ? 'bg-amber-300 text-emerald-950' : 'bg-rose-500 text-white'
                          }`}>
                            {tab.badge}
                          </span>
                        )}
                      </span>
                    )}

                    {/* نقطة التنبيه عند طي القائمة */}
                    {isCollapsed && tab.badge !== undefined && tab.badge > 0 && (
                      <span className="absolute top-1 left-1 w-2.5 h-2.5 bg-rose-500 rounded-full ring-2 ring-white dark:ring-slate-900"></span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* 3. المستخدم وأدوات النظام */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2 shrink-0">
        <div className={`flex items-center gap-2.5 rounded-2xl bg-gradient-to-l from-emerald-50 to-slate-50 dark:from-slate-800 dark:to-slate-800/60 border border-emerald-100 dark:border-slate-700 ${isCollapsed ? 'justify-center p-1.5' : 'p-2'}`}>
          <div className="w-9 h-9 rounded-xl bg-emerald-700 text-amber-300 font-bold flex items-center justify-center text-sm shrink-0">
            {userSession.userName.charAt(0)}
          </div>
          {!isCollapsed && (
            <div className="flex-1 overflow-hidden">
              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {userSession.userName}
              </p>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>{roleLabel}</span>
              </p>
            </div>
          )}
        </div>

        {/* اختيار التصميم: تصميم 1 (حبري) / تصميم 2 (توتي) */}
        {onChangeUiTheme && !isCollapsed && (
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800" role="group" aria-label="تصميم الواجهة">
            {([['male', 'تصميم 1'], ['female', 'تصميم 2']] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => onChangeUiTheme(value)}
                aria-pressed={uiTheme === value}
                className={`flex-1 py-1 rounded-lg text-[11px] font-semibold ${
                  uiTheme === value
                    ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className={`grid ${isCollapsed ? 'grid-cols-1' : 'grid-cols-3'} gap-1.5`}>
          <button
            onClick={onToggleDarkMode}
            className="flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-emerald-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            title={isDarkMode ? 'الوضع الفاتح' : 'الوضع الداكن'}
          >
            {isDarkMode ? <SunMedium className="w-4 h-4 text-amber-400" /> : <MoonStar className="w-4 h-4" />}
          </button>

          <button
            onClick={onOpenSettings}
            className="flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:text-emerald-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            title="الإعدادات"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          <button
            onClick={onLogout}
            className="flex items-center justify-center p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
            title="تسجيل الخروج"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        {!isCollapsed && (
          <div className="pt-0.5">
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
          isCollapsed ? 'w-[5.25rem]' : 'w-[17rem]'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer (Overlay) */}
      {isMobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" dir="rtl">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm animate-in fade-in"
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
