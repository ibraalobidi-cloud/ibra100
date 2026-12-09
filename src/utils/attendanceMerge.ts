import { MorningAttendanceRecord, AttendanceStatus } from '../types';

/**
 * نوع السجل: لكل موظف في اليوم الواحد سجل "حضور" واحد (منتظم / تأخير / بعذر / غياب)
 * وسجل "عدم انصراف" واحد. وجود سجل تأخير وسجل عدم انصراف لنفس اليوم أمر صحيح
 * (مخالفتان مختلفتان)، أما سجلان من نفس النوع فهما تكرار.
 */
export type RecordKind = 'attendance' | 'checkout';

export const recordKind = (status: AttendanceStatus | string | undefined): RecordKind =>
  status === 'no_checkout' ? 'checkout' : 'attendance';

/** نص سجل الانصراف التلقائي اليومي */
export const AUTO_DEPARTURE_REASON = 'انصراف تلقائي معتمد بنهاية الدوام';

/** سجل أنشأه الانصراف التلقائي ولم يُعدَّل: حضور منتظم بلا تأخير */
export const isAutoDepartureRecord = (r: MorningAttendanceRecord) =>
  r.status === 'on_time' && (r.delayMinutes || 0) === 0 && r.reasonDetails === AUTO_DEPARTURE_REASON;

/** سجل "انصراف تلقائي" عادي: حضور منتظم بلا تأخير */
const isPlainOnTime = (r: MorningAttendanceRecord) => r.status === 'on_time' && (r.delayMinutes || 0) === 0;

/**
 * دمج سجلين من نفس النوع لنفس الموظف في نفس اليوم في سجل واحد بمعرّف السجل الأقدم:
 * - الانصراف التلقائي (حضور منتظم) لا يلغي تأخيراً أو غياباً مسجلاً، بل يضيف وقت الانصراف فقط.
 * - غير ذلك: التسجيل الأحدث هو المعتمد.
 */
export const mergeSameDayRecords = (
  existing: MorningAttendanceRecord,
  incoming: MorningAttendanceRecord
): MorningAttendanceRecord => {
  if (isPlainOnTime(incoming) && !isPlainOnTime(existing)) {
    return {
      ...existing,
      departureTime: incoming.departureTime || existing.departureTime,
    };
  }
  return {
    ...existing,
    ...incoming,
    id: existing.id,
    departureTime: incoming.departureTime || existing.departureTime,
  };
};

/** هل يوجد سجل من نفس النوع لنفس الموظف في نفس اليوم؟ */
export const findSameDayRecord = (
  records: MorningAttendanceRecord[],
  date: string,
  employeeId: string,
  status: AttendanceStatus | string
): MorningAttendanceRecord | undefined => {
  const kind = recordKind(status);
  return records.find(r => r && r.date === date && r.employeeId === employeeId && recordKind(r.status) === kind);
};

/** ترتيب السجلات من الأقدم تسجيلاً إلى الأحدث (المعرّف يحوي وقت الإنشاء) */
const byCreation = (a: MorningAttendanceRecord, b: MorningAttendanceRecord) => {
  const ta = Number(String(a.id).split('-')[1]) || 0;
  const tb = Number(String(b.id).split('-')[1]) || 0;
  return ta - tb;
};

/** دمج مجموعة سجلات مكررة في سجل واحد بنفس القاعدة */
export const mergeDuplicateGroup = (group: MorningAttendanceRecord[]): MorningAttendanceRecord => {
  const sorted = [...group].sort(byCreation);
  return sorted.slice(1).reduce((acc, r) => mergeSameDayRecords(acc, r), sorted[0]);
};

/** مجموعات السجلات المكررة: أكثر من سجل من نفس النوع لنفس الموظف في نفس اليوم */
export const findDuplicateGroups = (records: MorningAttendanceRecord[]): MorningAttendanceRecord[][] => {
  const map = new Map<string, MorningAttendanceRecord[]>();
  for (const r of records) {
    if (!r || !r.employeeId || !r.date) continue;
    const k = `${r.date}|${r.employeeId}|${recordKind(r.status)}`;
    const list = map.get(k);
    if (list) list.push(r);
    else map.set(k, [r]);
  }
  return [...map.values()]
    .filter(g => g.length > 1)
    .map(g => [...g].sort(byCreation))
    .sort((a, b) => (a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : 0));
};
