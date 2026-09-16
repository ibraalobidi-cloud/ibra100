import React, { useMemo } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell
} from 'recharts';
import { ShieldCheck, CalendarClock, Users, UserX, Clock, Megaphone, Calendar } from 'lucide-react';
import { Employee, MorningAttendanceRecord, TimetableSlot, AcademicEvent } from '../types';

interface ManagerDashboardProps {
  academicEvents: AcademicEvent[];
  employees: Employee[];
  attendanceRecords: MorningAttendanceRecord[];
  timetableSlots: TimetableSlot[];
  settings: any;
  onUpdateSettings?: (settings: any) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  employees,
  attendanceRecords,
  timetableSlots,
  settings,
  onUpdateSettings,
  academicEvents,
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


  const periodDistribution = useMemo(() => {
    const data = employees.map(emp => {
      const assigned = timetableSlots.filter(s => s.employeeId === emp.id).length;
      return {
        name: emp.name,
        assigned,
        max: emp.maxPeriodsPerWeek || 24,
      };
    }).sort((a, b) => b.assigned - a.assigned).slice(0, 10);
    return data;
  }, [employees, timetableSlots]);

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
      const date = new Date(r.date);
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
  }, [attendanceRecords]);

  const upcomingEvents = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return academicEvents
      .filter(e => (e.type === 'holiday' || e.type === 'exam') && new Date(e.startDate) >= today)
      .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
      .slice(0, 3)
      .map(e => {
        const eventDate = new Date(e.startDate);
        const diffTime = eventDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        return { ...e, diffDays };
      });
  }, [academicEvents]);

  const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6'];

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="p-3 bg-blue-100 text-blue-700 rounded-xl">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">لوحة تحكم المدير التفاعلية</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">نظرة شاملة على مؤشرات الأداء، الحضور، وتوزيع الأنصبة</p>
        </div>
      </div>

      {upcomingEvents.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {upcomingEvents.map((evt, idx) => (
            <div key={evt.id} className={`p-4 rounded-2xl border flex items-center justify-between ${
              evt.type === 'holiday' ? 'bg-emerald-50 border-emerald-200' : 'bg-blue-50 border-blue-200'
            }`}>
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${evt.type === 'holiday' ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-100 text-blue-600'}`}>
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-800 text-sm">{evt.title}</h4>
                  <p className="text-xs text-slate-500">{evt.startDate}</p>
                </div>
              </div>
              <div className="text-center">
                <span className={`block text-2xl font-black ${evt.type === 'holiday' ? 'text-emerald-600' : 'text-blue-600'}`}>
                  {evt.diffDays}
                </span>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">يوم</span>
              </div>
            </div>
          ))}
        </div>
      )}



      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-4 flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-emerald-500" />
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
        {/* Weekly Absence & Lateness */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-6 flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-indigo-500" />
            مؤشر الغياب والتأخير الأسبوعي
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyAbsence} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <RechartsTooltip 
                  cursor={{ fill: 'transparent' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                <Bar dataKey="absent" name="غياب" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={20} />
                <Bar dataKey="late" name="تأخير" fill="#f59e0b" radius={[4, 4, 0, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Most Delayed Teachers */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-6 flex items-center gap-2">
            <Clock className="w-5 h-5 text-rose-500" />
            أكثر المعلمين تسجيلاً لدقائق التأخير
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={delayStats}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={90}
                  paddingAngle={5}
                  dataKey="minutes"
                  nameKey="name"
                  label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                  labelLine={{ stroke: '#94a3b8', strokeWidth: 1 }}
                >
                  {delayStats.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip 
                  formatter={(value: number) => [`${value} دقيقة`, 'إجمالي التأخير']}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Period Distribution */}
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-6 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-500" />
            أعلى 10 معلمين في النصاب وتوزيع الحصص
          </h3>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={periodDistribution} layout="vertical" margin={{ top: 10, right: 30, left: 40, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fill: '#475569', fontSize: 12 }} axisLine={false} tickLine={false} />
                <RechartsTooltip 
                  cursor={{ fill: 'rgba(241, 245, 249, 0.5)' }}
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                <Bar dataKey="assigned" name="الحصص المسندة" fill="#3b82f6" radius={[0, 4, 4, 0]} barSize={16} />
                <Bar dataKey="max" name="النصاب الأقصى" fill="#cbd5e1" radius={[0, 4, 4, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>
    </div>
  );
};
