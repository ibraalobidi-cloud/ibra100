import React, { useState, useMemo } from 'react';
import { 
  Printer, Copy, Check, MessageSquare, AlertTriangle, AlertCircle, 
  X, FileText, Calendar, Clock, ShieldCheck, Share2, Edit3, Send
} from 'lucide-react';
import { Employee, SchoolSettings, MorningAttendanceRecord, IssuedNotice } from '../types';
import { useSharedState } from '../hooks/useSharedState';
import { getDeductedRecordIds } from '../utils/lateness';
import { auth } from '../lib/firebase';
import { formatMinutes, getDualDateString, getHijriDateNumeric, getGregorianDateNumeric, ROLE_LABELS } from '../utils/helpers';

interface FormalNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: Employee[];
  attendanceRecords: MorningAttendanceRecord[];
  settings: SchoolSettings;
  defaultEmployeeId?: string;
  defaultNoticeType?: 'warning' | 'deduction' | 'general' | 'no_checkout';
  defaultRecordDate?: string;
  selectedMonth?: string;
  /** فترة مخصصة من التقارير (YYYY-MM-DD)؛ إن وُجدت تُستخدم بدل الشهر */
  periodFrom?: string;
  periodTo?: string;
  defaultPeriod?: 'month' | 'all'; // 'all' عند إصدار خطاب على التأخير التراكمي
}

