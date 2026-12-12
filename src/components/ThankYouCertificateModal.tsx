import React, { useEffect, useMemo, useState } from 'react';
import { Award, Printer, X, MessageSquare, Minus, Plus } from 'lucide-react';
import { Employee, SchoolSettings, IssuedCertificate } from '../types';
import { useSharedState } from '../hooks/useSharedState';
import { auth } from '../lib/firebase';
import { ROLE_LABELS, getHijriDateNumeric, getGregorianDateNumeric } from '../utils/helpers';
import { openStyledPrintWindow } from '../utils/printService';

interface ThankYouCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  settings?: SchoolSettings;
  defaultEmployeeId?: string;
}

type Gender = 'm' | 'f';
type CertificateDesign = 'green_gold' | 'classic';

const DESIGN_LABELS: Record<CertificateDesign, string> = {
  green_gold: 'أخضر وذهبي',
  classic: 'كلاسيكي',
};

const isFemaleRole = (role: string) => role.endsWith('_f');

/** صيغ جاهزة لسبب الشكر، بالمذكر والمؤنث */
const REASON_PRESETS: { label: string; text: Record<Gender, string> }[] = [
  {
    label: 'التميز في العمل',
    text: {
      m: 'تميّزه في أداء عمله، وإخلاصه وتفانيه في القيام بمهامه على أكمل وجه',
      f: 'تميّزها في أداء عملها، وإخلاصها وتفانيها في القيام بمهامها على أكمل وجه',
    },
  },
  {
    label: 'الانضباط في الدوام',
    text: {
      m: 'انضباطه والتزامه بمواعيد الدوام الرسمي، وحرصه على الحضور المبكر',
      f: 'انضباطها والتزامها بمواعيد الدوام الرسمي، وحرصها على الحضور المبكر',
    },
  },
  {
    label: 'جهود متميزة',
    text: {
      m: 'جهوده المتميزة وإسهاماته الفاعلة في خدمة المدرسة وتحقيق أهدافها',
      f: 'جهودها المتميزة وإسهاماتها الفاعلة في خدمة المدرسة وتحقيق أهدافها',
    },
  },
  {
    label: 'نشاط أو مناسبة',
    text: {
      m: 'مشاركته المتميزة وجهوده المبذولة في إنجاح النشاط المدرسي',
      f: 'مشاركتها المتميزة وجهودها المبذولة في إنجاح النشاط المدرسي',
    },
  },
];

