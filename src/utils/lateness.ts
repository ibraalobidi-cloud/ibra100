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

/**
 * معرّفات سجلات التأخير التي سبق حسمها في إشعارات حسم صادرة.
 * - الإشعارات الجديدة تحفظ أيامها (recordIds) بدقة.
 * - الإشعارات القديمة (قبل هذه الميزة) لا تحوي الأيام، فتُعتبر شاملة لكل أيام التأخير
 *   حتى تاريخ إصدارها، ضمن شهرها إن كان الإشعار لشهر محدد، أو ليومها إن كان ليوم واحد.
 */
export const getDeductedRecordIds = (
  issuedNotices: IssuedNotice[],
  records: MorningAttendanceRecord[]
): Set<string> => {
  const ids = new Set<string>();
  const list = Array.isArray(issuedNotices) ? issuedNotices : [];
  for (const n of list) {
    if (!n || n.type !== 'deduction') continue;
    if (Array.isArray(n.recordIds)) {
      n.recordIds.forEach(id => ids.add(id));
      continue;
    }
    const period = (n.period || '').trim();
    const monthMatch = period.match(/^شهر\s+(\d{4}-\d{2})$/);
    const dayMatch = period.match(/^يوم\s+(\d{4}-\d{2}-\d{2})$/);
    for (const r of records) {
      if (!r || r.employeeId !== n.employeeId) continue;
      if (!((r.delayMinutes || 0) > 0 || r.status === 'late')) continue;
      if (dayMatch) {
        if (r.date !== dayMatch[1]) continue;
      } else {
        if (n.issueDate && r.date > n.issueDate) continue;
        if (monthMatch && !r.date.startsWith(monthMatch[1])) continue;
      }
      ids.add(r.id);
    }
  }
  return ids;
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
  // دقائق التأخير التي لم يسبق حسمها: يُقترح إشعار حسم جديد عند بلوغها 7 ساعات
  const deductedIds = getDeductedRecordIds(issued, records);
  const undeductedTotals = getLateTotalsByEmployee(records.filter(r => r && !deductedIds.has(r.id)));
  const result: PendingNotice[] = [];
  for (const emp of employees) {
    if (emp.status && emp.status !== 'active') continue;
    const total = totals[emp.id] || 0;
    if (total < WARNING_THRESHOLD_MINUTES) continue;
    const empNotices = issued.filter(n => n.employeeId === emp.id);
    const hasWarning = empNotices.some(n => n.type === 'warning' || n.type === 'deduction');
    const undeducted = undeductedTotals[emp.id] || 0;
    if (total >= DEDUCTION_THRESHOLD_MINUTES && undeducted >= DEDUCTION_THRESHOLD_MINUTES) {
      result.push({ employee: emp, totalMinutes: undeducted, type: 'deduction' });
    } else if (total < DEDUCTION_THRESHOLD_MINUTES && !hasWarning) {
      result.push({ employee: emp, totalMinutes: total, type: 'warning' });
    }
  }
  return result.sort((a, b) => b.totalMinutes - a.totalMinutes);
};