export const FormalNoticeModal: React.FC<FormalNoticeModalProps> = ({
  isOpen,
  onClose,
  employees,
  attendanceRecords,
  settings,
  defaultEmployeeId,
  defaultNoticeType,
  defaultRecordDate,
  selectedMonth: selectedMonthProp,
  periodFrom,
  periodTo,
  defaultPeriod
}) => {
  const hasRange = !!(periodFrom && periodTo);
  // «selectedMonth» هنا يعني: هل توجد فترة محددة (شهر أو من - إلى)
  const selectedMonth = hasRange ? `${periodFrom}_${periodTo}` : selectedMonthProp;
  const inPeriod = (date: string) =>
    hasRange ? (date >= periodFrom! && date <= periodTo!) : (selectedMonthProp ? date.startsWith(selectedMonthProp) : true);
  const periodName = hasRange
    ? `الفترة من ${getDualDateString(periodFrom!)} إلى ${getDualDateString(periodTo!)}`
    : `شهر ${selectedMonthProp}`;
  // Helper for unrecorded checkouts
  const isRecordNoCheckout = (r: MorningAttendanceRecord) => {
    if (r.status === 'no_checkout' || (r as any).hasNoCheckout) return true;
    if (r.status !== 'absent' && (!r.departureTime || r.departureTime.trim() === '')) {
      return true;
    }
    return false;
  };

  // Pre-select employee
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(() => {
    if (defaultEmployeeId) return defaultEmployeeId;
    if (defaultNoticeType === 'no_checkout') {
      const firstNoCheckout = employees.find(emp => {
        return attendanceRecords.some(r => r.employeeId === emp.id && isRecordNoCheckout(r));
      });
      if (firstNoCheckout) return firstNoCheckout.id;
    }
    // or select first employee who has >= 180 mins delay
    const firstWarning = employees.find(emp => {
      const lateMins = attendanceRecords
        .filter(r => r.employeeId === emp.id)
        .reduce((sum, r) => sum + r.delayMinutes, 0);
      return lateMins >= 180;
    });
    return firstWarning?.id || employees[0]?.id || '';
  });

  const selectedEmployee = useMemo(() => {
    return employees.find(e => e.id === selectedEmployeeId);
  }, [employees, selectedEmployeeId]);

  // Employee delays in selected month or all
  const [periodFilter, setPeriodFilter] = useState<'month' | 'all'>(selectedMonth ? 'month' : 'all');

  // عند كل فتح للنافذة: اعتماد الفترة المطلوبة (كامل السجل للتأخير التراكمي، أو الشهر المختار)
  React.useEffect(() => {
    if (isOpen) {
      setPeriodFilter(defaultPeriod ?? (selectedMonth ? 'month' : 'all'));
    }
  }, [isOpen, defaultPeriod, selectedMonth]);

  // Specific violation date if issued for a single day
  const [specificDate, setSpecificDate] = useState<string | undefined>(defaultRecordDate);

  // سجل الخطابات الصادرة: يُحفظ عند الطباعة أو الإرسال عبر واتساب
  const [issuedNotices, setIssuedNotices] = useSharedState<IssuedNotice[]>('issuedNotices', () => []);

  const [referenceNumber, setReferenceNumber] = useState(() => {
    const prefix = defaultNoticeType === 'no_checkout' ? 'ل-ن-ص' : 'ل-ن';
    return `${prefix}/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`;
  });
  const [issueDate, setIssueDate] = useState(new Date().toISOString().substring(0, 10));

  // أيام التأخير التي سبق حسمها في إشعارات حسم سابقة (لا تُكرَّر في إشعار حسم جديد).
  // الإشعار المفتوح حالياً نفسه لا يُستبعد، حتى تبقى أيامه ظاهرة بعد طباعته أو إعادة طباعته.
  const deductedRecordIds = useMemo(() => {
    const currentKey = `${selectedEmployeeId}|deduction|${referenceNumber.trim()}|${issueDate}`;
    const others = (Array.isArray(issuedNotices) ? issuedNotices : []).filter(
      n => `${n.employeeId}|${n.type}|${(n.referenceNumber || '').trim()}|${n.issueDate}` !== currentKey
    );
    return getDeductedRecordIds(others, attendanceRecords);
  }, [issuedNotices, attendanceRecords, selectedEmployeeId, referenceNumber, issueDate]);

  const allLateRecords = useMemo(() => {
    if (!selectedEmployeeId) return [];
    return attendanceRecords.filter(r => {
      if (r.employeeId !== selectedEmployeeId) return false;
      if (r.delayMinutes <= 0 && r.status !== 'late') return false;
      if (periodFilter === 'month' && selectedMonth) {
        return inPeriod(r.date);
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, selectedEmployeeId, periodFilter, selectedMonth]);

  const undeductedLateRecords = useMemo(
    () => allLateRecords.filter(r => !deductedRecordIds.has(r.id)),
    [allLateRecords, deductedRecordIds]
  );

  // Unrecorded checkout records for selected employee
  const employeeNoCheckoutRecords = useMemo(() => {
    if (!selectedEmployeeId) return [];
    return attendanceRecords.filter(r => {
      if (r.employeeId !== selectedEmployeeId) return false;
      if (!isRecordNoCheckout(r)) return false;
      if (periodFilter === 'month' && selectedMonth) {
        return inPeriod(r.date);
      }
      return true;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [attendanceRecords, selectedEmployeeId, periodFilter, selectedMonth]);

  // Notice Type: 'warning' (3h), 'deduction' (7h), 'no_checkout', 'general'
  const [noticeType, setNoticeType] = useState<'warning' | 'deduction' | 'general' | 'no_checkout'>(() => {
    if (defaultNoticeType) return defaultNoticeType;
    if (undeductedLateRecords.reduce((sum, r) => sum + r.delayMinutes, 0) >= 420) return 'deduction';
    return 'warning';
  });

  // إشعار الحسم يشمل فقط الأيام التي لم يسبق حسمها؛ بقية الخطابات تعرض كل أيام الفترة
  const employeeRecords = noticeType === 'deduction' ? undeductedLateRecords : allLateRecords;
  const excludedDeductedCount = noticeType === 'deduction' ? allLateRecords.length - undeductedLateRecords.length : 0;

  const totalLateMinutes = useMemo(() => {
    return employeeRecords.reduce((sum, r) => sum + r.delayMinutes, 0);
  }, [employeeRecords]);

  // Auto-switch notice type when employee changes if not explicitly set to no_checkout
  const handleEmployeeChange = (empId: string) => {
    setSelectedEmployeeId(empId);
    if (noticeType !== 'no_checkout') {
      // نفس الفترة المستخدمة في أرقام الخطاب (الشهر المختار أو كامل السجل)
      const late = attendanceRecords
        .filter(r => r.employeeId === empId)
        .filter(r => r.delayMinutes > 0 || r.status === 'late')
        .filter(r => !(periodFilter === 'month' && selectedMonth) || inPeriod(r.date))
        .filter(r => !deductedRecordIds.has(r.id))
        .reduce((sum, r) => sum + r.delayMinutes, 0);
      if (late >= 420) {
        setNoticeType('deduction');
      } else {
        setNoticeType('warning');
      }
    }
  };

  // Editable fields
  const [customDirective, setCustomDirective] = useState('');
  const [showTableDetails, setShowTableDetails] = useState(true);


  // حجم خط الخطاب (يُطبَّق على المعاينة والطباعة، ويُحفظ لهذا الجهاز)
  const FONT_SCALES = [
    { value: 0.8, label: 'صغير جداً' },
    { value: 0.88, label: 'صغير' },
    { value: 0.94, label: 'متوسط' },
    { value: 1, label: 'كبير' },
  ];
  const [fontScale, setFontScale] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('school_notice_font_scale'));
      if (FONT_SCALES.some(f => f.value === saved)) return saved;
    } catch {
      // ignore
    }
    return 0.94;
  });
  const changeFontScale = (value: number) => {
    setFontScale(value);
    try {
      localStorage.setItem('school_notice_font_scale', String(value));
    } catch {
      // ignore
    }
  };
  const [copied, setCopied] = useState(false);

  // Sync state if props change
  React.useEffect(() => {
    if (defaultEmployeeId) {
      setSelectedEmployeeId(defaultEmployeeId);
    }
    if (defaultNoticeType) {
      setNoticeType(defaultNoticeType);
      const prefix = defaultNoticeType === 'no_checkout' ? 'ل-ن-ص' : 'ل-ن';
      setReferenceNumber(`${prefix}/${new Date().getFullYear()}/${Math.floor(100 + Math.random() * 900)}`);
    } else if (defaultEmployeeId) {
      const late = attendanceRecords
        .filter(r => r.employeeId === defaultEmployeeId)
        .reduce((sum, r) => sum + r.delayMinutes, 0);
      if (late >= 420) {
        setNoticeType('deduction');
      } else {
        setNoticeType('warning');
      }
    }
    if (defaultRecordDate) {
      setSpecificDate(defaultRecordDate);
    }
  }, [defaultEmployeeId, defaultNoticeType, defaultRecordDate, attendanceRecords]);

  if (!isOpen) return null;

  const hours = Math.floor(totalLateMinutes / 60);
  const minutes = totalLateMinutes % 60;
  const isDeduction = noticeType === 'deduction';
  const isGeneral = noticeType === 'general';
  const isNoCheckout = noticeType === 'no_checkout';

  // منع إصدار خطاب حسم/لفت نظر بأرقام لا تبلغ الحد النظامي في الفترة المختارة
  const thresholdMinutes = isDeduction ? 420 : noticeType === 'warning' ? 180 : 0;
  const isBelowThreshold = thresholdMinutes > 0 && totalLateMinutes < thresholdMinutes;
  const periodLabel = periodFilter === 'month' && selectedMonth ? periodName : 'كامل السجل';
  const canSwitchToWarning = isDeduction && totalLateMinutes >= 180;

  const defaultDirectiveText = isDeduction
    ? 'عليه، نود إحاطتكم بأنه سيتم استكمال الإجراءات النظامية بالرفع بالحسم المباشر من الراتب وفقاً للائحة الانضباط الوظيفي لوزارة التعليم، ونأمل منكم التقيد التام بمواعيد الحضور والانصراف مستقبلاً تفادياً للإجراءات الأشد.'
    : isNoCheckout
    ? 'عليه، يُلفت نظركم إلى وجوب الالتزام التام بتسجيل وتوثيق بصمة الانصراف يومياً في وقتها المحدد وفق خطة الدوام الرسمي، وفي حال وجود عذر طارئ يرجى إشعار إدارة المدرسة خطياً أو عبر القنوات المعتمدة فوراً، تفادياً لتطبيق الإجراءات النظامية المترتبة على ذلك واعتبار الانصراف مبكراً أو غياباً جزئياً.'
    : isGeneral
    ? 'عليه، نأمل منكم الالتزام التام والتقيد بالتعليمات والأنظمة المعتمدة لضمان انتظام سير العملية التعليمية والإدارية بالشكل المطلوب.'
    : 'عليه، يُلفت نظركم إلى وجوب الالتزام التام بمواعيد الدوام الرسمي والحضور المبكر قبل بداية الاصطفاف، تفادياً لتطبيق الإجراءات النظامية المترتبة عند بلوغ 7 ساعات تأخير والمتمثلة في الرفع بالحسم المباشر من الراتب.';

  const finalDirective = customDirective.trim() ? customDirective : defaultDirectiveText;

  // Generate plain text for WhatsApp or Copy
  const generatePlainText = () => {
    const noticeTitle = isDeduction 
      ? 'إشعار حسم لتجاوز ساعات التأخير (7 ساعات)' 
      : isNoCheckout
      ? 'إشعار لفت نظر بشأن عدم تسجيل الانصراف'
      : isGeneral 
      ? 'خطاب لفت نظر إداري' 
      : 'إشعار لفت نظر لتجاوز ساعات التأخير (3 ساعات)';

    const bodyReason = isNoCheckout
      ? `نظراً لعدم قيامكم بتوثيق وإثبات وقت الانصراف في نظام البصمة / سجل الدوام الرسمي${specificDate ? ` بتاريخ (${specificDate})` : ` لعدد (${employeeNoCheckoutRecords.length || 1} مرات)`}${periodFilter === 'month' && selectedMonth ? (hasRange ? ` خلال ${periodName}` : ` لشهر ${selectedMonthProp}`) : ''}، وحيث إن عدم إثبات الانصراف يُعد مخالفة للتعليمات المنظمة لضبط الدوام الرسمي.`
      : !isGeneral 
      ? `نظراً لتجاوزكم الحد المسموح به للتأخير الصباحي وبلوغ مجموع ساعات التأخير التراكمي (${hours} ساعة و ${minutes} دقيقة) موزعة على (${employeeRecords.length}) يوماً${periodFilter === 'month' && selectedMonth ? (hasRange ? ` خلال ${periodName}` : ` لشهر ${selectedMonthProp}`) : ''}.` 
      : 'بشأن انتظام العمل والتقيد بالواجبات الوظيفية المقررة.';

    return `*المملكة العربية السعودية - وزارة التعليم*
*مدرسة: ${settings.schoolName}*
---------------------------------------
*${noticeTitle}*
*رقم القيد:* ${referenceNumber}
*التاريخ:* ${getHijriDateNumeric(issueDate)} هـ (الموافق: ${getGregorianDateNumeric(issueDate)} م)

المكرم الأستاذ / *${selectedEmployee?.name || ''}* المحترم
الوظيفة: ${selectedEmployee ? ROLE_LABELS[selectedEmployee.role] : ''} (${selectedEmployee?.subject || ''})

السلام عليكم ورحمة الله وبركاته،، وبعد:
${bodyReason}

${finalDirective}

*مدير/ة المدرسة:* ${settings.principalName || 'إدارة المدرسة'}`;
  };

  const recordIssuedNotice = (channel: IssuedNotice['channel']) => {
    if (!selectedEmployee) return;
    const key = `${selectedEmployee.id}|${noticeType}|${referenceNumber.trim()}|${issueDate}`;
    setIssuedNotices(prev => {
      const list = Array.isArray(prev) ? prev : [];
      // نفس الخطاب (نفس الموظف والنوع ورقم القيد والتاريخ) لا يُسجَّل مرتين
      if (list.some(n => `${n.employeeId}|${n.type}|${n.referenceNumber.trim()}|${n.issueDate}` === key)) return list;
      const entry: IssuedNotice = {
        id: `notice-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        employeeId: selectedEmployee.id,
        employeeName: selectedEmployee.name,
        type: noticeType,
        referenceNumber: referenceNumber.trim(),
        issueDate,
        period: specificDate ? `يوم ${specificDate}` : periodLabel,
        totalLateMinutes: noticeType === 'warning' || noticeType === 'deduction' ? totalLateMinutes : undefined,
        recordIds: noticeType === 'deduction' ? employeeRecords.map(r => r.id) : undefined,
        channel,
        issuedAt: new Date().toISOString(),
        issuedBy: auth.currentUser?.email || undefined,
      };
      return [entry, ...list];
    });
  };

  const handleCopy = () => {
    if (isBelowThreshold) return;
    navigator.clipboard.writeText(generatePlainText());
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleWhatsApp = () => {
    if (isBelowThreshold) return;
    recordIssuedNotice('whatsapp');
    const text = encodeURIComponent(generatePlainText());
    const phone = selectedEmployee?.phone ? selectedEmployee.phone.replace(/[^0-9]/g, '') : '';
    // Format Saudi phone number if needed (e.g. 05xxxxxxxx -> 9665xxxxxxxx)
    let formattedPhone = phone;
    if (formattedPhone.startsWith('05')) {
      formattedPhone = '966' + formattedPhone.substring(1);
    } else if (formattedPhone.startsWith('5')) {
      formattedPhone = '966' + formattedPhone;
    }
    const url = formattedPhone 
      ? `https://api.whatsapp.com/send?phone=${formattedPhone}&text=${text}`
      : `https://api.whatsapp.com/send?text=${text}`;
    window.open(url, '_blank');
  };

  const handlePrint = () => {
    if (isBelowThreshold) return;
    recordIssuedNotice('print');
    const printContent = document.getElementById('formal-notice-printable-area');
    if (!printContent) return;

    const printWindow = window.open('', '_blank', 'width=850,height=1000,left=150,top=50');
    if (!printWindow) {
      alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) للطباعة.');
      return;
    }

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <title>${isDeduction ? 'إشعار حسم' : isNoCheckout ? 'لفت نظر عدم تسجيل انصراف' : isGeneral ? 'خطاب لفت نظر إداري' : 'إشعار لفت نظر'} - ${selectedEmployee?.name || ''}</title>
          <meta charset="utf-8">
          <script src="https://cdn.tailwindcss.com"></script>
          <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
          <style>
            @page {
              size: A4 portrait;
              margin: 1.2cm 1.5cm;
            }
            html {
              font-size: ${16 * fontScale}px;
            }
            body {
              font-family: 'Cairo', sans-serif !important;
              background-color: white !important;
              color: #0f172a !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
          </style>
        </head>
        <body class="p-4">
          ${printContent.innerHTML}
          <script>
            window.onload = function() {
              setTimeout(function() {
                window.focus();
                window.print();
                window.onafterprint = function() {
                  window.close();
                };
                setTimeout(function() { window.close(); }, 40000);
              }, 800);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-4xl max-h-[94vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        
        {/* Top Modal Controls Header */}
        <div className="p-4 sm:p-5 bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shadow-lg ${
              isDeduction 
                ? 'bg-rose-600' 
                : isNoCheckout
                ? 'bg-purple-600'
                : 'bg-amber-500'
            }`}>
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black flex items-center gap-2">
                <span>إصدار خطاب إشعار رسمي جاهز</span>
                <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                  isDeduction 
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                    : isNoCheckout
                    ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                    : isGeneral 
                    ? 'bg-slate-700 text-slate-300 border border-slate-600' 
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                }`}>
                  {isDeduction ? 'حسم (7 ساعات)' : isNoCheckout ? 'عدم تسجيل انصراف' : isGeneral ? 'لفت نظر عام' : 'لفت نظر (3 ساعات)'}
                </span>
              </h2>
              <p className="text-xs text-slate-300">نموذج وزاري رسمي معتمد جاهز للطباعة والتوثيق والمشاركة الفورية</p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={handleCopy}
              disabled={isBelowThreshold}
              className="disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all border border-slate-700 shadow-sm"
              title="نسخ نص الإشعار"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'تم النسخ!' : 'نسخ النص'}</span>
            </button>

            <button
              onClick={handleWhatsApp}
              disabled={isBelowThreshold}
              className="disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-emerald-900/30"
              title="إرسال عبر واتساب"
            >
              <Send className="w-4 h-4" />
              <span>واتساب</span>
            </button>

            <button
              onClick={handlePrint}
              disabled={isBelowThreshold}
              className="disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-blue-900/30"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة فورية / PDF</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Configuration Toolbar */}
        <div className="bg-slate-50 dark:bg-slate-950 p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          {/* Employee Selector */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الموظف المعني:</label>
            <select
              value={selectedEmployeeId}
              onChange={(e) => handleEmployeeChange(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500"
            >
              {employees.map(emp => {
                if (isNoCheckout) {
                  const noCheckoutCount = attendanceRecords.filter(r => r.employeeId === emp.id && isRecordNoCheckout(r)).length;
                  return (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} {noCheckoutCount > 0 ? `(${noCheckoutCount} عدم انصراف)` : ''}
                    </option>
                  );
                }
                const late = attendanceRecords
                  .filter(r => r.employeeId === emp.id)
                  .reduce((sum, r) => sum + r.delayMinutes, 0);
                return (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {late > 0 ? `(${formatMinutes(late)} تأخير)` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Notice Type */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نوع الإشعار:</label>
            <div className="grid grid-cols-2 gap-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setNoticeType('warning')}
                className={`py-1 rounded-lg font-bold text-[10px] transition-colors ${noticeType === 'warning' ? 'bg-amber-500 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                لفت نظر (3 س)
              </button>
              <button
                type="button"
                onClick={() => setNoticeType('deduction')}
                className={`py-1 rounded-lg font-bold text-[10px] transition-colors ${noticeType === 'deduction' ? 'bg-rose-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                حسم (7 س)
              </button>
              <button
                type="button"
                onClick={() => setNoticeType('no_checkout')}
                className={`py-1 rounded-lg font-bold text-[10px] transition-colors ${noticeType === 'no_checkout' ? 'bg-purple-600 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                title="إشعار لفت نظر للموظف لعدم تسجيل الانصراف"
              >
                عدم انصراف
              </button>
              <button
                type="button"
                onClick={() => setNoticeType('general')}
                className={`py-1 rounded-lg font-bold text-[10px] transition-colors ${noticeType === 'general' ? 'bg-slate-700 text-white' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
              >
                عام
              </button>
            </div>
          </div>

          {/* Reference & Date */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">رقم القيد والتاريخ:</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="رقم القيد"
                className="w-1/2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold"
              />
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-1/2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2 text-xs font-mono font-bold"
              />
            </div>
          </div>

          {/* Period & Toggle Table */}
          <div className="flex flex-col justify-between">
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نطاق السجلات وإرفاق الجدول:</label>
            <div className="flex items-center gap-2">
              {selectedMonth && (
                <button
                  type="button"
                  onClick={() => setPeriodFilter(prev => prev === 'month' ? 'all' : 'month')}
                  className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${periodFilter === 'month' ? 'bg-blue-50 border-blue-300 text-blue-800 dark:bg-blue-900/30 dark:border-blue-700 dark:text-blue-300' : 'bg-white border-slate-300 text-slate-600 dark:bg-slate-900 dark:border-slate-700'}`}
                >
                  {periodFilter === 'month' ? periodName : 'كامل السجل'}
                </button>
              )}
              <label className="flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300 select-none">
                <input
                  type="checkbox"
                  checked={showTableDetails}
                  onChange={(e) => setShowTableDetails(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <span className="font-bold">إرفاق جدول الأيام</span>
              </label>
            </div>
            <div className="flex items-center gap-1.5 mt-2" role="group" aria-label="حجم خط الخطاب">
              <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px] whitespace-nowrap">حجم الخط:</span>
              {FONT_SCALES.map(f => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => changeFontScale(f.value)}
                  aria-pressed={fontScale === f.value}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors ${
                    fontScale === f.value
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {excludedDeductedCount > 0 && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed print:hidden">
            تم استبعاد (<span className="font-bold">{excludedDeductedCount}</span>) يوم تأخير سبق حسمها في إشعارات حسم سابقة، ويشمل هذا الإشعار الأيام الجديدة فقط.
          </div>
        )}

        {isBelowThreshold && (
          <div role="alert" className="mx-4 mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                <span className="font-bold">لا يمكن إصدار هذا الخطاب: </span>
                مجموع تأخير الموظف في ({periodLabel}) هو {formatMinutes(totalLateMinutes)}، وهو أقل من حد {isDeduction ? 'الحسم (7 ساعات)' : 'لفت النظر (3 ساعات)'}.
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {periodFilter === 'month' && selectedMonth && (
                <button
                  type="button"
                  onClick={() => setPeriodFilter('all')}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold hover:bg-rose-100"
                >
                  عرض كامل السجل
                </button>
              )}
              {canSwitchToWarning && (
                <button
                  type="button"
                  onClick={() => setNoticeType('warning')}
                  className="px-2.5 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold hover:bg-rose-100"
                >
                  تحويل إلى لفت نظر
                </button>
              )}
            </div>
          </div>
        )}

        {/* Notice Preview Body (Scrollable) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-100/70 dark:bg-slate-950 flex justify-center">
          
          {/* Printable Formal Paper Container */}
          <div 
            id="formal-notice-printable-area" 
            className="w-full max-w-3xl bg-white text-slate-900 p-8 sm:p-12 rounded-2xl shadow-xl border border-slate-300 space-y-7 relative font-sans"
            style={{ zoom: fontScale }}
          >
            {/* Official Header */}
            <div className="flex justify-between items-start border-b-2 border-slate-900 pb-5">
              <div className="space-y-1 font-bold text-slate-800 text-xs sm:text-sm">
                <p>المملكة العربية السعودية</p>
                <p>وزارة التعليم</p>
                <p>المدرسة: <span className="font-black">{settings.schoolName || 'اسم المدرسة'}</span></p>
              </div>

              <div className="text-center">
                {settings.logoUrl ? (
                  <img src={settings.logoUrl} alt="شعار المدرسة" className="h-16 mx-auto object-contain" />
                ) : (
                  <div className="w-16 h-16 border-2 border-dashed border-slate-300 rounded-full flex items-center justify-center mx-auto text-[10px] text-slate-400 font-bold">
                    شعار الوزارة
                  </div>
                )}
              </div>

              <div className="space-y-1 font-bold text-slate-800 text-xs sm:text-sm text-left">
                <p>الرقم: <span className="font-mono font-black">{referenceNumber}</span></p>
                <p>التاريخ: <span className="font-mono font-bold">{getHijriDateNumeric(issueDate)} هـ</span></p>
                <p>الموافق: <span className="font-mono font-bold">{getGregorianDateNumeric(issueDate)} م</span></p>
                <p>المرفقات: <span className="font-semibold">
                  {showTableDetails 
                    ? (isNoCheckout 
                        ? (employeeNoCheckoutRecords.length > 0 ? `سجل عدم تسجيل انصراف (${employeeNoCheckoutRecords.length} حالة)` : 'لا يوجد')
                        : (employeeRecords.length > 0 ? `سجل تأخير (${employeeRecords.length} يوم)` : 'لا يوجد'))
                    : 'لا يوجد'}
                </span></p>
              </div>
            </div>

            {/* Document Title Banner */}
            <div className="text-center space-y-2 pt-2">
              <div className="inline-block border-b-2 border-slate-900 pb-1.5 px-6">
                <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-wide">
                  {isDeduction 
                    ? 'إشعار حسم لتجاوز ساعات التأخير (7 ساعات)' 
                    : isNoCheckout
                    ? 'إشعار لفت نظر بشأن عدم تسجيل الانصراف'
                    : isGeneral 
                    ? 'خطاب لفت نظر إداري' 
                    : 'إشعار لفت نظر لتجاوز ساعات التأخير (3 ساعات)'}
                </h1>
              </div>
              <p className="text-xs font-bold text-slate-500">
                {isDeduction 
                  ? 'بشأن استكمال إجراءات الحسم المباشر من الراتب لبلوغ الحد النظامي للحسم' 
                  : isNoCheckout
                  ? 'بشأن وجوب إثبات وتوثيق البصمة والانصراف الرسمي بنهاية اليوم الدراسي وفق قواعد الانضباط الوظيفي'
                  : isGeneral
                  ? 'بشأن انتظام العمل والتقيد بالواجبات الوظيفية المقررة'
                  : 'بشأن انتظام الحضور الصباحي والتقيد بأوقات الدوام الرسمي'}
              </p>
            </div>

            {/* Employee Addressing */}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm">
              <div>
                <span className="text-slate-500 font-bold">المكرم الأستاذ / </span>
                <span className="font-black text-slate-950 text-base">{selectedEmployee?.name || '................................'}</span>
                <span className="mr-2 text-slate-600 font-bold">المحترم</span>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold text-slate-600">
                {selectedEmployee?.nationalId && (
                  <span>السجل المدني: <strong className="font-mono text-slate-900">{selectedEmployee.nationalId}</strong></span>
                )}
                {selectedEmployee?.role && (
                  <span>الوظيفة: <strong className="text-slate-900">{ROLE_LABELS[selectedEmployee.role]} - {selectedEmployee.subject}</strong></span>
                )}
              </div>
            </div>

            {/* Notice Body Text */}
            <div className="space-y-4 text-slate-900 text-sm sm:text-base leading-loose text-justify">
              <p className="font-bold">السلام عليكم ورحمة الله وبركاته،، وبعد:</p>
              
              {isNoCheckout ? (
                <p>
                  استناداً إلى قواعد تنظيم الدوام الرسمي والتعليمات الوزارية الخاصة بضوابط إثبات الحضور والانصراف ولائحة الانضباط الوظيفي الصادرة عن وزارة التعليم، 
                  ونظراً لعدم قيامكم بتوثيق وإثبات وقت الانصراف في نظام البصمة / سجل الدوام الرسمي
                  {specificDate ? (
                    <span> في يوم (<strong className="font-mono font-black">{getDualDateString(specificDate)}</strong>)</span>
                  ) : (
                    <span> لعدد (<strong className="font-mono text-purple-950 font-black">{employeeNoCheckoutRecords.length || 1}</strong>) مرات</span>
                  )}
                  {periodFilter === 'month' && selectedMonth ? (hasRange ? ` خلال ${periodName}` : ` خلال شهر (${selectedMonthProp})`) : ''}،
                  <strong className="text-purple-950 font-black"> وحيث إن عدم إثبات وتوثيق الانصراف في نهاية اليوم الدراسي دون إذن مسبق أو عذر مقبول يُعد مخالفة صريحة للتعليمات المنظمة لسير العمل المدرسي، ويترتب عليه مساءلة إدارية واعتبار الانصراف غير موثق نظاماً أو انصرافاً مبكراً.</strong>
                </p>
              ) : !isGeneral ? (
                <p>
                  استناداً إلى قواعد تنظيم الدوام الرسمي ولائحة الانضباط الوظيفي الصادرة بوزارة التعليم، ونظراً لتكرار تأخركم عن موعد بداية الاصطفاف الصباحي وبداية الدوام الرسمي المحدد في تمام الساعة 
                  (<span className="font-black font-mono px-1">{settings.morningStartTime || '07:00'}</span>)، 
                  حيث بلغ مجموع دقائق التأخير الصباحي التراكمي المقيدة بحقكم 
                  (<span className="font-black text-slate-950 px-1 font-mono text-base">{hours} ساعة و {minutes} دقيقة</span>) 
                  موزعة على (<span className="font-black font-mono px-1">{employeeRecords.length}</span>) يوماً 
                  {periodFilter === 'month' && selectedMonth ? (hasRange ? ` خلال ${periodName}` : ` خلال شهر (${selectedMonthProp})`) : ''}،
                  {isDeduction ? (
                    <strong className="text-rose-950 font-black"> وهو ما يتجاوز الحد النظامي (7 ساعات فأكثر) الموجب للحسم النظامي.</strong>
                  ) : (
                    <strong className="text-amber-950 font-black"> وهو ما يتجاوز الحد الموجب للفت النظر والتنبيه النظامي (3 ساعات فأكثر).</strong>
                  )}
                </p>
              ) : (
                <p>
                  نظراً لما تقتضيه المصلحة التعليمية والإدارية وأهمية الانضباط والالتزام التام بالتعليمات الصادرة من إدارة المدرسة والوزارة بشأن أداء المهام الوظيفية والتقيد بأوقات العمل الرسمي.
                </p>
              )}

              {/* Editable Directives Paragraph */}
              <div className="p-4 bg-slate-50/80 rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-900">{finalDirective}</p>
              </div>

              <p className="font-bold text-left pt-2">وتقبلوا وافر التحية والتقدير،،،</p>
            </div>

            {/* Optional Detailed Records Table */}
            {showTableDetails && (
              isNoCheckout ? (
                employeeNoCheckoutRecords.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between border-b border-purple-200 pb-1">
                      <h4 className="text-xs font-black text-purple-900 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>بيان تفصيلي بالأيام التي لم يتم فيها تسجيل الانصراف:</span>
                      </h4>
                      <span className="text-[11px] font-bold font-mono text-purple-700">
                        إجمالي الحالات: {employeeNoCheckoutRecords.length}
                      </span>
                    </div>

                    <div className="border border-slate-300 rounded-xl overflow-hidden">
                      <table className="w-full text-right border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-purple-50 font-black text-purple-950">
                            <th className="p-2 border-b border-purple-200 text-center w-8">م</th>
                            <th className="p-2 border-b border-purple-200">التاريخ</th>
                            <th className="p-2 border-b border-purple-200 text-center">وقت الحضور المسجل</th>
                            <th className="p-2 border-b border-purple-200 text-center">حالة الانصراف</th>
                            <th className="p-2 border-b border-purple-200">الملاحظات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {employeeNoCheckoutRecords.slice(0, 10).map((r, idx) => (
                            <tr key={r.id || idx}>
                              <td className="p-2 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                              <td className="p-2 font-mono font-bold text-slate-800">{getDualDateString(r.date)}</td>
                              <td className="p-2 text-center font-mono text-slate-700">{r.arrivalTime || '-'}</td>
                              <td className="p-2 text-center font-bold text-purple-800">لم يسجل انصراف</td>
                              <td className="p-2 text-slate-600 truncate max-w-xs">{r.reasonDetails || 'عدم توثيق بصمة الانصراف'}</td>
                            </tr>
                          ))}
                          {employeeNoCheckoutRecords.length > 10 && (
                            <tr className="bg-slate-50 font-bold text-slate-500 text-center">
                              <td colSpan={5} className="p-2 text-xs">
                                ... بالإضافة إلى {employeeNoCheckoutRecords.length - 10} حالات أخرى مسجلة في النظام
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              ) : (
                employeeRecords.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center justify-between border-b border-slate-300 pb-1">
                      <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-600" />
                        <span>بيان تفصيلي بحالات التأخير المرصودة:</span>
                      </h4>
                      <span className="text-[11px] font-bold font-mono text-slate-500">
                        مجموع التأخير: {hours} س و {minutes} د
                      </span>
                    </div>

                    <div className="border border-slate-300 rounded-xl overflow-hidden">
                      <table className="w-full text-right border-collapse text-[11px]">
                        <thead>
                          <tr className="bg-slate-100 font-black text-slate-800">
                            <th className="p-2 border-b border-slate-300 text-center w-8">م</th>
                            <th className="p-2 border-b border-slate-300">التاريخ</th>
                            <th className="p-2 border-b border-slate-300 text-center">وقت الحضور</th>
                            <th className="p-2 border-b border-slate-300 text-center">مقدار التأخير</th>
                            <th className="p-2 border-b border-slate-300">السبب / الملاحظات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {employeeRecords.slice(0, 10).map((r, idx) => (
                            <tr key={r.id}>
                              <td className="p-2 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                              <td className="p-2 font-mono font-bold text-slate-800">{getDualDateString(r.date)}</td>
                              <td className="p-2 text-center font-mono text-slate-700">{r.arrivalTime} ص</td>
                              <td className="p-2 text-center font-mono font-bold text-slate-900">{r.delayMinutes} دقيقة</td>
                              <td className="p-2 text-slate-600 truncate max-w-xs">{r.reasonDetails || '-'}</td>
                            </tr>
                          ))}
                          {employeeRecords.length > 10 && (
                            <tr className="bg-slate-50 font-bold text-slate-500 text-center">
                              <td colSpan={5} className="p-2 text-xs">
                                ... بالإضافة إلى {employeeRecords.length - 10} أيام تأخير أخرى مسجلة في النظام
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              )
            )}

            {/* Official Signatures Section */}
            <div className="grid grid-cols-2 gap-8 pt-12 border-t-2 border-slate-900 mt-6">
              
              {/* Employee Notification & Signature Box */}
              <div className="border border-slate-300 rounded-2xl p-4 bg-slate-50/50 space-y-3">
                <p className="font-black text-xs text-slate-900 text-center border-b border-slate-200 pb-2">
                  إقرار الموظف بالعلم والاطلاع
                </p>
                <div className="space-y-2 text-xs font-bold text-slate-700">
                  <p>الاسم: <span className="font-semibold text-slate-900">{selectedEmployee?.name || '................................'}</span></p>
                  <p>التوقيع: ...................................................</p>
                  <p>تاريخ التبليغ: ..... / ..... / 144...هـ</p>
                </div>
              </div>

              {/* Principal Approval Box */}
              <div className="border border-slate-300 rounded-2xl p-4 bg-slate-50/50 space-y-3 text-center">
                <p className="font-black text-xs text-slate-900 border-b border-slate-200 pb-2">
                  اعتماد مدير/ة المدرسة
                </p>
                <div className="space-y-2 text-xs font-bold text-slate-800">
                  <p className="font-black text-slate-950 text-sm">{settings.principalName || '........................................'}</p>
                  <p className="pt-2 text-[11px] text-slate-500 font-normal">التوقيع والختم الرسمي للمدرسة</p>
                  <div className="h-10 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400">
                    مكان الختم الرسمي
                  </div>
                </div>
              </div>

            </div>

          </div>
        </div>

        {/* Modal Footer Notes / Custom Text Input */}
        <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 w-full sm:w-2/3">
            <Edit3 className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              placeholder="تخصيص نص التوجيه الإداري (اختياري، اتركه فارغاً للاعتماد التلقائي للنص النظامي)..."
              value={customDirective}
              onChange={(e) => setCustomDirective(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={handlePrint}
              disabled={isBelowThreshold}
              className="disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-md transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة فورية</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition-colors"
            >
              إغلاق
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
