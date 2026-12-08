import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { Employee } from '../types';

/** ترتيب الموظفين أبجدياً بالاسم (عربي) */
export const sortEmployeesByName = <T extends { name: string }>(list: T[]): T[] =>
  [...list].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));

interface EmployeeSearchSelectProps {
  employees: Employee[];
  value: string;
  onChange: (employeeId: string) => void;
  className?: string;
}

/**
 * قائمة اختيار موظف مرتبة أبجدياً مع خانة بحث بالاسم.
 * الكتابة في خانة البحث تصفّي القائمة، ويُختار أول موظف مطابق تلقائياً.
 */
export const EmployeeSearchSelect: React.FC<EmployeeSearchSelectProps> = ({ employees, value, onChange, className }) => {
  const [query, setQuery] = useState('');
  const sorted = useMemo(() => sortEmployeesByName(employees), [employees]);
  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () => (q ? sorted.filter(e => (e.name || '').toLowerCase().includes(q) || (e.subject || '').toLowerCase().includes(q)) : sorted),
    [sorted, q]
  );
  // الموظف المختار يبقى ظاهراً في القائمة حتى لو لم يطابق البحث
  const selected = sorted.find(e => e.id === value);
  const options = selected && !filtered.some(e => e.id === selected.id) && !q ? [selected, ...filtered] : filtered;

  const handleSearch = (text: string) => {
    setQuery(text);
    const t = text.trim().toLowerCase();
    if (!t) return;
    const matches = sorted.filter(e => (e.name || '').toLowerCase().includes(t) || (e.subject || '').toLowerCase().includes(t));
    if (matches.length > 0 && !matches.some(e => e.id === value)) onChange(matches[0].id);
  };

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={e => handleSearch(e.target.value)}
          placeholder="ابحث باسم الموظف أو التخصص..."
          className="w-full pr-9 pl-9 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 rounded-md"
            aria-label="مسح البحث"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className={className || 'w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900'}
      >
        {options.length === 0 ? (
          <option value={value} disabled>لا يوجد موظف بهذا الاسم</option>
        ) : (
          options.map(emp => (
            <option key={emp.id} value={emp.id}>{emp.name} ({emp.subject})</option>
          ))
        )}
      </select>
      {q && (
        <p className="text-[10.5px] text-slate-500">
          {filtered.length > 0 ? `${filtered.length} نتيجة مطابقة` : 'لا توجد نتائج، جرّب جزءاً آخر من الاسم'}
        </p>
      )}
    </div>
  );
};
