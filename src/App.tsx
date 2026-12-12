import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { EmployeeManagement } from './components/EmployeeManagement';
import { TimetableManagement } from './components/TimetableManagement';
import { SubstituteManagement } from './components/SubstituteManagement';
import { DailySupervision } from './components/DailySupervision';
import { MorningDelayTracker } from './components/MorningDelayTracker';
import { ReportsAndStats } from './components/ReportsAndStats';
import { ManagerDashboard } from './components/ManagerDashboard';
import { EmployeeTaskSummary } from './components/EmployeeTaskSummary';
import { VacantPeriodsAlertBanner } from './components/VacantPeriodsAlertBanner';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { NotificationToast, ToastItem } from './components/NotificationToast';
import { SettingsModal } from './components/SettingsModal';
import { UserRoleModal } from './components/UserRoleModal';
import { LoginScreen } from './components/LoginScreen';
import { SchoolCalendar } from './components/SchoolCalendar';
import { VacantEmailAlertsModal } from './components/VacantEmailAlertsModal';
import { useSharedState } from './hooks/useSharedState';
import { useAttendanceStore } from './hooks/useAttendanceStore';
import { SaveErrorBanner } from './components/SaveErrorBanner';
import { mergeSameDayRecords, findSameDayRecord, isAutoDepartureRecord, AUTO_DEPARTURE_REASON } from './utils/attendanceMerge';
import { setDataOwnerId, resolveDataOwnerId, getDataOwnerId } from './lib/dataOwner';
import { compressLogo, LOGO_COMPRESS_THRESHOLD, SCHOOL_LOGO_MAX, APP_LOGO_MAX } from './utils/imageCompress';
import { UiTheme, getStoredUiTheme, applyUiTheme } from './lib/uiTheme';
import { useDateMode } from './lib/dateMode';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

import { Employee, Classroom, TimetableSlot, MorningAttendanceRecord, SchoolSettings, SubstituteAssignment, SupervisionDuty, DailySupervisionLog, UserSession, AcademicEvent, VacantEmailAlert, IssuedNotice } from './types';
import { getLateTotalsByEmployee, getPendingNotices, WARNING_THRESHOLD_MINUTES, DEDUCTION_THRESHOLD_MINUTES } from './utils/lateness';
import { 
  initialEmployees, 
  initialClassrooms, 
  initialTimetable, 
  initialAttendanceRecords, 
  initialSettings,
  initialSubstituteAssignments,
  initialSupervisionDuties,
  initialDailySupervisionLogs,
  initialAcademicEvents
} from './mockData';
import { detectUncoveredPeriods, getTodayDayName } from './utils/vacantAlerts';
import { getPeriodStartTime, getDutyStartTime, sendNotification, notifySupervisorIfAbsentTeacherHasClasses, notifySubstituteAssignmentChange, requestBrowserNotificationPermission } from './utils/notificationService';
import { SHIFT_LABELS } from './utils/helpers';

