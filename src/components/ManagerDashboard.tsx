import React, { useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer
} from 'recharts';
import { LayoutDashboard, CalendarRange, Timer, Radio } from 'lucide-react';
import { Employee, MorningAttendanceRecord, TimetableSlot } from '../types';
import { formatMinutes } from '../utils/helpers';

// قراءة التاريخ «YYYY-MM-DD» بالتوقيت المحلي (new Date("2026-12-06") يقرأه بتوقيت غرينتش فقد ينزاح اليوم)
const parseLocalDate = (s: string) => {
  const [y, m, d] = (s || '').split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

interface ManagerDashboardProps {
  employees: Employee[];
  attendanceRecords: MorningAttendanceRecord[];
  timetableSlots?: TimetableSlot[];
  settings: any;
  onUpdateSettings?: (settings: any) => void;
  supervisionDuties?: any[];
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  employees,
  attendanceRecords,
  settings,
  onUpdateSettings,
}) => {
  const [announcementText, setAnnouncementText] = React.useState(settings.announcementText || '');
  const [announcementType, setAnnouncementType] = React.useState(settings.announcementType || 'info');
  const [isAnnouncementActive, setIsAnnouncementActive] = React.useState(settings.isAnnouncementActive || false);

  const handleSaveAnnouncement = () => {
    if (onUpdateSettings) {
      onUpdateSettings({
        ...settings,
        announcementText,
        announcementType,
        isAnnouncementActive,
      });
    }
  };

  const delayStats = useMemo(() => {
    const counts: Record<string, number> = {};
    attendanceRecords.forEach(r => {
      if (r.status === 'late' || r.delayMinutes > 0) {
        counts[r.employeeId] = (counts[r.employeeId] || 0) + r.delayMinutes;
      }
    });

    const data = Object.entries(counts)
      .map(([empId, mins]) => {
        const emp = employees.find(e => e.id === empId);
        return {
          name: emp ? emp.name : 'غير معروف',
          minutes: mins,
        };
      })
      .sort((a, b) => b.minutes - a.minutes)
      .slice(0, 5); // top 5 most delayed
    return data;
  }, [attendanceRecords, employees]);

  // فترة مؤشر الأيام: هذا الأسبوع / هذا الشهر / كل السجلات
  const [weekPeriod, setWeekPeriod] = React.useState<'week' | 'month' | 'all'>('month');
  const periodStart = useMemo(() => {
    const now = new Date();
    if (weekPeriod === 'week') {
      const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay()); // الأحد
      return ymd(start);
    }
    if (weekPeriod === 'month') return ymd(new Date(now.getFullYear(), now.getMonth(), 1));
    return '';
  }, [weekPeriod]);

  const weeklyAbsence = useMemo(() => {
    const counts: Record<string, { absent: number, late: number }> = {
      'الأحد': { absent: 0, late: 0 },
      'الإثنين': { absent: 0, late: 0 },
      'الثلاثاء': { absent: 0, late: 0 },
      'الأربعاء': { absent: 0, late: 0 },
      'الخميس': { absent: 0, late: 0 },
    };

    const daysMap: Record<number, string> = {
      0: 'الأحد', 1: 'الإثنين', 2: 'الثلاثاء', 3: 'الأربعاء', 4: 'الخميس', 5: 'الجمعة', 6: 'السبت'
    };

    attendanceRecords.forEach(r => {
      if (periodStart && r.date < periodStart) return;
      const date = parseLocalDate(r.date);
      if (!date) return;
      const dayName = daysMap[date.getDay()];
      if (dayName && counts[dayName]) {
        if (r.status === 'absent') {
          counts[dayName].absent++;
        } else if (r.status === 'late' || r.delayMinutes > 0) {
          counts[dayName].late++;
        }
      }
    });

    return Object.entries(counts).map(([name, data]) => ({
      name,
      ...data,
    }));
  }, [attendanceRecords, periodStart]);

  const weeklyTotals = weeklyAbsence.reduce((acc, d) => ({ late: acc.late + d.late, absent: acc.absent + d.absent }), { late: 0, absent: 0 });
  const maxDelay = delayStats.length ? delayStats[0].minutes : 0;
  const totalTopDelay = delayStats.reduce((sum, d) => sum + d.minutes, 0);
  const tooltipStyle = {
    borderRadius: '12px',
    border: '1px solid var(--app-border)',
    backgroundColor: 'var(--app-surface)',
    color: 'var(--app-text-primary)',
    boxShadow: '0 8px 20px -6px rgb(0 0 0 / 0.15)',
    direction: 'rtl' as const,
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 rounded-xl">
          <LayoutDashboard className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">لوحة تحكم المدير التفاعلية</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">نظرة شاملة على مؤشرات الأداء، الحضور، والتأخير الصباحي</p>
        </div>
      </div>


      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
          <Radio className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          تخصيص شريط الأخبار / التنبيهات
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">نص الرسالة</label>
            <input
              type="text"
              value={announcementText}
              onChange={(e) => setAnnouncementText(e.target.value)}
              placeholder="اكتب التنبيه أو الرسالة هنا..."
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">نوع الرسالة</label>
            <select
              value={announcementType}
              onChange={(e) => setAnnouncementType(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 dark:bg-slate-800 dark:border-slate-700 dark:text-white"
            >
              <option value="info">معلومة (أزرق)</option>
              <option value="warning">تنبيه (أصفر)</option>
              <option value="emergency">طارئ (أحمر)</option>
            </select>
          </div>
          <div className="flex flex-col justify-end gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isAnnouncementActive}
                onChange={(e) => setIsAnnouncementActive(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500"
              />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">تفعيل ظهور الشريط</span>
            </label>
            <button
              onClick={handleSaveAnnouncement}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition-colors w-full"
            >
              حفظ ونشر التنبيه
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* مؤشر التأخير والغياب حسب أيام الأسبوع */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <CalendarRange className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                مؤشر الغياب والتأخير الأسبوعي
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                عدد الحالات في كل يوم من أيام الأسبوع: تأخير <span className="font-bold text-amber-700 dark:text-amber-300">{weeklyTotals.late}</span> · غياب <span className="font-bold text-rose-700 dark:text-rose-300">{weeklyTotals.absent}</span>
              </p>
            </div>
            <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 ring-1 ring-slate-200/70 dark:ring-slate-700 text-[11px]" role="group" aria-label="فترة المؤشر">
              {([['week', 'هذا الأسبوع'], ['month', 'هذا الشهر'], ['all', 'كل السجلات']] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setWeekPeriod(v)}
                  aria-pressed={weekPeriod === v}
                  className={`px-2.5 py-1 rounded-lg font-bold ${weekPeriod === v ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="h-64 w-full" dir="ltr">
            {weeklyTotals.late + weeklyTotals.absent === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-slate-400 font-semibold" dir="rtl">لا توجد حالات تأخير أو غياب في هذه الفترة</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weeklyAbsence} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={4}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-slate-200)" />
                  <XAxis dataKey="name" reversed tick={{ fill: 'var(--color-slate-500)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis orientation="right" allowDecimals={false} width={32} tick={{ fill: 'var(--color-slate-500)', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <RechartsTooltip
                    cursor={{ fill: 'var(--color-slate-100)', opacity: 0.6 }}
                    contentStyle={tooltipStyle}
                    formatter={(value: number, name: string) => [`${value} حالة`, name]}
                  />
                  <Legend iconType="circle" iconSize={9} wrapperStyle={{ paddingTop: '12px', fontSize: '12px', direction: 'rtl' }} />
                  <Bar dataKey="late" name="تأخير" fill="var(--color-amber-500)" radius={[6, 6, 0, 0]} maxBarSize={22} />
                  <Bar dataKey="absent" name="غياب" fill="var(--color-rose-500)" radius={[6, 6, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* أكثر الموظفين تأخيراً: قائمة ترتيب بأشرطة بدل الدائرة (الأسماء الطويلة كانت تتداخل) */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Timer className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              أكثر الموظفين تسجيلاً لدقائق التأخير
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">أعلى 5 موظفين في مجموع دقائق التأخير (كل السجلات)</p>
          </div>
          {delayStats.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400 font-semibold">لا توجد دقائق تأخير مسجلة</div>
          ) : (
            <ol className="space-y-3.5">
              {delayStats.map((d, i) => {
                const width = maxDelay > 0 ? Math.max(4, Math.round((d.minutes / maxDelay) * 100)) : 0;
                const share = totalTopDelay > 0 ? Math.round((d.minutes / totalTopDelay) * 100) : 0;
                return (
                  <li key={d.name + i} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-6 h-6 shrink-0 rounded-lg flex items-center justify-center font-bold text-[11px] ${i === 0 ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>{i + 1}</span>
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate">{d.name}</span>
                      </div>
                      <span className="shrink-0 font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                        {formatMinutes(d.minutes)} <span className="text-slate-400 font-medium">· {share}%</span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={`h-full rounded-full ${i === 0 ? 'bg-amber-500' : 'bg-amber-400/80'}`} style={{ width: `${width}%` }} />
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
};