const newReference = () => `ش-ت/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`;
const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const ThankYouCertificateModal: React.FC<ThankYouCertificateModalProps> = ({
  isOpen,
  onClose,
  employees,
  settings,
  defaultEmployeeId,
}) => {
  const activeEmployees = useMemo(() => employees.filter(e => e.status !== 'inactive'), [employees]);

  const [employeeId, setEmployeeId] = useState<string>(defaultEmployeeId || activeEmployees[0]?.id || '');
  const employee = useMemo(() => employees.find(e => e.id === employeeId), [employees, employeeId]);

  const [gender, setGender] = useState<Gender>('m');
  const [presetIndex, setPresetIndex] = useState<number>(0);
  const [reason, setReason] = useState<string>(REASON_PRESETS[0].text.m);
  const [referenceNumber, setReferenceNumber] = useState(newReference);
  const [issueDate, setIssueDate] = useState(todayISO);
  const [fontScale, setFontScale] = useState(1);
  const [design, setDesign] = useState<CertificateDesign>(() => {
    try {
      const saved = localStorage.getItem('school_certificate_design');
      return saved === 'classic' ? 'classic' : 'green_gold';
    } catch { return 'green_gold'; }
  });
  const chooseDesign = (d: CertificateDesign) => {
    setDesign(d);
    try { localStorage.setItem('school_certificate_design', d); } catch { /* ignore */ }
  };
  // حجم الخط في التصميم الأخضر والذهبي يتناسب مع عرض الشهادة (نفس الشكل في المعاينة والطباعة)
  const cq = (v: number) => `${(v * fontScale).toFixed(3)}cqw`;
  const greenGoldBgUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/certificate-bg-green-gold.png`;

  // سجل شهادات الشكر الصادرة (وثيقة مستقلة؛ لا تمس الخطابات ولا أي بيانات أخرى)
  const [, setIssuedCertificates] = useSharedState<IssuedCertificate[]>('issuedCertificates', () => []);

  // عند كل فتح: اختيار الموظف المطلوب وتجهيز رقم جديد
  useEffect(() => {
    if (!isOpen) return;
    if (defaultEmployeeId) setEmployeeId(defaultEmployeeId);
    setReferenceNumber(newReference());
    setIssueDate(todayISO());
  }, [isOpen, defaultEmployeeId]);

  // ضبط صيغة المخاطبة تلقائياً حسب الوظيفة (معلمة / إدارية = مؤنث)
  useEffect(() => {
    if (!employee) return;
    const g: Gender = isFemaleRole(employee.role) ? 'f' : 'm';
    setGender(g);
    if (presetIndex >= 0) setReason(REASON_PRESETS[presetIndex].text[g]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee?.id]);

  if (!isOpen) return null;

  const schoolName = settings?.schoolName || 'المدرسة';
  const principalName = settings?.principalName || '';
  const honorific = gender === 'f' ? 'الأستاذة' : 'الأستاذ';
  const roleLabel = employee ? (ROLE_LABELS[employee.role] || '') : '';
  const subject = employee?.subject?.trim();
  const roleLine = [roleLabel, subject && subject !== roleLabel ? subject : ''].filter(Boolean).join(' - ');
  const blessing = gender === 'f'
    ? 'سائلين الله لها دوام التوفيق والسداد'
    : 'سائلين الله له دوام التوفيق والسداد';

  const chooseGender = (g: Gender) => {
    setGender(g);
    if (presetIndex >= 0) setReason(REASON_PRESETS[presetIndex].text[g]);
  };

  const choosePreset = (i: number) => {
    setPresetIndex(i);
    setReason(REASON_PRESETS[i].text[gender]);
  };

  const recordCertificate = (channel: IssuedCertificate['channel']) => {
    if (!employee) return;
    const entry: IssuedCertificate = {
      id: `cert-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: employee.id,
      employeeName: employee.name,
      referenceNumber: referenceNumber.trim(),
      issueDate,
      reason: reason.trim(),
      channel,
      issuedAt: new Date().toISOString(),
      issuedBy: auth.currentUser?.email || undefined,
    };
    setIssuedCertificates(prev => {
      const list = Array.isArray(prev) ? prev : [];
      // نفس الشهادة (نفس الموظف والرقم والتاريخ) تُسجَّل مرة واحدة حتى لو طُبعت أكثر من مرة
      const key = `${entry.employeeId}|${entry.referenceNumber}|${entry.issueDate}`;
      if (list.some(c => `${c.employeeId}|${(c.referenceNumber || '').trim()}|${c.issueDate}` === key)) return list;
      return [entry, ...list];
    });
  };

  const handlePrint = () => {
    if (!employee || !reason.trim()) return;
    const el = document.getElementById('thank-you-certificate-sheet');
    if (!el) return;
    recordCertificate('print');
    const win = openStyledPrintWindow({
      title: `شهادة شكر وتقدير - ${employee.name}`,
      bodyHtml: el.outerHTML,
      rootFontSizePx: 16 * fontScale,
      pageCss: design === 'green_gold' ? `
        @page { size: A4 landscape; margin: 0; }
        html, body { margin: 0 !important; padding: 0 !important; }
        #thank-you-certificate-sheet {
          width: 297mm !important;
          height: 210mm !important;
          aspect-ratio: auto !important;
          max-width: none !important;
          box-shadow: none !important;
          border-radius: 0 !important;
          zoom: 1 !important;
          page-break-inside: avoid;
        }
      ` : `
        @page { size: A4 landscape; margin: 0.8cm; }
        body { padding: 0 !important; }
        #thank-you-certificate-sheet {
          aspect-ratio: auto !important;
          width: 100% !important;
          height: auto !important;
          min-height: 18.6cm !important;
          max-width: none !important;
          box-shadow: none !important;
          border-radius: 0 !important;
          zoom: 1 !important;
        }
      `,
      width: 1100,
      height: 800,
    });
    if (!win) alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) للطباعة.');
  };

  const handleWhatsApp = () => {
    if (!employee || !reason.trim()) return;
    recordCertificate('whatsapp');
    const text =
`*شهادة شكر وتقدير*
${schoolName}

تتقدم إدارة المدرسة بخالص الشكر والتقدير إلى ${honorific}/ ${employee.name}${roleLine ? ` (${roleLine})` : ''}
وذلك نظير ${reason.trim()}.
${blessing}.

${principalName ? `*مدير/ة المدرسة:* ${principalName}` : 'إدارة المدرسة'}`;
    const phone = (employee.phone || '').replace(/[^0-9]/g, '');
    let formatted = phone;
    if (formatted.startsWith('05')) formatted = '966' + formatted.substring(1);
    else if (formatted.startsWith('5')) formatted = '966' + formatted;
    const url = formatted
      ? `https://api.whatsapp.com/send?phone=${formatted}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const canIssue = !!employee && !!reason.trim();

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-5xl max-h-[95vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">

        {/* Header */}
        <div className="p-4 bg-gradient-to-l from-emerald-800 to-emerald-950 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500 flex items-center justify-center shadow-lg">
              <Award className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black">شهادة شكر وتقدير</h2>
              <p className="text-[11px] text-emerald-100">اختر الموظف وسبب الشكر، ثم اطبع الشهادة أو أرسلها</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-white/10 transition-colors" title="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
          <div className="md:col-span-2">
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الموظف</label>
            <select
              value={employeeId}
              onChange={e => setEmployeeId(e.target.value)}
              className="w-full p-2 border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-xl"
            >
              {activeEmployees.map(e => (
                <option key={e.id} value={e.id}>{e.name} — {ROLE_LABELS[e.role] || ''}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الرقم</label>
            <input
              value={referenceNumber}
              onChange={e => setReferenceNumber(e.target.value)}
              className="w-full p-2 border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-xl font-mono"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">التاريخ</label>
            <input
              type="date"
              value={issueDate}
              onChange={e => setIssueDate(e.target.value)}
              className="w-full p-2 border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-xl"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center gap-2">
            <span className="font-bold text-slate-700 dark:text-slate-300">المخاطبة:</span>
            {(['m', 'f'] as Gender[]).map(g => (
              <button
                key={g}
                type="button"
                onClick={() => chooseGender(g)}
                className={`px-3 py-1 rounded-full border font-bold transition-colors ${
                  gender === g
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {g === 'm' ? 'الأستاذ' : 'الأستاذة'}
              </button>
            ))}
            <span className="mx-2 h-4 w-px bg-slate-300" />
            <span className="font-bold text-slate-700 dark:text-slate-300">التصميم:</span>
            {(Object.keys(DESIGN_LABELS) as CertificateDesign[]).map(d => (
              <button
                key={d}
                type="button"
                onClick={() => chooseDesign(d)}
                className={`px-3 py-1 rounded-full border font-bold transition-colors ${
                  design === d
                    ? 'bg-emerald-800 border-emerald-800 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {DESIGN_LABELS[d]}
              </button>
            ))}
            <span className="mx-2 h-4 w-px bg-slate-300" />
            <span className="font-bold text-slate-700 dark:text-slate-300">سبب الشكر:</span>
            {REASON_PRESETS.map((p, i) => (
              <button
                key={p.label}
                type="button"
                onClick={() => choosePreset(i)}
                className={`px-3 py-1 rounded-full border font-bold transition-colors ${
                  presetIndex === i
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="md:col-span-4">
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نص سبب الشكر (يمكنك تعديله)</label>
            <textarea
              value={reason}
              onChange={e => { setReason(e.target.value); setPresetIndex(-1); }}
              rows={2}
              className="w-full p-2 border border-slate-300 dark:border-slate-700 dark:bg-slate-800 rounded-xl leading-relaxed"
              placeholder="مثال: جهوده المتميزة في تنظيم الحفل الختامي"
            />
            {!principalName && (
              <p className="mt-1 text-[11px] text-amber-700">
                لم يُحدَّد اسم المدير بعد. أضفه وأضف صورة التوقيع من الإعدادات ليظهرا في الشهادة.
              </p>
            )}
          </div>
        </div>

        {/* Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-100/70 dark:bg-slate-950 flex items-start justify-center">
          {design === 'green_gold' ? (
          <div
            id="thank-you-certificate-sheet"
            className="w-full max-w-4xl shrink-0 self-start bg-white text-slate-900 shadow-xl relative overflow-hidden"
            style={{ aspectRatio: '297 / 210', containerType: 'inline-size' } as React.CSSProperties}
          >
            <img
              src={greenGoldBgUrl}
              alt=""
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill' }}
            />

            {/* الرقم والتاريخ: أعلى اليسار (منطقة خالية من الزخرفة) */}
            <div style={{ position: 'absolute', top: '5.5%', left: '5%', textAlign: 'left', fontSize: cq(1.15), lineHeight: 1.75, fontWeight: 700, color: '#334155' }}>
              <p>الرقم: <span className="font-mono">{referenceNumber}</span></p>
              <p>التاريخ: <span className="font-mono">{getHijriDateNumeric(issueDate)} هـ</span></p>
              <p>الموافق: <span className="font-mono">{getGregorianDateNumeric(issueDate)} م</span></p>
            </div>

            {/* الشعار والجهة: في الوسط أعلى الشهادة */}
            <div style={{ position: 'absolute', top: '4.5%', left: '30%', right: '30%', textAlign: 'center' }}>
              {settings?.logoUrl ? (
                <img src={settings.logoUrl} alt="الشعار" style={{ height: cq(6.5), margin: '0 auto', objectFit: 'contain' }} />
              ) : null}
              <p style={{ fontSize: cq(1.1), fontWeight: 700, color: '#475569', marginTop: cq(0.4) }}>المملكة العربية السعودية • وزارة التعليم</p>
              <p style={{ fontSize: cq(1.3), fontWeight: 900, color: '#17443F' }}>{schoolName}</p>
            </div>

            {/* العنوان والنص */}
            <div style={{ position: 'absolute', top: '30%', left: '12%', right: '12%', bottom: '25%', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: cq(1) }}>
              <h1 style={{ fontSize: cq(4.4), fontWeight: 900, color: '#17443F', lineHeight: 1.2 }}>شهادة شكر وتقدير</h1>
              <div style={{ width: cq(14), height: cq(0.35), borderRadius: 999, background: 'linear-gradient(90deg, #B8892E, #EFD27A, #B8892E)' }} />
              <p style={{ fontSize: cq(1.6), fontWeight: 700, color: '#334155', marginTop: cq(0.8) }}>
                تتقدم إدارة {schoolName} بخالص الشكر والتقدير إلى
              </p>
              <p style={{ fontSize: cq(3), fontWeight: 900, color: '#0f172a', lineHeight: 1.3 }}>
                {honorific}/ {employee?.name || '....................................'}
              </p>
              {roleLine && <p style={{ fontSize: cq(1.4), fontWeight: 700, color: '#A67C2E' }}>{roleLine}</p>}
              <p style={{ fontSize: cq(1.6), fontWeight: 700, color: '#334155', lineHeight: 1.9 }}>
                وذلك نظير {reason.trim() || '....................................'}،
                <br />
                {blessing}.
              </p>
            </div>

            {/* الختم: أسفل الوسط */}
            <div style={{ position: 'absolute', bottom: '6%', left: '50%', transform: 'translateX(-50%)', width: cq(8), height: cq(8), border: `${cq(0.15)} dashed #cbd5e1`, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: cq(0.9), color: '#94a3b8', fontWeight: 700 }}>
              الختم الرسمي
            </div>

            {/* توقيع المدير: أسفل اليمين (منطقة خالية من الزخرفة) */}
            <div style={{ position: 'absolute', bottom: '6%', right: '8%', width: '22%', textAlign: 'center', fontSize: cq(1.2), fontWeight: 700, color: '#334155' }}>
              <p>مدير/ة المدرسة</p>
              <div style={{ height: cq(5), display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {settings?.principalSignatureUrl ? (
                  <img src={settings.principalSignatureUrl} alt="التوقيع" style={{ maxHeight: cq(5), maxWidth: '100%', objectFit: 'contain' }} />
                ) : (
                  <span style={{ color: '#94a3b8' }}>.............................</span>
                )}
              </div>
              <p style={{ fontSize: cq(1.35), fontWeight: 900, color: '#0f172a' }}>{principalName || '.............................'}</p>
            </div>
          </div>
          ) : (
          <div
            id="thank-you-certificate-sheet"
            className="w-full max-w-4xl shrink-0 self-start bg-white text-slate-900 shadow-xl rounded-xl relative flex flex-col"
            style={{ aspectRatio: '297 / 210', padding: '14px', zoom: fontScale }}
          >
            {/* Double frame */}
            <div className="flex-1 w-full flex flex-col border-[5px] border-double border-emerald-800 rounded-lg p-2">
              <div className="flex-1 w-full border-2 border-amber-500 rounded-md px-8 py-5 flex flex-col">

                {/* Official header */}
                <div className="flex justify-between items-start text-[11px] font-bold text-slate-700">
                  <div className="space-y-0.5">
                    <p>المملكة العربية السعودية</p>
                    <p>وزارة التعليم</p>
                    <p className="font-black text-slate-900">{schoolName}</p>
                  </div>
                  <div className="text-center">
                    {settings?.logoUrl ? (
                      <img src={settings.logoUrl} alt="الشعار" className="h-16 mx-auto object-contain" />
                    ) : (
                      <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-full" />
                    )}
                  </div>
                  <div className="space-y-0.5 text-left">
                    <p>الرقم: <span className="font-mono">{referenceNumber}</span></p>
                    <p>التاريخ: <span className="font-mono">{getHijriDateNumeric(issueDate)} هـ</span></p>
                    <p>الموافق: <span className="font-mono">{getGregorianDateNumeric(issueDate)} م</span></p>
                  </div>
                </div>

                {/* Title */}
                <div className="text-center mt-3">
                  <h1 className="text-4xl font-black text-emerald-800 tracking-wide">شهادة شكر وتقدير</h1>
                  <div className="mx-auto mt-2 h-1 w-40 rounded-full bg-amber-500" />
                </div>

                {/* Body */}
                <div className="flex-1 flex flex-col justify-center text-center space-y-3 px-6 py-4">
                  <p className="text-base font-bold text-slate-700">
                    تتقدم إدارة {schoolName} بخالص الشكر والتقدير إلى
                  </p>
                  <p className="text-3xl font-black text-slate-900">
                    {honorific}/ {employee?.name || '....................................'}
                  </p>
                  {roleLine && <p className="text-sm font-bold text-emerald-800">{roleLine}</p>}
                  <p className="text-base font-bold text-slate-700 leading-loose">
                    وذلك نظير {reason.trim() || '....................................'}،
                    <br />
                    {blessing}.
                  </p>
                </div>

                {/* Signatures */}
                <div className="flex justify-between items-end text-center text-xs font-bold text-slate-700">
                  <div className="w-44">
                    <div className="h-20 w-20 mx-auto border-2 border-dashed border-slate-300 rounded-full flex items-center justify-center text-[10px] text-slate-400">
                      الختم الرسمي
                    </div>
                  </div>
                  <div className="w-56">
                    <p>مدير/ة المدرسة</p>
                    <div className="h-14 flex items-center justify-center">
                      {settings?.principalSignatureUrl ? (
                        <img src={settings.principalSignatureUrl} alt="التوقيع" className="max-h-14 max-w-full object-contain" />
                      ) : (
                        <span className="text-slate-400">.............................</span>
                      )}
                    </div>
                    <p className="font-black text-slate-900 text-sm">{principalName || '.............................'}</p>
                  </div>
                </div>

              </div>
            </div>
          </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-slate-600 dark:text-slate-300">حجم الخط:</span>
            <button
              type="button"
              onClick={() => setFontScale(s => Math.max(0.8, +(s - 0.05).toFixed(2)))}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
              title="تصغير"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="tabular-nums w-10 text-center">{Math.round(fontScale * 100)}%</span>
            <button
              type="button"
              onClick={() => setFontScale(s => Math.min(1.2, +(s + 0.05).toFixed(2)))}
              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
              title="تكبير"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleWhatsApp}
              disabled={!canIssue}
              className="disabled:opacity-40 flex items-center gap-1.5 px-4 py-2 bg-white border border-emerald-600 text-emerald-700 rounded-xl font-black"
            >
              <MessageSquare className="w-4 h-4" />
              <span>إرسال واتساب</span>
            </button>
            <button
              onClick={handlePrint}
              disabled={!canIssue}
              className="disabled:opacity-40 flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black shadow-md"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة الشهادة</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