export default function App() {
  // يعيد رسم الواجهة كاملة عند تبديل عرض التاريخ (هجري/ميلادي)
  useDateMode();
  const [activeTab, setActiveTab] = useState<'employees' | 'timetable' | 'substitutes' | 'supervision' | 'attendance' | 'calendar' | 'reports' | 'tasks' | 'manager'>('employees');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [isUserRoleModalOpen, setIsUserRoleModalOpen] = useState(false);
  const [selectedTeacherForSchedule, setSelectedTeacherForSchedule] = useState<string | null>(null);

  // Sidebar State (القائمة الجانبية)
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    return localStorage.getItem('school_sidebar_collapsed') === 'true';
  });

  // User Role Session State
  const [userSession, setUserSessionState] = useState<UserSession | null>(null);
  // تحديد صاحب البيانات قبل عرض الجلسة، حتى تُقرأ بيانات المدرسة الصحيحة من البداية
  const setUserSession = (session: UserSession | null) => {
    if (!session) {
      setDataOwnerId(null);
    } else if (session.dataOwnerId) {
      setDataOwnerId(session.dataOwnerId);
    } else if (session.userId) {
      setDataOwnerId(session.userId);
    }
    setUserSessionState(session);
  };
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  // يظهر عند تعذّر التحقق من صلاحيات المستخدم (انقطاع أو بطء الاتصال) بدلاً من منحه صلاحية المدير
  const [sessionError, setSessionError] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const userDocRef = doc(db, 'users', user.uid);
          const fetchPromise = getDoc(userDocRef);
          const timeoutPromise = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3500));
          const userDoc = await Promise.race([fetchPromise, timeoutPromise]);

          const sessionCacheKey = `school_session_${user.uid}`;
          const applySessionFromDoc = (data: any) => {
            const isPrimary = (user.email?.toLowerCase() === 'ibra.alobidi@gmail.com') || data.isPrimaryAdmin === true;
            const session: UserSession = {
              role: data.role as any,
              employeeId: data.employeeId,
              userName: data.name,
              userId: user.uid,
              email: user.email || '',
              isIndependentAdmin: isPrimary ? false : (data.isIndependentAdmin ?? true),
              isPrimaryAdmin: isPrimary,
              dataOwnerId: resolveDataOwnerId(user.uid, data, user.email),
            };
            setUserSession(session);
            setSessionError(false);
            try {
              localStorage.setItem(sessionCacheKey, JSON.stringify(session));
            } catch {
              // ignore
            }
          };
          // عند بطء أو انقطاع الاتصال: نستخدم آخر صلاحيات محفوظة لهذا المستخدم فقط، ولا نمنح صلاحية المدير افتراضياً
          const fallbackToCachedSession = () => {
            try {
              const cached = localStorage.getItem(sessionCacheKey);
              if (cached) {
                const parsed = JSON.parse(cached) as UserSession;
                if (parsed && parsed.userId === user.uid && parsed.role) {
                  setUserSession(parsed);
                  setSessionError(false);
                  return;
                }
              }
            } catch {
              // ignore
            }
            setUserSession(null);
            setSessionError(true);
          };

          if (userDoc && userDoc.exists()) {
            applySessionFromDoc(userDoc.data());
          } else if (userDoc && !userDoc.exists()) {
            // Create user document if it does not exist
            const isPrimary = (user.email?.toLowerCase() === 'ibra.alobidi@gmail.com');
            const newUserData = {
              email: user.email || '',
              name: user.displayName || (isPrimary ? 'مدير النظام الرئيسي' : 'مدير النظام'),
              role: 'admin',
              isIndependentAdmin: !isPrimary,
              isPrimaryAdmin: isPrimary,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            try {
              await setDoc(userDocRef, newUserData);
            } catch (err) {
              console.warn("Could not save new user document:", err);
            }
            setUserSession({
              role: 'admin',
              userName: newUserData.name,
              userId: user.uid,
              email: user.email || '',
              isIndependentAdmin: !isPrimary,
              isPrimaryAdmin: isPrimary,
            });
          } else {
            // انتهت مهلة الانتظار: نستخدم الصلاحيات المحفوظة إن وجدت، ونكمل انتظار الرد في الخلفية
            fallbackToCachedSession();
            fetchPromise
              .then((lateDoc) => {
                if (auth.currentUser?.uid === user.uid && lateDoc.exists()) {
                  applySessionFromDoc(lateDoc.data());
                }
              })
              .catch(() => {
                // ignore
              });
          }
        } catch (error) {
          if (import.meta.env.DEV) console.warn("Could not verify user session:", error);
          try {
            const cached = localStorage.getItem(`school_session_${user.uid}`);
            const parsed = cached ? (JSON.parse(cached) as UserSession) : null;
            if (parsed && parsed.userId === user.uid && parsed.role) {
              setUserSession(parsed);
              setSessionError(false);
            } else {
              setUserSession(null);
              setSessionError(true);
            }
          } catch {
            setUserSession(null);
            setSessionError(true);
          }
        }
      } else {
        setUserSession(null);
        setSessionError(false);
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);
  const handleLogout = async () => {
    try {
      const uid = auth.currentUser?.uid;
      if (uid) localStorage.removeItem(`school_session_${uid}`);
    } catch {
      // ignore
    }
    try {
      await auth.signOut();
    } catch (error) {
      console.error("Error signing out", error);
    }
    setUserSession(null);
  };

  



  // Notification states
  const [selectedNotificationEmployeeId, setSelectedNotificationEmployeeId] = useState<string>(() => {
    return localStorage.getItem('school_notify_employee_id') || 'all';
  });

  const [notificationLeadTimeMinutes, setNotificationLeadTimeMinutes] = useState<number>(() => {
    const saved = localStorage.getItem('school_notify_lead_time');
    return saved ? Number(saved) : 5;
  });

  // المفتاح الرئيسي لكل التنبيهات: مطفأ افتراضياً، ولا يعمل شيء إلا إذا فُعّل على هذا الجهاز
  const [notificationsMasterEnabled, setNotificationsMasterEnabled] = useState<boolean>(() => {
    return localStorage.getItem('school_notifications_master') === 'true';
  });
  useEffect(() => {
    localStorage.setItem('school_notifications_master', String(notificationsMasterEnabled));
  }, [notificationsMasterEnabled]);

  // تنبيهات أحداث التقويم المدرسي: مطفأة افتراضياً
  const [enableCalendarEventAlerts, setEnableCalendarEventAlerts] = useState<boolean>(() => {
    return localStorage.getItem('school_notify_calendar_events') === 'true';
  });
  useEffect(() => {
    localStorage.setItem('school_notify_calendar_events', String(enableCalendarEventAlerts));
  }, [enableCalendarEventAlerts]);

  const [enable15MinAdvanceAlert, setEnable15MinAdvanceAlert] = useState<boolean>(() => {
    return localStorage.getItem('school_notify_15min_advance') !== 'false';
  });

  const [enable30MinDutyAlert, setEnable30MinDutyAlert] = useState<boolean>(() => {
    return localStorage.getItem('school_notify_30min_duty_advance') !== 'false';
  });

  const [enableVacant10MinEmailAlert, setEnableVacant10MinEmailAlert] = useState<boolean>(() => {
    return localStorage.getItem('school_enable_vacant_10m_email_alert') !== 'false';
  });

  const [enableSubstituteBrowserNotifications, setEnableSubstituteBrowserNotifications] = useState<boolean>(() => {
    return localStorage.getItem('school_enable_substitute_browser_notify') !== 'false';
  });

  const [vacantEmailAlerts, setVacantEmailAlerts] = useSharedState<VacantEmailAlert[]>('vacantEmailAlerts', () => [], 'user');

  const [isVacantEmailAlertsModalOpen, setIsVacantEmailAlertsModalOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('school_enable_vacant_10m_email_alert', String(enableVacant10MinEmailAlert));
  }, [enableVacant10MinEmailAlert]);

  useEffect(() => {
    localStorage.setItem('school_enable_substitute_browser_notify', String(enableSubstituteBrowserNotifications));
  }, [enableSubstituteBrowserNotifications]);

  useEffect(() => {
    localStorage.setItem('school_notify_30min_duty_advance', String(enable30MinDutyAlert));
  }, [enable30MinDutyAlert]);

  const [notificationHistory, setNotificationHistory] = useSharedState<{ id: string; title: string; body: string; time: string; type: 'period' | 'duty' | 'system' }[]>('notificationHistory', () => [], 'user');

  const [activeToasts, setActiveToasts] = useState<ToastItem[]>([]);
  const notifiedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    localStorage.setItem('school_notify_employee_id', selectedNotificationEmployeeId);
  }, [selectedNotificationEmployeeId]);

  useEffect(() => {
    localStorage.setItem('school_notify_lead_time', String(notificationLeadTimeMinutes));
  }, [notificationLeadTimeMinutes]);

  useEffect(() => {
    localStorage.setItem('school_notify_15min_advance', String(enable15MinAdvanceAlert));
  }, [enable15MinAdvanceAlert]);

  // Dark Mode State
  // تصميم الواجهة (رجالي / نسائي): اختيار شخصي لكل مستخدم يُحفظ مع حسابه
  const [uiTheme, setUiTheme] = useSharedState<UiTheme>('uiTheme', () => getStoredUiTheme(), 'user');
  useEffect(() => {
    applyUiTheme(uiTheme === 'female' ? 'female' : 'male');
  }, [uiTheme]);

  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    const saved = localStorage.getItem('school_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    localStorage.setItem('school_theme', isDarkMode ? 'dark' : 'light');
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  // Persistent States - strictly isolated per user account via useSharedState
  const [settings, setSettings, settingsLoaded] = useSharedState<SchoolSettings>('settings', () => initialSettings);
  const [employees, setEmployees, employeesLoaded] = useSharedState<Employee[]>('employees', () => initialEmployees);
  const [classrooms, setClassrooms] = useSharedState<Classroom[]>('classrooms', () => initialClassrooms);
  const [timetableSlots, setTimetableSlots] = useSharedState<TimetableSlot[]>('timetableSlots', () => initialTimetable);
  const [attendanceRecords, setAttendanceRecords, attendanceLoaded, attendanceTrash] = useAttendanceStore(() => initialAttendanceRecords);
  const [substituteAssignments, setSubstituteAssignments] = useSharedState<SubstituteAssignment[]>('substituteAssignments', () => initialSubstituteAssignments);
  const [supervisionDuties, setSupervisionDuties] = useSharedState<SupervisionDuty[]>('supervisionDuties', () => initialSupervisionDuties);
  const [supervisionLogs, setSupervisionLogs] = useSharedState<DailySupervisionLog[]>('supervisionLogs', () => initialDailySupervisionLogs);
  const [academicEvents, setAcademicEvents, academicEventsLoaded] = useSharedState<AcademicEvent[]>('academicEvents', () => initialAcademicEvents);
  const [issuedNotices] = useSharedState<IssuedNotice[]>('issuedNotices', () => []);

  // ===== تنبيه تجاوز حدود التأخير (3 ساعات لفت نظر / 7 ساعات حسم) =====
  const canManageAttendance = !!userSession && userSession.role !== 'teacher';

  // ===== الانصراف التلقائي اليومي =====
  // بعد وقت الانصراف المعتمد في أيام الدوام (الأحد - الخميس) يُسجَّل الانصراف تلقائياً، بدون مخالفة،
  // لجميع الموظفين النشطين، ما عدا من سُجِّل عليه "عدم انصراف" يدوياً.
  // من لم يُسجَّل له شيء اليوم: يُنشأ له سجل انصراف تلقائي. ومن له سجل (تأخير مثلاً) يُكمَل وقت انصرافه.
  // لا يعمل في الإجازات المسجلة في التقويم.
  // إن سُجِّل "عدم انصراف" بعد ذلك على موظف، يُزال سجل الانصراف التلقائي الخاص به (انظر handleAddAttendanceRecord).
  const autoDepartureDeps = useRef({ settings, employees, academicEvents, userSession });
  autoDepartureDeps.current = { settings, employees, academicEvents, userSession };
  const dataReady = attendanceLoaded && employeesLoaded && settingsLoaded && academicEventsLoaded;

  // ===== ضغط الشعارين المحفوظين (مرة واحدة) =====
  // الشعاران محفوظان كصور كبيرة داخل الإعدادات ويُحمَّلان مع كل فتح للتطبيق.
  // تُحفظ نسخة من الأصل أولاً في وثيقة منفصلة (logoOriginals) لا تُحمَّل مع التطبيق، ثم يُستبدل الشعار بنسخة مضغوطة.
  const logoCompressionStarted = useRef(false);
  useEffect(() => {
    if (!canManageAttendance || !settingsLoaded || logoCompressionStarted.current) return;
    const logo = settings.logoUrl || '';
    const appLogo = settings.appLogoUrl || '';
    const needsLogo = logo.startsWith('data:image/') && logo.length > LOGO_COMPRESS_THRESHOLD;
    const needsApp = appLogo.startsWith('data:image/') && appLogo.length > LOGO_COMPRESS_THRESHOLD;
    if (!needsLogo && !needsApp) return;
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    logoCompressionStarted.current = true;
    const owner = getDataOwnerId() || uid;

    (async () => {
      try {
        const originalsRef = doc(db, 'users', owner, 'school_data', 'logoOriginals');
        const existing = await getDoc(originalsRef);
        if (!existing.exists()) {
          await setDoc(originalsRef, {
            logoUrl: logo,
            appLogoUrl: appLogo,
            savedAt: new Date().toISOString(),
          });
        }
        const [newLogo, newApp] = await Promise.all([
          needsLogo ? compressLogo(logo, SCHOOL_LOGO_MAX) : Promise.resolve(logo),
          needsApp ? compressLogo(appLogo, APP_LOGO_MAX) : Promise.resolve(appLogo),
        ]);
        if (newLogo === logo && newApp === appLogo) return;
        setSettings(prev => ({
          ...prev,
          ...(prev.logoUrl === logo && newLogo !== logo ? { logoUrl: newLogo } : {}),
          ...(prev.appLogoUrl === appLogo && newApp !== appLogo ? { appLogoUrl: newApp } : {}),
        }));
      } catch (err) {
        // إن تعذّر حفظ النسخة الأصلية لا يُغيَّر الشعار
        console.warn('Logo compression skipped:', err);
      }
    })();
  }, [canManageAttendance, settingsLoaded, settings.logoUrl, settings.appLogoUrl]);

  useEffect(() => {
    if (!canManageAttendance || !dataReady) return;

    const run = () => {
      const { settings: st, employees: emps, academicEvents: events, userSession: session } = autoDepartureDeps.current;
      if (st.autoApplyDefaultDeparture === false) return;

      const now = new Date();
      if (now.getDay() > 4) return; // الجمعة والسبت
      const pad = (n: number) => String(n).padStart(2, '0');
      const departure = st.defaultDepartureTime || '13:00';
      if (`${pad(now.getHours())}:${pad(now.getMinutes())}` < departure) return;

      const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const isHoliday = (events || []).some(
        e => e && e.type === 'holiday' && e.startDate <= today && (e.endDate || e.startDate) >= today
      );
      if (isHoliday) return;

      const owner = session?.dataOwnerId || session?.userId || 'me';
      const doneKey = `school_auto_departure_done_${owner}`;
      try {
        if (localStorage.getItem(doneKey) === today) return;
      } catch {
        // ignore
      }

      setAttendanceRecords(prev => {
        const todays = prev.filter(r => r && r.date === today);

        const scheduled = st.morningStartTime || '07:00';
        const additions: MorningAttendanceRecord[] = [];
        const fills = new Map<string, MorningAttendanceRecord>();

        emps.filter(e => e && e.status !== 'inactive').forEach((emp, idx) => {
          const mine = todays.filter(r => r.employeeId === emp.id);
          if (mine.length === 0) {
            additions.push({
              id: `att-${Date.now()}-auto${idx}-${Math.random().toString(36).substring(2, 6)}`,
              date: today,
              employeeId: emp.id,
              employeeName: emp.name,
              arrivalTime: scheduled,
              departureTime: departure,
              scheduledTime: scheduled,
              status: 'on_time',
              delayMinutes: 0,
              reasonCategory: 'other',
              reasonDetails: AUTO_DEPARTURE_REASON,
              isApproved: true,
              hasNoCheckout: false,
            });
            return;
          }
          // من سُجِّل عليه "عدم انصراف" لا يُسجَّل له انصراف
          if (mine.some(r => r.status === 'no_checkout')) return;
          mine.forEach(r => {
            if (r.status !== 'absent' && !r.departureTime) {
              fills.set(r.id, { ...r, departureTime: departure });
            }
          });
        });

        if (additions.length === 0 && fills.size === 0) return prev;
        return [...additions, ...prev.map(r => fills.get(r.id) || r)];
      });

      try {
        localStorage.setItem(doneKey, today);
      } catch {
        // ignore
      }
    };

    run();
    const timer = setInterval(run, 60 * 1000);
    return () => clearInterval(timer);
  }, [canManageAttendance, dataReady]);
  const pendingNoticesCount = useMemo(
    () => (canManageAttendance ? getPendingNotices(employees, attendanceRecords, issuedNotices).length : 0),
    [canManageAttendance, employees, attendanceRecords, issuedNotices]
  );

  const lateTotalsRef = useRef<{ owner: string | null; count: number; totals: Record<string, number> } | null>(null);
  useEffect(() => {
    const owner = userSession ? (userSession.dataOwnerId || userSession.userId || null) : null;
    const totals = getLateTotalsByEmployee(attendanceRecords);
    const prev = lateTotalsRef.current;
    lateTotalsRef.current = { owner, count: attendanceRecords.length, totals };

    // لا تنبيه عند أول تحميل للبيانات أو تبديل الحساب، ولا للمعلمين
    if (!prev || prev.owner !== owner || !canManageAttendance) return;
    if (Math.abs(attendanceRecords.length - prev.count) > 3) return;

    const crossed: { name: string; total: number; type: 'warning' | 'deduction' }[] = [];
    for (const emp of employees) {
      const before = prev.totals[emp.id] || 0;
      const after = totals[emp.id] || 0;
      if (before < DEDUCTION_THRESHOLD_MINUTES && after >= DEDUCTION_THRESHOLD_MINUTES) {
        crossed.push({ name: emp.name, total: after, type: 'deduction' });
      } else if (before < WARNING_THRESHOLD_MINUTES && after >= WARNING_THRESHOLD_MINUTES) {
        crossed.push({ name: emp.name, total: after, type: 'warning' });
      }
    }
    if (crossed.length === 0) return;

    const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    crossed.forEach((c, i) => {
      const hours = Math.floor(c.total / 60);
      const mins = c.total % 60;
      const title = c.type === 'deduction' ? 'تجاوز حد الحسم (7 ساعات)' : 'تجاوز حد لفت النظر (3 ساعات)';
      const body = `${c.name}: مجموع التأخير ${hours} ساعة و ${mins} دقيقة. ${c.type === 'deduction' ? 'يستحق خطاب حسم' : 'يستحق خطاب لفت نظر'} من صفحة الحضور والانصراف.`;
      const id = `late-threshold-${Date.now()}-${i}`;
      setActiveToasts(prevToasts => [{ id, title, body, type: 'system' as const, time: timeStr }, ...prevToasts].slice(0, 3));
      setNotificationHistory(prevHist => [{ id: `hist-${id}`, title, body, time: timeStr, type: 'system' as const }, ...prevHist]);
      sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);
    });
  }, [attendanceRecords]);

  // Handlers for Academic Calendar Events
  const handleAddAcademicEvent = (newEventData: Omit<AcademicEvent, 'id'>) => {
    const newEv: AcademicEvent = {
      ...newEventData,
      id: `evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    setAcademicEvents(prev => [newEv, ...prev]);
  };

  const handleUpdateAcademicEvent = (updatedEv: AcademicEvent) => {
    setAcademicEvents(prev => prev.map(e => e.id === updatedEv.id ? updatedEv : e));
  };

  const handleDeleteAcademicEvent = (eventId: string) => {
    setAcademicEvents(prev => prev.filter(e => e.id !== eventId));
  };

  // Handlers for Vacant Email Alerts (Email-like alerts for admin)
  const handleMarkVacantEmailAlertAsRead = (alertId: string) => {
    setVacantEmailAlerts(prev => prev.map(a => a.id === alertId ? { ...a, status: 'read' } : a));
  };

  const handleClearVacantEmailAlerts = () => {
    setVacantEmailAlerts([]);
  };

  const handleSimulate10MinVacantEmailAlert = () => {
    const now = new Date();
    const currentTimeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toISOString().split('T')[0];
    
    // Pick an uncovered slot or standard period sample
    const uncovered = detectUncoveredPeriods(timetableSlots, substituteAssignments, attendanceRecords, employees, dateStr);
    const targetAlert = uncovered[0] || {
      periodNumber: 1,
      className: '1/1',
      subject: 'اللغة العربية',
      absentTeacherName: 'محمد العتيبي (معلم غائب)',
    };

    const newEmailAlert: VacantEmailAlert = {
      id: `email-sim-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      sender: 'نظام الانضباط والبدائل المدرسي <alerts@school-system.internal>',
      recipient: `${settings.principalName || 'مدير المدرسة'} / لجنة الإشراف والانتظار`,
      subject: `⚠️ تنبيه مرور 10 دقائق: حصة شاغرة (${targetAlert.periodNumber}) للفصل (${targetAlert.className}) دون معلم بديل`,
      date: dateStr,
      time: currentTimeStr,
      periodNumber: targetAlert.periodNumber,
      className: targetAlert.className,
      subjectName: targetAlert.subject,
      absentTeacherName: targetAlert.absentTeacherName || 'شاغر / بدون معلم',
      startTime: settings.morningStartTime || '07:00',
      body: `السعادة المدير المحترم / لجنة الإشراف والانتظار،\n\nنود إحاطتكم بظهور تنبيه آلي عاجل: لقد مضى 10 دقائق كاملة على بداية الحصة (${targetAlert.periodNumber}) للفصل (${targetAlert.className}) في مادة (${targetAlert.subject}) [المعلم الأصلي: ${targetAlert.absentTeacherName || 'شاغر'}] دون أن يتم تكليف معلم بديل لحصة الانتظار حتى الآن.\n\nيرجى الدخول فوراً لقسم (حصص الانتظار) وإسناد معلم متاح لتغطية الفصل وضمان ضبط البيئة التعليمية.`,
      status: 'unread',
    };

    setVacantEmailAlerts(prev => [newEmailAlert, ...prev]);

    // Send browser alert & play chime
    sendNotification(newEmailAlert.subject, `مرور 10 دقائق على الحصة ${targetAlert.periodNumber} (${targetAlert.className}) دون تكليف بديل!`, undefined, settings.enableSoundNotifications !== false);

    const newToast: ToastItem = {
      id: `toast-email-${Date.now()}`,
      title: newEmailAlert.subject,
      body: `إشعار إيميل داخلي عاجل للمدير: الحصة ${targetAlert.periodNumber} (${targetAlert.className}) شاغرة بعد 10 دقائق!`,
      type: 'system',
      time: currentTimeStr,
    };

    setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
    setNotificationHistory(prev => [
      { id: `hist-email-${Date.now()}`, title: newEmailAlert.subject, body: newToast.body, time: currentTimeStr, type: 'system' },
      ...prev,
    ]);

    setIsVacantEmailAlertsModalOpen(true);
  };

  const handleSimulate30MinDutyAlert = () => {
    const now = new Date();
    const currentTimeStr = now.toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    const dateStr = now.toISOString().split('T')[0];
    const currentDayName = getTodayDayName();

    const todayDuties = supervisionDuties.filter(d => d.day === currentDayName);
    const targetDuty = todayDuties[0] || supervisionDuties[0] || {
      shiftType: 'morning_assembly',
      zone: 'الساحة الداخلية والممر الرئيسي',
      assignedEmployees: [{ employeeName: 'أستاذ أحمد المنصور', employeeId: 'emp-1' }],
    };

    const shiftName = SHIFT_LABELS[targetDuty.shiftType] || targetDuty.shiftType;
    const teacherNames = targetDuty.assignedEmployees?.map(e => e.employeeName).join(' و ') || 'المعلم المناوب';
    const title = `🛡️ تذكير مخصص للمناوبة الإشرافية (قبل 30 دقيقة)`;
    const body = `تذكير للمعلم المناوب (${teacherNames}): تفصلك 30 دقيقة عن بدء مناوبتك (${shiftName}) في الموقع المخصص: (${targetDuty.zone}). يرجى الاستعداد والتواجد الانضباطي المبكر في موقع المناوبة.`;

    sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

    const newToast: ToastItem = {
      id: `toast-duty-30m-${Date.now()}`,
      title,
      body,
      type: 'duty',
      time: currentTimeStr,
    };

    setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
    setNotificationHistory(prev => [
      { id: `hist-duty-30m-${Date.now()}`, title, body, time: currentTimeStr, type: 'duty' },
      ...prev,
    ]);

    setIsNotificationModalOpen(true);
  };

  // Handlers for Employees
  const handleAddEmployee = (newEmpData: Omit<Employee, 'id' | 'joinedDate'>) => {
    if (employees.some(emp => emp.nationalId === newEmpData.nationalId)) {
      alert('يوجد موظف مسجل بنفس الرقم الوظيفي/السجل المدني مسبقاً.');
      return;
    }

    let newId = '';
    let isCollision = true;
    while (isCollision) {
      const uniqueSuffix = Math.random().toString(36).substring(2, 9);
      newId = `emp-${Date.now()}-${uniqueSuffix}`;
      isCollision = employees.some(emp => emp.id === newId);
    }

    const newEmp: Employee = {
      ...newEmpData,
      id: newId,
      joinedDate: new Date().toISOString().split('T')[0],
      avatarColor: ['bg-emerald-600', 'bg-blue-600', 'bg-indigo-600', 'bg-purple-600', 'bg-teal-600', 'bg-rose-600'][Math.floor(Math.random() * 6)],
    };
    setEmployees(prev => [newEmp, ...prev]);
  };

  const handleUpdateEmployee = (updatedEmp: Employee) => {
    setEmployees(prev => prev.map(e => e.id === updatedEmp.id ? updatedEmp : e));
    // Also update name in timetable slots & attendance if changed
    setTimetableSlots(prev => prev.map(s => s.employeeId === updatedEmp.id ? { ...s, employeeName: updatedEmp.name } : s));
    setAttendanceRecords(prev => prev.map(r => r.employeeId === updatedEmp.id ? { ...r, employeeName: updatedEmp.name } : r));
  };

  // 'archive': نقل الموظف إلى "غير نشط" مع بقاء كل بياناته (الافتراضي)
  // 'delete': حذف بطاقة الموظف وحصصه من الجدول فقط، ويبقى سجل حضوره وتأخيره محفوظاً
  const handleDeleteEmployee = (empId: string, mode: 'archive' | 'delete' = 'archive') => {
    if (mode === 'archive') {
      setEmployees(prev => prev.map(e => e.id === empId ? { ...e, status: 'inactive' as const } : e));
      return;
    }
    setEmployees(prev => prev.filter(e => e.id !== empId));
    setTimetableSlots(prev => prev.filter(s => s.employeeId !== empId));
  };

  // Handlers for Timetable
  const handleAddSlot = (newSlotData: Omit<TimetableSlot, 'id'>) => {
    const newSlot: TimetableSlot = {
      ...newSlotData,
      id: `tt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    setTimetableSlots(prev => [...prev, newSlot]);
  };

  const handleDeleteSlot = (slotId: string) => {
    setTimetableSlots(prev => prev.filter(s => s.id !== slotId));
  };

  const handleBulkSetSlots = (newSlots: TimetableSlot[]) => {
    setTimetableSlots(newSlots);
  };

  // Handlers for Morning Attendance Delays
  const triggerAbsentTeacherAlertIfNeeded = (record: MorningAttendanceRecord) => {
    notifySupervisorIfAbsentTeacherHasClasses(
      record,
      timetableSlots,
      settings.enableSoundNotifications !== false,
      (title, body) => {
        const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
        const newToast: ToastItem = {
          id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          title,
          body,
          type: 'period',
          time: timeStr,
        };
        setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
        setNotificationHistory(prev => [
          {
            id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title,
            body,
            time: timeStr,
            type: 'period',
          },
          ...prev,
        ]);
      }
    );
  };

  const triggerLateAttendanceAlertIfNeeded = (record: MorningAttendanceRecord) => {
    if (settings.notifyAdminOnLateAttendance === false) return;
    if (record.status !== 'late' && record.delayMinutes <= 0) return;

    const delayText = record.delayMinutes > 0 ? `${record.delayMinutes} دقيقة` : 'متأخر';
    const title = `⏰ تنبيه تأخير صباحي للمدير`;
    const body = `تم تسجيل الموظف (${record.employeeName}) كـ "متأخر" اليوم (${record.date}) - وقت الحضور: ${record.arrivalTime} (مقدار التأخير: ${delayText}).`;

    sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

    const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    const newToast: ToastItem = {
      id: `toast-late-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title,
      body,
      type: 'duty',
      time: timeStr,
    };
    setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
    setNotificationHistory(prev => [
      {
        id: `hist-late-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        title,
        body,
        time: timeStr,
        type: 'duty',
      },
      ...prev,
    ]);
  };

  const autoGeneratePendingSubstitutes = (record: MorningAttendanceRecord) => {
    if (record.status !== 'absent') return;
    
    const dayName = getTodayDayName(record.date);
    const teacherSlots = timetableSlots.filter(
      s => s.employeeId === record.employeeId && s.day === dayName
    );

    if (teacherSlots.length === 0) return;

    setSubstituteAssignments(prev => {
      const newAssignments: SubstituteAssignment[] = [];
      teacherSlots.forEach(slot => {
        const exists = prev.some(
          a => a.date === record.date && a.periodNumber === slot.periodNumber && a.absentTeacherId === record.employeeId
        );
        if (!exists) {
          newAssignments.push({
            id: `sub-auto-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            date: record.date,
            day: slot.day,
            periodNumber: slot.periodNumber,
            classId: slot.classId,
            className: slot.className,
            subject: slot.subject,
            absentTeacherId: slot.employeeId,
            absentTeacherName: slot.employeeName,
            substituteTeacherId: 'pending',
            substituteTeacherName: '⚠️ تنبيه تلقائي: بانتظار الإسناد',
            absenceReason: 'مسجل كغائب في الحضور الصباحي',
            createdAt: new Date().toISOString(),
            isPending: true,
          });
        }
      });
      return [...newAssignments, ...prev];
    });
  };

  const handleAddAttendanceRecord = (newRecordData: Omit<MorningAttendanceRecord, 'id'>) => {
    const candidate: MorningAttendanceRecord = {
      ...newRecordData,
      id: `att-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    // سجل واحد من كل نوع (حضور / عدم انصراف) لكل موظف في اليوم:
    // إن وُجد سجل من نفس النوع لنفس اليوم يُدمج معه بدلاً من إنشاء سجل مكرر
    let newRecord = candidate;
    let previous: MorningAttendanceRecord | undefined;
    setAttendanceRecords(prev => {
      // تسجيل "عدم انصراف" يلغي سجل الانصراف التلقائي لنفس الموظف في نفس اليوم
      if (candidate.status === 'no_checkout') {
        prev = prev.filter(r => !(r.date === candidate.date && r.employeeId === candidate.employeeId && isAutoDepartureRecord(r)));
      }
      const existing = findSameDayRecord(prev, candidate.date, candidate.employeeId, candidate.status);
      if (!existing) return [candidate, ...prev];
      previous = existing;
      newRecord = mergeSameDayRecords(existing, candidate);
      return prev.map(r => (r.id === existing.id ? newRecord : r));
    });
    triggerAttendanceAlertsIfChanged(previous, newRecord);
  };

  // التنبيهات تُرسل فقط عند تغيّر الحالة أو زيادة التأخير،
  // فلا يتكرر تنبيه التأخير عند تعديل وقت الانصراف أو تطبيق الانصراف التلقائي
  const triggerAttendanceAlertsIfChanged = (previous: MorningAttendanceRecord | undefined, record: MorningAttendanceRecord) => {
    const statusChanged = !previous || previous.status !== record.status;
    const delayIncreased = !previous || (record.delayMinutes || 0) > (previous.delayMinutes || 0);
    if (statusChanged) triggerAbsentTeacherAlertIfNeeded(record);
    if (statusChanged || delayIncreased) triggerLateAttendanceAlertIfNeeded(record);
    autoGeneratePendingSubstitutes(record);
  };

  const handleUpdateAttendanceRecord = (updatedRecord: MorningAttendanceRecord) => {
    let previous: MorningAttendanceRecord | undefined;
    setAttendanceRecords(prev => {
      previous = prev.find(r => r.id === updatedRecord.id);
      return prev.map(r => r.id === updatedRecord.id ? updatedRecord : r);
    });
    triggerAttendanceAlertsIfChanged(previous, updatedRecord);
  };

  // معالجة السجلات المكررة (يختارها المستخدم من نافذة المراجعة)
  const handleResolveDuplicateRecords = (resolutions: { kept: MorningAttendanceRecord; removeIds: string[] }[]) => {
    const keptById = new Map(resolutions.map(r => [r.kept.id, r.kept]));
    const removeIds = new Set(resolutions.flatMap(r => r.removeIds));
    setAttendanceRecords(prev =>
      prev.filter(r => !removeIds.has(r.id)).map(r => keptById.get(r.id) || r)
    );
  };

  const handleDeleteAttendanceRecord = (recordId: string) => {
    setAttendanceRecords(prev => prev.filter(r => r.id !== recordId));
  };

  // Notify teacher of their substitute assignments on login/load
  useEffect(() => {
    if (userSession?.role === 'teacher' && userSession.employeeId) {
      const today = new Date().toISOString().split('T')[0];
      const newSubs = substituteAssignments.filter(
        (a) => a.date === today && a.substituteTeacherId === userSession.employeeId && !a.isPending
      );

      if (newSubs.length > 0) {
        const notifiedSubsStr = localStorage.getItem('school_notified_subs_teacher') || '[]';
        let notifiedSubs: string[] = [];
        try { notifiedSubs = JSON.parse(notifiedSubsStr); } catch (e) {}

        const unnotifiedSubs = newSubs.filter(a => !notifiedSubs.includes(a.id));

        if (unnotifiedSubs.length > 0) {
          unnotifiedSubs.forEach(sub => {
            const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
            const newToast: ToastItem = {
              id: `toast-teacher-sub-${sub.id}-${Date.now()}`,
              title: `🔔 إشعار تكليف حصة انتظار`,
              body: `مرحباً بك، تم تكليفك بتغطية الحصة (${sub.periodNumber}) للفصل (${sub.className}) بدلاً من المعلم (${sub.absentTeacherName}). الرجاء التوجه للفصل.`,
              type: 'system',
              time: timeStr,
            };
            setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
            notifiedSubs.push(sub.id);
          });
          
          localStorage.setItem('school_notified_subs_teacher', JSON.stringify(notifiedSubs));
          
          if (settings.enableSoundNotifications !== false) {
             const audio = new Audio('/notification.mp3');
             audio.play().catch(e => console.error("Could not play sound:", e));
          }
        }
      }
    }
  }, [userSession, substituteAssignments, settings.enableSoundNotifications]);

  const [substituteSelectedTeacherId, setSubstituteSelectedTeacherId] = useState<string>('');

  // Handlers for Substitute Assignments
  const handleAddSubstituteAssignment = (newSubData: Omit<SubstituteAssignment, 'id' | 'createdAt'>) => {
    const newSub: SubstituteAssignment = {
      ...newSubData,
      id: `sub-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    };
    setSubstituteAssignments(prev => [newSub, ...prev]);

    if (notificationsMasterEnabled && enableSubstituteBrowserNotifications) {
      notifySubstituteAssignmentChange(
        'assign',
        newSub.substituteTeacherName,
        newSub.periodNumber,
        newSub.className,
        newSub.absentTeacherName,
        settings.enableSoundNotifications !== false,
        (title, body) => {
          const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
          const newToast: ToastItem = {
            id: `toast-sub-assign-${Date.now()}`,
            title,
            body,
            type: 'system',
            time: timeStr,
          };
          setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
          setNotificationHistory(prev => [
            { id: `hist-sub-assign-${Date.now()}`, title, body, time: timeStr, type: 'system' },
            ...prev,
          ]);
        }
      );
    }
  };

  const handleAddMultipleSubstituteAssignments = (newSubsData: Omit<SubstituteAssignment, 'id' | 'createdAt'>[]) => {
    const newItems: SubstituteAssignment[] = newSubsData.map((data, idx) => ({
      ...data,
      id: `sub-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 7)}`,
      createdAt: new Date().toISOString(),
    }));

    setSubstituteAssignments(prev => {
      // Filter out any matching pending records that were replaced
      const filtered = prev.filter(p => !newItems.some(n => 
        p.isPending && p.date === n.date && p.periodNumber === n.periodNumber && p.absentTeacherId === n.absentTeacherId
      ));
      return [...newItems, ...filtered];
    });

    if (notificationsMasterEnabled && enableSubstituteBrowserNotifications && newItems.length > 0) {
      const first = newItems[0];
      notifySubstituteAssignmentChange(
        'assign',
        newItems.length === 1 ? first.substituteTeacherName : `${newItems.length} معلمين بدلاء`,
        first.periodNumber,
        newItems.length === 1 ? first.className : 'عدة فصول',
        first.absentTeacherName,
        settings.enableSoundNotifications !== false,
        (title, body) => {
          const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
          const newToast: ToastItem = {
            id: `toast-sub-assign-batch-${Date.now()}`,
            title: `⚡ تم إسناد ${newItems.length} حصص بالاستبدال الذكي`,
            body: `تم توزيع رصيد الاحتياط بالتساوي وإعداد رسائل T الفورية للمعلمين.`,
            type: 'system',
            time: timeStr,
          };
          setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
          setNotificationHistory(prev => [
            { id: `hist-sub-assign-batch-${Date.now()}`, title: newToast.title, body: newToast.body, time: timeStr, type: 'system' },
            ...prev,
          ]);
        }
      );
    }
  };

  const handleDeleteSubstituteAssignment = (subId: string) => {
    const targetSub = substituteAssignments.find(s => s.id === subId);
    setSubstituteAssignments(prev => prev.filter(s => s.id !== subId));

    if (notificationsMasterEnabled && enableSubstituteBrowserNotifications && targetSub) {
      notifySubstituteAssignmentChange(
        'unassign',
        targetSub.substituteTeacherName,
        targetSub.periodNumber,
        targetSub.className,
        targetSub.absentTeacherName,
        settings.enableSoundNotifications !== false,
        (title, body) => {
          const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
          const newToast: ToastItem = {
            id: `toast-sub-unassign-${Date.now()}`,
            title,
            body,
            type: 'system',
            time: timeStr,
          };
          setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
          setNotificationHistory(prev => [
            { id: `hist-sub-unassign-${Date.now()}`, title, body, time: timeStr, type: 'system' },
            ...prev,
          ]);
        }
      );
    }
  };

  const handleSimulateSubstituteBrowserNotification = async () => {
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      await requestBrowserNotificationPermission();
    }

    const timeStr = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
    const title = '🔔 إشعار متصفح تجريبي: تغيير حالة حصة انتظار';
    const body = 'تنبيه عاجل للمدير: تم تكليف المعلم (أستاذ عبد الله) بتغطية الحصة (الرابعة) للفصل (2/1 متوسط).';

    const success = sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

    const newToast: ToastItem = {
      id: `toast-sub-sim-${Date.now()}`,
      title,
      body: success ? `${body} (تم إرسال إشعار المتصفح)` : `${body} (تم تشغيل التنبيه الصوتي وداخل التطبيق)`,
      type: 'system',
      time: timeStr,
    };

    setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
    setNotificationHistory(prev => [
      { id: `hist-sub-sim-${Date.now()}`, title, body, time: timeStr, type: 'system' },
      ...prev,
    ]);

    setIsNotificationModalOpen(true);
  };

  // Handlers for Supervision Duties & Logs
  const handleAddSupervisionDuty = (newDutyData: Omit<SupervisionDuty, 'id'>) => {
    const newDuty: SupervisionDuty = {
      ...newDutyData,
      id: `duty-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    };
    setSupervisionDuties(prev => [...prev, newDuty]);
  };

  const handleDeleteSupervisionDuty = (dutyId: string) => {
    setSupervisionDuties(prev => prev.filter(d => d.id !== dutyId));
  };

  const handleClearSupervisionDuties = () => {
    setSupervisionDuties([]);
  };

  const handleUpdateSupervisionLogStatus = (
    dutyId: string, 
    employeeId: string, 
    date: string, 
    day: any, 
    zone: string, 
    shiftType: string,
    status: 'present' | 'absent' | 'substituted', 
    substituteEmployeeId?: string, 
    substituteEmployeeName?: string,
    notes?: string
  ) => {
    const emp = employees.find(e => e.id === employeeId);
    const existingIndex = supervisionLogs.findIndex(
      l => l.dutyId === dutyId && l.employeeId === employeeId && l.date === date
    );

    const logEntry: DailySupervisionLog = {
      id: existingIndex >= 0 ? supervisionLogs[existingIndex].id : `log-${Date.now()}`,
      date,
      day,
      dutyId,
      zone,
      shiftType,
      employeeId,
      employeeName: emp ? emp.name : 'معلم',
      status,
      substituteEmployeeId,
      substituteEmployeeName,
      notes,
    };

    if (existingIndex >= 0) {
      setSupervisionLogs(prev => {
        const next = [...prev];
        next[existingIndex] = logEntry;
        return next;
      });
    } else {
      setSupervisionLogs(prev => [logEntry, ...prev]);
    }
  };

  // Reset to initial mock data
  const handleResetData = () => {
    setSettings(initialSettings);
    setEmployees(initialEmployees);
    setClassrooms(initialClassrooms);
    setTimetableSlots(initialTimetable);
    setAttendanceRecords(initialAttendanceRecords);
    setSubstituteAssignments(initialSubstituteAssignments);
    setSupervisionDuties(initialSupervisionDuties);
    setSupervisionLogs(initialDailySupervisionLogs);
    setAcademicEvents(initialAcademicEvents);
    localStorage.clear();
  };

  // Export Full Backup to JSON File
  const handleExportBackup = () => {
    const backupData = {
      version: 1,
      exportedAt: new Date().toISOString(),
      schoolName: settings.schoolName,
      data: {
        settings,
        employees,
        classrooms,
        timetableSlots,
        attendanceRecords,
        substituteAssignments,
        supervisionDuties,
        supervisionLogs,
        academicEvents,
      },
    };

    const jsonString = JSON.stringify(backupData, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStr = new Date().toISOString().split('T')[0];
    const safeSchoolName = (settings.schoolName || 'school').replace(/[^a-zA-Z0-9أ-ي]/g, '_');
    link.href = url;
    link.setAttribute('download', `نسخة_احتياطية_${safeSchoolName}_${dateStr}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Restore Full Backup from JSON Object
  const handleRestoreBackup = (importedData: any): boolean => {
    try {
      const dataPayload = importedData?.data || importedData;

      if (!dataPayload || typeof dataPayload !== 'object') {
        alert('ملف النسخة الاحتياطية غير صالح أو تالف.');
        return false;
      }

      if (dataPayload.settings && typeof dataPayload.settings === 'object') {
        setSettings(dataPayload.settings);
      }
      if (Array.isArray(dataPayload.employees)) {
        setEmployees(dataPayload.employees);
      }
      if (Array.isArray(dataPayload.classrooms)) {
        setClassrooms(dataPayload.classrooms);
      }
      if (Array.isArray(dataPayload.timetableSlots)) {
        setTimetableSlots(dataPayload.timetableSlots);
      }
      if (Array.isArray(dataPayload.attendanceRecords)) {
        setAttendanceRecords(dataPayload.attendanceRecords);
      }
      if (Array.isArray(dataPayload.substituteAssignments)) {
        setSubstituteAssignments(dataPayload.substituteAssignments);
      }
      if (Array.isArray(dataPayload.supervisionDuties)) {
        setSupervisionDuties(dataPayload.supervisionDuties);
      }
      if (Array.isArray(dataPayload.supervisionLogs)) {
        setSupervisionLogs(dataPayload.supervisionLogs);
      }
      if (Array.isArray(dataPayload.academicEvents)) {
        setAcademicEvents(dataPayload.academicEvents);
      }

      return true;
    } catch (error) {
      console.error('Error restoring backup:', error);
      alert('حدث خطأ أثناء استعادة البيانات من الملف.');
      return false;
    }
  };

  // Background Notification Scheduler Engine
  useEffect(() => {
    if (!notificationsMasterEnabled) return; // كل التنبيهات موقوفة

    const checkUpcomingSchedule = () => {
      const now = new Date();
      const leadTimeOff = notificationLeadTimeMinutes < 0; // «بدون تنبيه» لبداية الحصص والمناوبات
      const currentDayName = getTodayDayName();
      const currentHH = String(now.getHours()).padStart(2, '0');
      const currentMM = String(now.getMinutes()).padStart(2, '0');
      const currentTimeStr = `${currentHH}:${currentMM}`;
      const dateStr = now.toISOString().split('T')[0];

      // 1. Check Timetable slots
      timetableSlots.forEach(slot => {
        if (slot.day !== currentDayName) return;
        if (selectedNotificationEmployeeId !== 'all' && slot.employeeId !== selectedNotificationEmployeeId) return;

        const startTime = getPeriodStartTime(slot.periodNumber, settings.morningStartTime, settings.periodDurationMinutes);
        
        // Compute trigger time by subtracting lead time
        const [h, m] = startTime.split(':').map(Number);
        const totalStartMins = h * 60 + m;
        const triggerMins = Math.max(0, totalStartMins - notificationLeadTimeMinutes);
        const triggerHH = String(Math.floor(triggerMins / 60)).padStart(2, '0');
        const triggerMM = String(triggerMins % 60).padStart(2, '0');
        const triggerTimeStr = `${triggerHH}:${triggerMM}`;

        const notificationKey = `slot-${dateStr}-${slot.id}-${triggerTimeStr}`;

        if (!leadTimeOff && currentTimeStr === triggerTimeStr && !notifiedKeysRef.current.has(notificationKey)) {
          notifiedKeysRef.current.add(notificationKey);
          
          const title = `🔔 تذكير موعد حصة: الحصة ${slot.periodNumber} (${slot.className})`;
          const leadText = notificationLeadTimeMinutes > 0 ? `تبدأ بعد ${notificationLeadTimeMinutes} دقائق` : 'تبدأ الآن';
          const body = `${leadText} - مادة ${slot.subject} (المعلم: ${slot.employeeName})`;
          
          sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

          const newToast: ToastItem = {
            id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title,
            body,
            type: 'period',
            time: currentTimeStr,
          };

          setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
          setNotificationHistory(prev => [
            { id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title, body, time: currentTimeStr, type: 'period' },
            ...prev,
          ]);
        }

        // Dedicated 15-Minute Advance System Notification (Browser Notification API)
        if (enable15MinAdvanceAlert && notificationLeadTimeMinutes !== 15) {
          const adv15Mins = totalStartMins - 15;
          if (adv15Mins >= 0) {
            const advHH = String(Math.floor(adv15Mins / 60)).padStart(2, '0');
            const advMM = String(adv15Mins % 60).padStart(2, '0');
            const advTimeStr = `${advHH}:${advMM}`;
            const advKey = `slot-15m-${dateStr}-${slot.id}-${advTimeStr}`;

            if (currentTimeStr === advTimeStr && !notifiedKeysRef.current.has(advKey)) {
              notifiedKeysRef.current.add(advKey);

              const advTitle = `⏰ تنبيه مبكر للمعلم (قبل 15 دقيقة): الحصة ${slot.periodNumber} (${slot.className})`;
              const advBody = `تذكير مسبق للمعلم (${slot.employeeName}): حصة ${slot.subject} تبدأ بعد 15 دقيقة في تمام الساعة ${startTime}.`;

              sendNotification(advTitle, advBody, undefined, settings.enableSoundNotifications !== false);

              const newToast: ToastItem = {
                id: `toast-15m-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                title: advTitle,
                body: advBody,
                type: 'period',
                time: currentTimeStr,
              };

              setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
              setNotificationHistory(prev => [
                { id: `hist-15m-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title: advTitle, body: advBody, time: currentTimeStr, type: 'period' },
                ...prev,
              ]);
            }
          }
        }
      });

      // 2. Check Supervision duties
      supervisionDuties.forEach(duty => {
        if (duty.day !== currentDayName) return;
        if (selectedNotificationEmployeeId !== 'all' && !duty.assignedEmployees.some(e => e.employeeId === selectedNotificationEmployeeId)) return;

        const startTime = getDutyStartTime(duty.shiftType, settings.morningStartTime);
        const [h, m] = startTime.split(':').map(Number);
        const totalStartMins = h * 60 + m;

        // Dedicated 30-Minute Advance Supervision Reminder (Site arrival check)
        if (enable30MinDutyAlert) {
          const adv30Mins = totalStartMins - 30;
          if (adv30Mins >= 0) {
            const advHH = String(Math.floor(adv30Mins / 60)).padStart(2, '0');
            const advMM = String(adv30Mins % 60).padStart(2, '0');
            const advTimeStr = `${advHH}:${advMM}`;
            const advDutyKey = `duty-30m-${dateStr}-${duty.id}-${advTimeStr}`;

            if (currentTimeStr === advTimeStr && !notifiedKeysRef.current.has(advDutyKey)) {
              notifiedKeysRef.current.add(advDutyKey);

              const shiftName = SHIFT_LABELS[duty.shiftType] || duty.shiftType;
              const teacherNames = duty.assignedEmployees?.map(e => e.employeeName).join(' و ') || 'المعلم المناوب';
              const title = `🛡️ تذكير مخصص للمناوبة الإشرافية (قبل 30 دقيقة)`;
              const body = `تذكير للمعلم المناوب (${teacherNames}): تفصلك 30 دقيقة عن بدء مناوبتك (${shiftName}) في الموقع المخصص: (${duty.zone}). يرجى الاستعداد والتواجد الانضباطي المبكر في الموقع.`;

              sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

              const newToast: ToastItem = {
                id: `toast-duty-30m-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                title,
                body,
                type: 'duty',
                time: currentTimeStr,
              };

              setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
              setNotificationHistory(prev => [
                { id: `hist-duty-30m-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title, body, time: currentTimeStr, type: 'duty' },
                ...prev,
              ]);
            }
          }
        }

        const triggerMins = Math.max(0, totalStartMins - notificationLeadTimeMinutes);
        const triggerHH = String(Math.floor(triggerMins / 60)).padStart(2, '0');
        const triggerMM = String(triggerMins % 60).padStart(2, '0');
        const triggerTimeStr = `${triggerHH}:${triggerMM}`;

        const notificationKey = `duty-${dateStr}-${duty.id}-${triggerTimeStr}`;

        if (!leadTimeOff && currentTimeStr === triggerTimeStr && !notifiedKeysRef.current.has(notificationKey)) {
          notifiedKeysRef.current.add(notificationKey);

          const shiftName = SHIFT_LABELS[duty.shiftType] || duty.shiftType;
          const title = `🛡️ تذكير مناوبة إشرافية: ${shiftName}`;
          const leadText = notificationLeadTimeMinutes > 0 ? `تبدأ بعد ${notificationLeadTimeMinutes} دقائق` : 'تبدأ الآن';
          const body = `${leadText} في الموقع: (${duty.zone})`;

          sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

          const newToast: ToastItem = {
            id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title,
            body,
            type: 'duty',
            time: currentTimeStr,
          };

          setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
          setNotificationHistory(prev => [
            { id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title, body, time: currentTimeStr, type: 'duty' },
            ...prev,
          ]);
        }
      });

      // 3. Check Academic Calendar events scheduled for today
      // تنبيه الحدث يظهر مرة واحدة في اليوم على هذا الجهاز (لا يتكرر عند تحديث الصفحة)
      let shownEventKeys: string[] = [];
      try {
        const saved = JSON.parse(localStorage.getItem('school_notified_calendar_events') || '{}');
        shownEventKeys = saved && saved.date === dateStr && Array.isArray(saved.keys) ? saved.keys : [];
      } catch { shownEventKeys = []; }
      if (enableCalendarEventAlerts) academicEvents.forEach(evt => {
        if (evt.startDate === dateStr || (evt.endDate && evt.startDate <= dateStr && evt.endDate >= dateStr)) {
          const eventKey = `event-${dateStr}-${evt.id}`;
          if (!notifiedKeysRef.current.has(eventKey) && !shownEventKeys.includes(eventKey)) {
            notifiedKeysRef.current.add(eventKey);
            shownEventKeys.push(eventKey);
            try {
              localStorage.setItem('school_notified_calendar_events', JSON.stringify({ date: dateStr, keys: shownEventKeys }));
            } catch { /* التخزين غير متاح: يُكتفى بالذاكرة */ }

            const title = `📅 حدث تقويم مدرسي اليوم: ${evt.title}`;
            const body = `تذكير: ${evt.description || evt.location ? `${evt.location ? `المقر: ${evt.location}` : ''} - ${evt.description || ''}` : 'حدث مدرسي مجدول لليوم'}`;

            sendNotification(title, body, undefined, settings.enableSoundNotifications !== false);

            const newToast: ToastItem = {
              id: `toast-evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
              title,
              body,
              type: 'system',
              time: currentTimeStr,
            };

            setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
            setNotificationHistory(prev => [
              { id: `hist-evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title, body, time: currentTimeStr, type: 'system' },
              ...prev,
            ]);
          }
        }
      });

      // 4. Check Vacant Periods (Uncovered Slots) after 10 minutes from start time
      if (enableVacant10MinEmailAlert) {
        const todayUncovered = detectUncoveredPeriods(timetableSlots, substituteAssignments, attendanceRecords, employees, dateStr);
        const currentMins = now.getHours() * 60 + now.getMinutes();

        todayUncovered.forEach(alert => {
          const startTimeStr = getPeriodStartTime(alert.periodNumber, settings.morningStartTime, settings.periodDurationMinutes);
          const [sh, sm] = startTimeStr.split(':').map(Number);
          const startMins = sh * 60 + sm;
          const over10Mins = startMins + 10;
          const endMins = startMins + (settings.periodDurationMinutes || 45);

          if (currentMins >= over10Mins && currentMins <= endMins) {
            const vacantKey = `vacant-10m-${dateStr}-${alert.periodNumber}-${alert.className}`;
            if (!notifiedKeysRef.current.has(vacantKey)) {
              notifiedKeysRef.current.add(vacantKey);

              const subject = `⚠️ إشعار إيميل عاجل: مضى 10 دقائق على الحصة الشاغرة (${alert.periodNumber}) للفصل (${alert.className}) دون بديل`;
              const bodyText = `السعادة المدير المحترم / لجنة الإشراف،\n\nنحيطكم علماً بأنه قد مضى 10 دقائق كاملة على بداية الحصة (${alert.periodNumber}) للفصل (${alert.className}) في مادة (${alert.subject}) [المعلم الأصلي: ${alert.absentTeacherName || 'شاغر'}] ولم يتم تكليف معلم بديل حتى الآن.\n\nيرجى سرعة تكليف بديل لضمان الانضباط المدرسي.`;

              const newEmailAlert: VacantEmailAlert = {
                id: `email-vacant-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                sender: 'نظام الانضباط والبدائل المدرسي <alerts@school-system.internal>',
                recipient: `${settings.principalName || 'مدير المدرسة'} / لجنة الإشراف والانتظار`,
                subject,
                date: dateStr,
                time: currentTimeStr,
                periodNumber: alert.periodNumber,
                className: alert.className,
                subjectName: alert.subject,
                absentTeacherName: alert.absentTeacherName || 'شاغر / بدون معلم',
                startTime: startTimeStr,
                body: bodyText,
                status: 'unread',
              };

              setVacantEmailAlerts(prev => [newEmailAlert, ...prev]);

              sendNotification(subject, `تأخر إسناد الحصة ${alert.periodNumber} (${alert.className}) لمدة 10 دقائق`, undefined, settings.enableSoundNotifications !== false);

              const newToast: ToastItem = {
                id: `toast-vacant-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
                title: subject,
                body: `تنبيه إيميل عاجل للمدير: الحصة ${alert.periodNumber} (${alert.className}) لم يُسند لها بديل بعد 10 دقائق!`,
                type: 'system',
                time: currentTimeStr,
              };

              setActiveToasts(prev => [newToast, ...prev].slice(0, 3));
              setNotificationHistory(prev => [
                { id: `hist-vacant-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title: subject, body: newToast.body, time: currentTimeStr, type: 'system' },
                ...prev,
              ]);
            }
          }
        });
      }
    };

    checkUpcomingSchedule();
    const interval = setInterval(checkUpcomingSchedule, 25000);
    return () => clearInterval(interval);
  }, [timetableSlots, supervisionDuties, academicEvents, attendanceRecords, substituteAssignments, employees, settings, selectedNotificationEmployeeId, notificationLeadTimeMinutes, enable15MinAdvanceAlert, enable30MinDutyAlert, enableVacant10MinEmailAlert, notificationsMasterEnabled, enableCalendarEventAlerts]);

  const todayStr = new Date().toISOString().split('T')[0];
  const todayLateCount = attendanceRecords.filter(r => r.date === todayStr && (r.status === 'late' || r.status === 'excused')).length;
  const uncoveredAlerts = detectUncoveredPeriods(timetableSlots, substituteAssignments, attendanceRecords, employees, todayStr);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600"></div>
      </div>
    );
  }

  if (sessionError && !userSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white rounded-3xl w-full max-w-md border border-slate-200 shadow-xl p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-800">تعذّر الاتصال بقاعدة البيانات</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            لم نتمكن من التحقق من صلاحيات حسابك. تأكد من اتصالك بالإنترنت ثم حاول مرة أخرى.
          </p>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-md transition-all"
            >
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={() => { setSessionError(false); handleLogout(); }}
              className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-colors"
            >
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!userSession) {
    return (
      <LoginScreen
        onLogin={setUserSession}
        employees={employees}
      />
    );
  }

  return (
    <div className={`min-h-screen w-full overflow-x-hidden transition-colors duration-200 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'} flex font-sans`}>
      <SaveErrorBanner />

      {/* Toast Overlay */}
      <NotificationToast
        toasts={activeToasts}
        onDismiss={(id) => setActiveToasts(prev => prev.filter(t => t.id !== id))}
        onNavigateToTab={(tab) => setActiveTab(tab as any)}
      />

      {/* Sidebar Navigation (القائمة الجانبية المعتمدة) */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        settings={settings}
        userSession={userSession}
        uncoveredCount={uncoveredAlerts.length}
        pendingNoticesCount={pendingNoticesCount}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode(prev => !prev)}
        uiTheme={uiTheme === 'female' ? 'female' : 'male'}
        onChangeUiTheme={(t) => setUiTheme(t)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onLogout={handleLogout}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => {
          setIsSidebarCollapsed(prev => {
            const next = !prev;
            localStorage.setItem('school_sidebar_collapsed', String(next));
            return next;
          });
        }}
      />

      {/* Main Content Column (Takes the rest of the screen) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Announcement Banner */}
        {settings.isAnnouncementActive && settings.announcementText && (
          <div className={`w-full overflow-hidden whitespace-nowrap py-2 px-4 text-sm font-bold shadow-md z-50 relative ${
            settings.announcementType === 'emergency' ? 'bg-rose-600 text-white' :
            settings.announcementType === 'warning' ? 'bg-amber-400 text-amber-950' :
            'bg-blue-600 text-white'
          }`}>
            <div className="flex w-full items-center">
              <span className="animate-marquee whitespace-nowrap inline-flex gap-4 items-center">
                <span>{settings.announcementType === 'emergency' ? '🚨' : settings.announcementType === 'warning' ? '⚠️' : 'ℹ️'}</span>
                <span>{settings.announcementText}</span>
                <span>{settings.announcementType === 'emergency' ? '🚨' : settings.announcementType === 'warning' ? '⚠️' : 'ℹ️'}</span>
              </span>
            </div>
          </div>
        )}

        {/* Top Navbar */}
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          settings={settings}
          onOpenSettings={() => setIsSettingsOpen(true)}
          isDarkMode={isDarkMode}
          onToggleDarkMode={() => setIsDarkMode(prev => !prev)}
          onOpenNotifications={() => setIsNotificationModalOpen(true)}
          onOpenEmailAlertsModal={() => setIsVacantEmailAlertsModalOpen(true)}
          vacantEmailAlertsCount={vacantEmailAlerts.filter(a => a.status === 'unread').length}
          userSession={userSession}
          onLogout={handleLogout}
          uncoveredCount={uncoveredAlerts.length}
        pendingNoticesCount={pendingNoticesCount}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
          stats={{
            totalEmployees: employees.length,
            todayLateCount,
            totalSlots: timetableSlots.length,
          }}
        />

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Role Identity Banner for Non-Admins */}
        {userSession.role !== 'admin' && (
          <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-xs transition-colors ${
            userSession.role === 'receptionist'
              ? 'bg-blue-50/90 border-blue-200 dark:bg-blue-950/40 dark:border-blue-900/60 text-blue-900 dark:text-blue-200'
              : 'bg-amber-50/90 border-amber-200 dark:bg-amber-950/40 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
          }`}>
            <div className="flex items-center gap-2.5">
              <span className="text-base shrink-0">
                {userSession.role === 'receptionist' ? '📋' : '👨‍🏫'}
              </span>
              <div>
                <span className="font-extrabold ml-1">
                  {userSession.role === 'receptionist' ? 'حساب موظف الاستقبال:' : `حساب المعلم (${userSession.userName}):`}
                </span>
                <span>
                  {userSession.role === 'receptionist'
                    ? 'تم تخصيص النظام لسرعة رصد الغياب وتأخير الصباح واستعلام الموظفين ومتابعة المناوبة.'
                    : 'تم استعراض بيانات جدولك الشخصي وحصص الانتظار ومناوبتك اليومية.'}
                </span>
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="px-3 py-1 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold rounded-xl border border-slate-300 dark:border-slate-600 shadow-2xs shrink-0 transition-colors"
            >
              تسجيل الخروج
            </button>
          </div>
        )}

        {/* Uncovered Periods Alert Banner */}
        <VacantPeriodsAlertBanner
          alerts={uncoveredAlerts}
          onNavigateToSubstitutes={() => setActiveTab('substitutes')}
          dateStr={todayStr}
          onOpenEmailAlertsModal={() => setIsVacantEmailAlertsModalOpen(true)}
        />

        <AnimatePresence mode="wait">
          {activeTab === 'employees' && (
            <motion.div
              key="employees"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <EmployeeManagement
                employees={employees}
                timetableSlots={timetableSlots}
                attendanceRecords={attendanceRecords}
                settings={settings}
                supervisionDuties={supervisionDuties}
                onAddEmployee={handleAddEmployee}
                onUpdateEmployee={handleUpdateEmployee}
                onDeleteEmployee={handleDeleteEmployee}
                onViewSchedule={(empId) => {
                  setSelectedTeacherForSchedule(empId);
                  setActiveTab('timetable');
                }}
              />
            </motion.div>
          )}

          {activeTab === 'timetable' && (
            <motion.div
              key="timetable"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <TimetableManagement
                timetableSlots={timetableSlots}
                employees={employees}
                classrooms={classrooms}
                settings={settings}
                supervisionDuties={supervisionDuties}
                selectedEmployeeId={selectedTeacherForSchedule}
                onAddSlot={handleAddSlot}
                onDeleteSlot={handleDeleteSlot}
                onBulkSetSlots={handleBulkSetSlots}
              />
            </motion.div>
          )}

          {activeTab === 'substitutes' && (
            <motion.div
              key="substitutes"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <SubstituteManagement
                employees={employees}
                timetableSlots={timetableSlots}
                substituteAssignments={substituteAssignments}
                attendanceRecords={attendanceRecords}
                settings={settings}
                supervisionDuties={supervisionDuties}
                initialAbsentTeacherId={substituteSelectedTeacherId}
                onAddSubstituteAssignment={handleAddSubstituteAssignment}
                onAddMultipleSubstituteAssignments={handleAddMultipleSubstituteAssignments}
                onDeleteSubstituteAssignment={handleDeleteSubstituteAssignment}
                onOpenEmailAlertsModal={() => setIsVacantEmailAlertsModalOpen(true)}
                onSimulate10MinAlert={handleSimulate10MinVacantEmailAlert}
                vacantEmailAlertsCount={vacantEmailAlerts.filter(a => a.status === 'unread').length}
              />
            </motion.div>
          )}

          {activeTab === 'supervision' && (
            <motion.div
              key="supervision"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <DailySupervision
                employees={employees}
                supervisionDuties={supervisionDuties}
                supervisionLogs={supervisionLogs}
                settings={settings}
                userRole={userSession.role}
                onAddDuty={handleAddSupervisionDuty}
                onDeleteDuty={handleDeleteSupervisionDuty}
                onClearDuties={handleClearSupervisionDuties}
                onUpdateLogStatus={handleUpdateSupervisionLogStatus}
                onOpenNotifications={() => setIsNotificationModalOpen(true)}
                onSimulate30MinDutyAlert={handleSimulate30MinDutyAlert}
                enable30MinDutyAlert={enable30MinDutyAlert}
              />
            </motion.div>
          )}

          {activeTab === 'attendance' && (
            <motion.div
              key="attendance"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <MorningDelayTracker
                attendanceRecords={attendanceRecords}
                employees={employees}
                settings={settings}
                supervisionDuties={supervisionDuties}
                timetableSlots={timetableSlots}
                substituteAssignments={substituteAssignments}
                onAddRecord={handleAddAttendanceRecord}
                onUpdateRecord={handleUpdateAttendanceRecord}
                onDeleteRecord={handleDeleteAttendanceRecord}
                onNavigateToSubstitutes={(absentTeacherId) => {
                  if (absentTeacherId) {
                    setSubstituteSelectedTeacherId(absentTeacherId);
                  }
                  setActiveTab('substitutes');
                }}
                onAddMultipleSubstituteAssignments={handleAddMultipleSubstituteAssignments}
                onUpdateSettings={setSettings}
                onResolveDuplicates={canManageAttendance ? handleResolveDuplicateRecords : undefined}
                trash={canManageAttendance ? attendanceTrash : undefined}
              />
            </motion.div>
          )}

          {activeTab === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <SchoolCalendar
                timetableSlots={timetableSlots}
                supervisionDuties={supervisionDuties}
                substituteAssignments={substituteAssignments}
                events={academicEvents}
                onAddEvent={handleAddAcademicEvent}
                onUpdateEvent={handleUpdateAcademicEvent}
                onDeleteEvent={handleDeleteAcademicEvent}
                settings={settings}
                userSession={userSession}
                onAddNotificationHistory={(item) => {
                  setNotificationHistory(prev => [
                    { id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, ...item, time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }) },
                    ...prev,
                  ]);
                }}
              />
            </motion.div>
          )}

          {activeTab === 'tasks' && (
            <motion.div
              key="tasks"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <EmployeeTaskSummary
                employees={employees}
                timetableSlots={timetableSlots}
                substituteAssignments={substituteAssignments}
                supervisionDuties={supervisionDuties}
                settings={settings}
                initialSelectedEmployeeId={userSession.role === 'teacher' ? userSession.employeeId : undefined}
                onSelectTeacherForSchedule={(teacherId) => {
                  setSelectedTeacherForSchedule(teacherId);
                  setActiveTab('timetable');
                }}
              />
            </motion.div>
          )}

          {activeTab === 'manager' && (
            <motion.div
              key="manager"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-4 sm:p-6"
            >
              <ManagerDashboard
                employees={employees}
                attendanceRecords={attendanceRecords}
                timetableSlots={timetableSlots}
                settings={settings}
                supervisionDuties={supervisionDuties}
                onUpdateSettings={setSettings}
              />
            </motion.div>
          )}

          {activeTab === 'reports' && (
            <motion.div
              key="reports"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <ReportsAndStats
                employees={employees}
                timetableSlots={timetableSlots}
                attendanceRecords={attendanceRecords}
                settings={settings}
                supervisionDuties={supervisionDuties}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 px-6 text-center text-xs text-slate-500 dark:text-slate-400 print:hidden mt-auto">
        <div className="w-full max-w-[1720px] mx-auto flex flex-col sm:flex-row justify-center items-center gap-2">
          <p className="font-semibold tracking-wide">جميع الحقوق محفوظة. ابراهيم الحربي 2026</p>
        </div>
      </footer>
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <SettingsModal
          settings={settings}
          supervisionDuties={supervisionDuties}
          employees={employees}
          currentUserSession={userSession}
          onSaveSettings={setSettings}
          onResetData={handleResetData}
          onExportBackup={handleExportBackup}
          onRestoreBackup={handleRestoreBackup}
          onClose={() => setIsSettingsOpen(false)}
        />
      )}

      {/* Notification Center Modal */}
      <NotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        employees={employees}
        timetableSlots={timetableSlots}
        supervisionDuties={supervisionDuties}
        settings={settings}
        selectedNotificationEmployeeId={selectedNotificationEmployeeId}
        onSelectNotificationEmployeeId={setSelectedNotificationEmployeeId}
        leadTimeMinutes={notificationLeadTimeMinutes}
        onSetLeadTimeMinutes={setNotificationLeadTimeMinutes}
        notificationsMasterEnabled={notificationsMasterEnabled}
        onToggleNotificationsMaster={setNotificationsMasterEnabled}
        enableCalendarEventAlerts={enableCalendarEventAlerts}
        onToggleCalendarEventAlerts={setEnableCalendarEventAlerts}
        enable15MinAdvanceAlert={enable15MinAdvanceAlert}
        onToggle15MinAdvanceAlert={setEnable15MinAdvanceAlert}
        enable30MinDutyAlert={enable30MinDutyAlert}
        onToggle30MinDutyAlert={setEnable30MinDutyAlert}
        onSimulate30MinDutyAlert={handleSimulate30MinDutyAlert}
        enableVacant10MinEmailAlert={enableVacant10MinEmailAlert}
        onToggleVacant10MinEmailAlert={setEnableVacant10MinEmailAlert}
        enableSubstituteBrowserNotifications={enableSubstituteBrowserNotifications}
        onToggleSubstituteBrowserNotifications={setEnableSubstituteBrowserNotifications}
        onSimulateSubstituteBrowserNotification={handleSimulateSubstituteBrowserNotification}
        onOpenEmailAlertsModal={() => setIsVacantEmailAlertsModalOpen(true)}
        vacantEmailAlertsCount={vacantEmailAlerts.filter(a => a.status === 'unread').length}
        notificationHistory={notificationHistory}
        onAddNotificationHistory={(item) => {
          setNotificationHistory(prev => [
            { id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, title: item.title, body: item.body, time: new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' }), type: item.type },
            ...prev,
          ]);
        }}
      />

      {/* Vacant Period Email Alerts Modal (Inbox for Principal) */}
      <VacantEmailAlertsModal
        isOpen={isVacantEmailAlertsModalOpen}
        onClose={() => setIsVacantEmailAlertsModalOpen(false)}
        alerts={vacantEmailAlerts}
        onMarkAsRead={handleMarkVacantEmailAlertAsRead}
        onClearAll={handleClearVacantEmailAlerts}
        onNavigateToSubstitutes={() => {
          setActiveTab('substitutes');
        }}
        onSimulate10MinAlert={handleSimulate10MinVacantEmailAlert}
        settings={settings}
                supervisionDuties={supervisionDuties}
      />

      {/* User Role Selection Modal */}
      <UserRoleModal
        isOpen={isUserRoleModalOpen}
        onClose={() => setIsUserRoleModalOpen(false)}
        currentSession={userSession}
        onSelectRole={(newSession) => {
          setUserSession(newSession);
          if (newSession.role === 'teacher') {
            setActiveTab('tasks');
          }
        }}
        employees={employees}
      />
    </div>
  );
}
