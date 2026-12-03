import { Employee, MorningAttendanceRecord, IssuedNotice } from '../types';

export const WARNING_THRESHOLD_MINUTES = 180; // 3 ساعات: لفت نظر
export const DEDUCTION_THRESHOLD_MINUTES = 420; // 7 ساعات: حسم

/** مجموع دقائق التأخير التراكمي لكل موظف (نفس طريقة الحساب في بطاقات الموظفين وصفحة الحضور) */
export const getLateTotalsByEmployee = (records: MorningAttendanceRecord[]): Record<string, number> => {
  const totals: Record<string, number> = {};
  for (const r of records) {
    if (!r || !r.employeeId) continue;
    totals[r.employeeId] = (totals[r.employeeId] || 0) + (r.delayMinutes || 0);
  }
  return totals;
};

export interface PendingNotice {
  employee: Employee;
  totalMinutes: number;
  type: 'warning' | 'deduction';
}

/**
 * الموظفون الذين تجاوزوا الحد ولم يصدر لهم الخطاب المناسب بعد:
 * - 7 ساعات فأكثر بدون خطاب حسم ← حسم
 * - 3 ساعات فأكثر بدون أي خطاب لفت نظر أو حسم ← لفت نظر
 */
export const getPendingNotices = (
  employees: Employee[],
  records: MorningAttendanceRecord[],
  issuedNotices: IssuedNotice[]
): PendingNotice[] => {
  const totals = getLateTotalsByEmployee(records);
  const issued = Array.isArray(issuedNotices) ? issuedNotices : [];
  const result: PendingNotice[] = [];
  for (const emp of employees) {
    if (emp.status && emp.status !== 'active') continue;
    const total = totals[emp.id] || 0;
    if (total < WARNING_THRESHOLD_MINUTES) continue;
    const empNotices = issued.filter(n => n.employeeId === emp.id);
    const hasDeduction = empNotices.some(n => n.type === 'deduction');
    const hasWarning = empNotices.some(n => n.type === 'warning' || n.type === 'deduction');
    if (total >= DEDUCTION_THRESHOLD_MINUTES && !hasDeduction) {
      result.push({ employee: emp, totalMinutes: total, type: 'deduction' });
    } else if (total < DEDUCTION_THRESHOLD_MINUTES && !hasWarning) {
      result.push({ employee: emp, totalMinutes: total, type: 'warning' });
    }
  }
  return result.sort((a, b) => b.totalMinutes - a.totalMinutes);
};
