import React, { useState } from 'react';
import { getDateMode } from '../lib/dateMode';

/**
 * حقل إدخال تاريخ يتيح الاختيار بين الهجري (أم القرى) والميلادي.
 * القيمة المحفوظة تبقى دائماً بالصيغة الميلادية YYYY-MM-DD كما كانت،
 * فلا تتأثر البيانات المخزنة ولا التقارير.
 */

export const HIJRI_MONTHS = [
  'محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'
];

let hijriFormatter: Intl.DateTimeFormat | null = null;
const getHijriFormatter = () => {
  if (!hijriFormatter) {
    hijriFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric', month: 'numeric', day: 'numeric'
    });
  }
  return hijriFormatter;
};

export interface HijriParts { y: number; m: number; d: number }

export const toHijriParts = (date: Date): HijriParts | null => {
  try {
    const parts = getHijriFormatter().formatToParts(date);
    const y = parseInt(parts.find(p => p.type === 'year')?.value || '', 10);
    const m = parseInt(parts.find(p => p.type === 'month')?.value || '', 10);
    const d = parseInt(parts.find(p => p.type === 'day')?.value || '', 10);
    if (!y || !m || !d) return null;
    return { y, m, d };
  } catch {
    return null;
  }
};

const ymdToDate = (ymd: string): Date | null => {
  const [y, m, d] = (ymd || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 12, 0, 0);
};

const dateToYmd = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** تحويل تاريخ هجري (أم القرى) إلى ميلادي. يعيد null إذا لم يكن اليوم موجوداً في ذلك الشهر. */
export const hijriToDate = (y: number, m: number, d: number): Date | null => {
  // مرجع: 1 محرم 1448 هـ ≈ 16 يونيو 2026 م، ثم تقدير تقريبي وبحث قريب للتطابق الدقيق
  const approxDays = Math.round(((y - 1448) * 12 + (m - 1)) * 29.530588 + (d - 1));
  const base = new Date(2026, 5, 16, 12, 0, 0);
  base.setDate(base.getDate() + approxDays);
  for (let off = 0; off <= 20; off++) {
    for (const sign of off === 0 ? [1] : [1, -1]) {
      const c = new Date(base);
      c.setDate(c.getDate() + sign * off);
      const p = toHijriParts(c);
      if (p && p.y === y && p.m === m && p.d === d) return c;
    }
  }
  return null;
};

export const hijriMonthLength = (y: number, m: number): number => (hijriToDate(y, m, 30) ? 30 : 29);

const formatGregorian = (d: Date) =>
  `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')} م`;
const formatHijri = (p: HijriParts) =>
  `${p.d} ${HIJRI_MONTHS[p.m - 1]} ${p.y} هـ`;

interface DualDateInputProps {
  value: string; // YYYY-MM-DD (ميلادي)
  onChange: (value: string) => void;
  required?: boolean;
  /** نسخة مختصرة للشريط العلوي */
  compact?: boolean;
  /** تحديد التقويم من الخارج (مثلاً حقلا «من» و«إلى» يتبعان مفتاحاً واحداً) */
  calendar?: 'hijri' | 'gregorian';
  hideToggle?: boolean;
  hideEquivalent?: boolean;
}

export const DualDateInput: React.FC<DualDateInputProps> = ({ value, onChange, required, compact, calendar: calendarProp, hideToggle, hideEquivalent }) => {
  const [calendarState, setCalendar] = useState<'hijri' | 'gregorian'>(() =>
    getDateMode() === 'hijri' ? 'hijri' : 'gregorian'
  );
  const calendar = calendarProp ?? calendarState;

  const current = ymdToDate(value) || new Date();
  const hijri = toHijriParts(current);
  const todayHijriYear = toHijriParts(new Date())?.y || 1448;
  const years = Array.from({ length: 5 }, (_, i) => todayHijriYear - 3 + i);
  if (hijri && !years.includes(hijri.y)) years.push(hijri.y);
  years.sort((a, b) => a - b);

  const setHijri = (y: number, m: number, d: number) => {
    const maxDay = hijriMonthLength(y, m);
    const dt = hijriToDate(y, m, Math.min(d, maxDay));
    if (dt) onChange(dateToYmd(dt));
  };

  const selectCls = compact
    ? 'bg-transparent font-bold text-emerald-800 focus:outline-none cursor-pointer'
    : 'p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold min-w-0';

  const toggle = (
    <div className={`inline-flex shrink-0 rounded-lg border border-slate-200 overflow-hidden ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
      {(['hijri', 'gregorian'] as const).map(c => (
        <button
          key={c}
          type="button"
          onClick={() => setCalendar(c)}
          className={`px-2 py-0.5 font-bold transition-colors ${
            calendar === c ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-emerald-50'
          }`}
        >
          {c === 'hijri' ? 'هجري' : 'ميلادي'}
        </button>
      ))}
    </div>
  );

  const inputs = calendar === 'hijri' && hijri ? (
    <div className={`flex items-center ${compact ? 'gap-1' : 'gap-1.5'}`}>
      <select
        value={hijri.d}
        onChange={e => setHijri(hijri.y, hijri.m, Number(e.target.value))}
        className={selectCls}
        aria-label="اليوم الهجري"
      >
        {Array.from({ length: hijriMonthLength(hijri.y, hijri.m) }, (_, i) => i + 1).map(d => (
          <option key={d} value={d}>{d}</option>
        ))}
      </select>
      <select
        value={hijri.m}
        onChange={e => setHijri(hijri.y, Number(e.target.value), hijri.d)}
        className={`${selectCls} ${compact ? '' : 'flex-1'}`}
        aria-label="الشهر الهجري"
      >
        {HIJRI_MONTHS.map((name, i) => (
          <option key={i + 1} value={i + 1}>{name}</option>
        ))}
      </select>
      <select
        value={hijri.y}
        onChange={e => setHijri(Number(e.target.value), hijri.m, hijri.d)}
        className={selectCls}
        aria-label="السنة الهجرية"
      >
        {years.map(y => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </div>
  ) : (
    <input
      type="date"
      required={required}
      value={value}
      onChange={e => onChange(e.target.value)}
      className={compact ? 'bg-transparent font-bold text-emerald-800 focus:outline-none' : 'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold'}
    />
  );

  const equivalent = hideEquivalent ? '' : calendar === 'hijri'
    ? formatGregorian(current)
    : (hijri ? formatHijri(hijri) : '');

  if (compact) {
    return (
      <div className="flex items-center gap-1.5 flex-wrap">
        {!hideToggle && toggle}
        {inputs}
        {equivalent && <span className="text-[10px] text-slate-500 font-medium">({equivalent})</span>}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {!hideToggle && toggle}
      {inputs}
      {equivalent && (
        <span className="block text-[10px] text-slate-500 font-medium">الموافق: {equivalent}</span>
      )}
    </div>
  );
};
