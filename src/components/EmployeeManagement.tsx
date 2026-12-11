import React, { useState, useMemo } from 'react';
import { 
  UserRoundPlus, Search, Filter, Edit3, Trash2, PhoneCall, MailCheck, FileSpreadsheet, 
  CalendarRange, Award, Timer, ChevronLeft, CheckCheck, AlertCircle, X, Check,
  Upload, Wand2, FileText, Download, ShieldAlert, Printer, Sparkles, ShieldCheck
} from 'lucide-react';
import { Employee, EmployeeRole, TimetableSlot, MorningAttendanceRecord, SchoolSettings, IssuedNotice, IssuedNoticeType, ISSUED_NOTICE_LABELS, IssuedCertificate } from '../types';
import { useSharedState } from '../hooks/useSharedState';
import { ROLE_LABELS, STATUS_LABELS, exportToCSV, formatMinutes, isTeacherRole, splitSubjectsByRole, to12h } from '../utils/helpers';
import { parseNoorData, getNoorSampleCSV, NoorImportResult } from '../utils/noorImporter';
import { triggerPrint } from '../utils/printService';
import { getLocalDateISO, getLateEmployeesOnDate, openSmsComposer, buildLateTodaySmsBody } from '../utils/sms';
import { PrintPreviewModal } from './PrintPreviewModal';
import { ThankYouCertificateModal } from './ThankYouCertificateModal';

interface EmployeeManagementProps {
  employees: Employee[];
  timetableSlots: TimetableSlot[];
  attendanceRecords: MorningAttendanceRecord[];
  settings?: SchoolSettings;
  onAddEmployee: (employee: Omit<Employee, 'id' | 'joinedDate'>) => void;
  onUpdateEmployee: (employee: Employee) => void;
  onDeleteEmployee: (employeeId: string, mode?: 'archive' | 'delete') => void;
  onViewSchedule: (employeeId: string) => void;
}

export const EmployeeManagement: React.FC<EmployeeManagementProps> = ({
  employees,
  timetableSlots,
  attendanceRecords,
  settings,
  onAddEmployee,
  onUpdateEmployee,
  onDeleteEmployee,
  onViewSchedule,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('all');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [isMessageModalOpen, setIsMessageModalOpen] = useState(false);
  const [messageType, setMessageType] = useState<'sms'|'whatsapp'>('sms');
  const [messageBody, setMessageBody] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [selectedEmployeeDetail, setSelectedEmployeeDetail] = useState<Employee | null>(null);

  // عدد الخطابات الصادرة لكل موظف (لفت نظر / حسم / عدم انصراف)
  const [issuedNotices] = useSharedState<IssuedNotice[]>('issuedNotices', () => []);
  const noticesByEmployee = useMemo(() => {
    const map: Record<string, IssuedNotice[]> = {};
    (Array.isArray(issuedNotices) ? issuedNotices : []).forEach(n => {
      (map[n.employeeId] = map[n.employeeId] || []).push(n);
    });
    return map;
  }, [issuedNotices]);
  const countNotices = (list: IssuedNotice[] | undefined, type: IssuedNoticeType) =>
    (list || []).filter(n => n.type === type).length;
  const [isEmployeePrintModalOpen, setIsEmployeePrintModalOpen] = useState(false);

  // شهادات الشكر: الموظف المفتوحة له النافذة، وعدد الشهادات الصادرة لكل موظف
  const [certificateEmployeeId, setCertificateEmployeeId] = useState<string | null>(null);
  const [issuedCertificates] = useSharedState<IssuedCertificate[]>('issuedCertificates', () => []);
  const certificatesByEmployee = useMemo(() => {
    const map: Record<string, IssuedCertificate[]> = {};
    (Array.isArray(issuedCertificates) ? issuedCertificates : []).forEach(c => {
      (map[c.employeeId] = map[c.employeeId] || []).push(c);
    });
    return map;
  }, [issuedCertificates]);

  // Noor Import Modal State
  const [isNoorModalOpen, setIsNoorModalOpen] = useState(false);
  const [noorRawText, setNoorRawText] = useState('');
  const [noorResult, setNoorResult] = useState<NoorImportResult | null>(null);

  // Form State
  const [employeeToDelete, setEmployeeToDelete] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    nationalId: '',
    name: '',
    role: 'teacher_m' as EmployeeRole,
    subject: 'اللغة العربية',
    phone: '',
    email: '',
    maxPeriodsPerWeek: 24,
    status: 'active' as 'active' | 'inactive',
    notes: '',
  });

  const subjects = Array.from(new Set(employees.map(e => e.subject))).filter(Boolean);

  const filteredEmployees = employees.filter(emp => {
    const matchesSearch = 
      emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      emp.nationalId.includes(searchTerm) ||
      emp.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = selectedRole === 'all' || emp.role === selectedRole;
    const matchesSubject = selectedSubject === 'all' || emp.subject === selectedSubject;
    return matchesSearch && matchesRole && matchesSubject;
  });

  const handleOpenAddModal = () => {
    setEditingEmployee(null);
    setFormData({
      nationalId: '',
      name: '',
      role: 'teacher_m',
      subject: 'اللغة العربية',
      phone: '',
      email: '',
      maxPeriodsPerWeek: 24,
      status: 'active',
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handleOpenEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setFormData({
      nationalId: emp.nationalId,
      name: emp.name,
      role: emp.role,
      subject: emp.subject,
      phone: emp.phone,
      email: emp.email,
      maxPeriodsPerWeek: Math.min(24, Math.max(0, emp.maxPeriodsPerWeek || 0)),
      status: emp.status,
      notes: emp.notes || '',
    });
    setIsAddModalOpen(true);
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.nationalId.trim()) {
      alert('يرجى ملء الاسم الكامل والرمز الوظيفي/السجل');
      return;
    }

    const sanitizedData = {
      ...formData,
      maxPeriodsPerWeek: Math.min(24, Math.max(0, Number(formData.maxPeriodsPerWeek) || 0)),
    };

    if (editingEmployee) {
      onUpdateEmployee({
        ...editingEmployee,
        ...sanitizedData,
      });
    } else {
      onAddEmployee(sanitizedData);
    }

    setIsAddModalOpen(false);
  };

  const handleTogglePledge = (emp: Employee) => {
    const isNowSigned = !emp.hasSignedTardinessPledge;
    const updatedEmp = { 
      ...emp, 
      hasSignedTardinessPledge: isNowSigned,
      tardinessPledgeDate: isNowSigned ? new Date().toISOString().split('T')[0] : undefined
    };
    onUpdateEmployee(updatedEmp);
    setSelectedEmployeeDetail(updatedEmp);
  };

  const handleSendPledgeSMS = (emp: Employee) => {
    if (!emp.phone) {
      alert('رقم الجوال غير مسجل لهذا الموظف.');
      return;
    }
    const body = encodeURIComponent(`المكرم/ة ${emp.name}، نود إشعاركم بتجاوز الحد المسموح به للتأخير الصباحي، ونرجو مراجعة الإدارة لتوقيع تعهد التأخير. إدارة المدرسة`);
    window.location.href = `sms:${emp.phone}?body=${body}`;
  };

  const handleBroadcastSMS = () => {
    const validEmployees = filteredEmployees.filter(emp => emp.phone);
    if (validEmployees.length === 0) {
      alert('لا يوجد أرقام جوال مسجلة للموظفين في القائمة الحالية.');
      return;
    }
    const phones = validEmployees.map(e => e.phone).join(',');
    window.location.href = `sms:${phones}`;
  };

  const handleBroadcastEmail = () => {
    const validEmployees = filteredEmployees.filter(emp => emp.email);
    if (validEmployees.length === 0) {
      alert('لا يوجد بريد إلكتروني مسجل للموظفين في القائمة الحالية.');
      return;
    }
    const emails = validEmployees.map(e => e.email).join(',');
    window.location.href = `mailto:?bcc=${emails}`;
  };

  // رسالة نصية لمتأخري اليوم فقط (تأخير بدون عذر مسجل بتاريخ اليوم)
  const handleBulkAlertSMS = () => {
    const today = getLocalDateISO();
    const lateToday = getLateEmployeesOnDate(employees, attendanceRecords, today);
    if (lateToday.length === 0) {
      alert('لا يوجد موظفون مسجل عليهم تأخير اليوم.');
      return;
    }
    const withPhone = lateToday.filter(e => e.phone);
    if (withPhone.length === 0) {
      alert('المتأخرون اليوم ليس لديهم أرقام جوال مسجلة.');
      return;
    }
    const missing = lateToday.length - withPhone.length;
    if (missing > 0) {
      alert(`سيتم فتح رسالة لـ ${withPhone.length} موظف. يوجد ${missing} متأخر بدون رقم جوال مسجل.`);
    }
    openSmsComposer(withPhone.map(e => e.phone as string), buildLateTodaySmsBody(today, settings?.schoolName));
  };

  const handleBulkAlertEmail = () => {
    const employeesWithDelays = employees.filter(emp => {
      const hasDelays = attendanceRecords.some(r => r.employeeId === emp.id && r.status === 'late');
      return hasDelays && !emp.hasSignedTardinessPledge && emp.email;
    });

    if (employeesWithDelays.length === 0) {
      alert('لا يوجد موظفين متأخرين لم يوقعوا على التعهد ولديهم بريد إلكتروني مسجل.');
      return;
    }

    const emails = employeesWithDelays.map(e => e.email).join(',');
    const subject = encodeURIComponent('إشعار تأخير صباحي وتوقيع تعهد');
    const body = encodeURIComponent(`السلام عليكم ورحمة الله وبركاته،\n\nنود إشعاركم بأنه قد تم تجاوز الحد المسموح به للتأخير الصباحي، ونرجو منكم مراجعة الإدارة لتوقيع تعهد التأخير.\n\nمع التحية،\nإدارة المدرسة`);
    window.location.href = `mailto:?bcc=${emails}&subject=${subject}&body=${body}`;
  };

  const handleSendPledgeEmail = (emp: Employee) => {
    if (!emp.email) {
      alert('البريد الإلكتروني غير مسجل لهذا الموظف.');
      return;
    }
    const subject = encodeURIComponent('إشعار تأخير صباحي وتوقيع تعهد');
    const body = encodeURIComponent(`السلام عليكم ورحمة الله وبركاته،

المكرم/ة ${emp.name}،
نود إشعاركم بأنه قد تم تجاوز الحد المسموح به للتأخير الصباحي، ونرجو منكم مراجعة الإدارة لتوقيع تعهد التأخير.

مع التحية،
إدارة المدرسة`);
    window.location.href = `mailto:${emp.email}?subject=${subject}&body=${body}`;
  };

  const handleExportCSV = () => {
    const rows = employees.map(emp => {
      const assignedSlots = timetableSlots.filter(s => s.employeeId === emp.id).length;
      return {
        'الرقم الوظيفي': emp.nationalId,
        'الاسم الكامل': emp.name,
        'المسمى الوظيفي': ROLE_LABELS[emp.role],
        'المادة / التخصص': emp.subject,
        'رقم الهاتف': emp.phone,
        'البريد الإلكتروني': emp.email,
        'الحصص الموزعة': assignedSlots,
        'نصاب الحصص الأسبوعي': emp.maxPeriodsPerWeek,
        'الحالة': emp.status === 'active' ? 'نشط' : 'غير نشط',
      };
    });
    exportToCSV('قائمة_الموظفين والمعلمين.csv', rows);
  };

  const handleOpenNoorModal = () => {
    setNoorRawText('');
    setNoorResult(null);
    setIsNoorModalOpen(true);
  };

  const handleParseNoorInput = (text: string) => {
    setNoorRawText(text);
    if (!text.trim()) {
      setNoorResult(null);
      return;
    }
    const res = parseNoorData(text, employees);
    setNoorResult(res);
  };

  const handleFileUploadNoor = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        handleParseNoorInput(content);
      }
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleLoadNoorSample = () => {
    const sample = getNoorSampleCSV();
    handleParseNoorInput(sample);
  };

  const handleApplyNoorImport = () => {
    if (!noorResult || noorResult.importedEmployees.length === 0) return;
    noorResult.importedEmployees.forEach(emp => {
      onAddEmployee(emp);
    });
    setIsNoorModalOpen(false);
    alert(`تم استيراد ${noorResult.importedEmployees.length} موظف من نظام نور بنجاح! 🎉`);
  };

  const handlePrintEmployees = () => {
    const tableRows = filteredEmployees.map(emp => `
      <tr>
        <td>${emp.nationalId}</td>
        <td><strong>${emp.name}</strong></td>
        <td>${ROLE_LABELS[emp.role]}</td>
        <td>${emp.subject || '-'}</td>
        <td>${emp.phone}</td>
        <td>${emp.maxPeriodsPerWeek || 24} حصة</td>
      </tr>
    `).join('');

    const tableHtml = `
      <table>
        <thead>
          <tr>
            <th>السجل المدني</th>
            <th>اسم الموظف</th>
            <th>الوظيفة / الكادر</th>
            <th>التخصص</th>
            <th>رقم الجوال</th>
            <th>النصاب الأسبوعي</th>
          </tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
    `;

    triggerPrint({
      title: 'سجل الموظفين والكادر التعليمي والإداري',
      subtitle: `إجمالي الموظفين المعروضين: ${filteredEmployees.length} موظف`,
      schoolSettings: settings,
      orientation: 'portrait',
      htmlContent: tableHtml,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Stats Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div>
          <h2 className="text-[12px] leading-[20px] font-extrabold text-slate-900 flex items-center gap-2">
            سجل الموظفين والكادر التعليمي
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            إدارة بيانات المعلمين والإداريين، متابعة النصاب الأسبوعي للحصص، والتواصل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="import-noor-btn"
            onClick={handleOpenNoorModal}
            className="px-3.5 py-1.5 bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl font-bold text-[11px] flex items-center gap-1.5 transition-all shadow-xs border border-emerald-500"
          >
            <Wand2 className="w-3.5 h-3.5 text-emerald-200 animate-pulse" />
            <span>🇸🇦 استيراد من نظام نور</span>
          </button>

          <button
            id="export-employees-csv"
            onClick={handleExportCSV}
            className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium text-[11px] flex items-center gap-1.5 transition-colors border border-slate-200"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>تصدير اكسل (CSV)</span>
          </button>

          <div className="flex bg-blue-50 rounded-xl border border-blue-200 overflow-hidden shadow-xs">
            <button
              onClick={handleBroadcastSMS}
              className="px-3 py-1.5 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors border-l border-blue-200"
              title="رسالة نصية لجميع المعروضين"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>SMS للجميع</span>
            </button>
            <button
              onClick={handleBroadcastEmail}
              className="px-3 py-1.5 hover:bg-blue-100 text-blue-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              title="بريد إلكتروني لجميع المعروضين"
            >
              <MailCheck className="w-3.5 h-3.5" />
              <span>إيميل للجميع</span>
            </button>
          </div>

          <div className="flex bg-amber-50 rounded-xl border border-amber-200 overflow-hidden shadow-xs">
            <button
              onClick={handleBulkAlertSMS}
              className="px-3 py-1.5 hover:bg-amber-100 text-amber-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors border-l border-amber-200"
              title="رسالة نصية للموظفين المسجل عليهم تأخير اليوم"
            >
              <PhoneCall className="w-3.5 h-3.5" />
              <span>SMS لمتأخري اليوم</span>
            </button>
            <button
              onClick={handleBulkAlertEmail}
              className="px-3 py-1.5 hover:bg-amber-100 text-amber-700 text-[11px] font-bold flex items-center gap-1.5 transition-colors"
              title="تنبيه بريدي جماعي للمتأخرين"
            >
              <MailCheck className="w-3.5 h-3.5" />
              <span>إيميل لجميع المتأخرين</span>
            </button>
          </div>

          <button
            id="print-employees-btn"
            onClick={handlePrintEmployees}
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-medium text-[11px] flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>طباعة القائمة</span>
          </button>

          <button
            id="add-employee-btn"
            onClick={handleOpenAddModal}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium text-[11px] flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <UserRoundPlus className="w-3.5 h-3.5" />
            <span>إضافة موظف جديد</span>
          </button>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center gap-2.5 print:hidden">
        <div className="relative flex-1 w-full">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="البحث بالاسم، السجل الوظيفي، أو التخصص..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
          <div className="flex items-center gap-1 text-[11px] text-slate-500 whitespace-nowrap">
            <Filter className="w-3 h-3" />
            <span>تصفية:</span>
          </div>

          <select
            value={selectedRole}
            onChange={e => setSelectedRole(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700 focus:outline-none focus:border-emerald-500 font-medium min-w-0 flex-1 sm:flex-none"
          >
            <option value="all">جميع المسميات الوظيفية</option>
            <option value="teacher_m">معلم</option>
            <option value="teacher_f">معلمة</option>
            <option value="vice_principal">وكيل</option>
            <option value="student_counselor">مرشد طلابي</option>
            <option value="special_education">تربية خاصة</option>
            <option value="admin_m">إداري</option>
            <option value="admin_f">إدارية</option>
          </select>

          <select
            value={selectedSubject}
            onChange={e => setSelectedSubject(e.target.value)}
            className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-700 focus:outline-none focus:border-emerald-500 min-w-0 flex-1 sm:flex-none"
          >
            <option value="all">جميع المواد والتخصصات</option>
            {(() => {
              const { teaching, admin } = splitSubjectsByRole(subjects, employees);
              return (
                <>
                  {teaching.length > 0 && (
                    <optgroup label="مواد المعلمين">
                      {teaching.map(subj => <option key={subj} value={subj}>{subj}</option>)}
                    </optgroup>
                  )}
                  {admin.length > 0 && (
                    <optgroup label="تخصصات الإداريين">
                      {admin.map(subj => <option key={subj} value={subj}>{subj}</option>)}
                    </optgroup>
                  )}
                </>
              );
            })()}
          </select>
        </div>
      </div>

      {selectedEmployeeIds.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-2xl flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-2">
          <div className="flex items-center gap-3">
            <span className="bg-emerald-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold">
              {selectedEmployeeIds.length}
            </span>
            <span className="text-sm font-bold text-emerald-900">موظف محدد</span>
            
            <button 
              onClick={() => setSelectedEmployeeIds([])}
              className="text-xs text-emerald-700 hover:text-emerald-900 underline"
            >
              إلغاء التحديد
            </button>
            <button 
              onClick={() => setSelectedEmployeeIds(filteredEmployees.map(e => e.id))}
              className="text-xs text-emerald-700 hover:text-emerald-900 underline"
            >
              تحديد الكل
            </button>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setMessageType('whatsapp'); setIsMessageModalOpen(true); }}
              className="px-4 py-1.5 bg-[#25D366] hover:bg-[#1ebd57] text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              إرسال واتساب
            </button>
            <button
              onClick={() => { setMessageType('sms'); setIsMessageModalOpen(true); }}
              className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-colors shadow-xs"
            >
              إرسال SMS
            </button>
          </div>
        </div>
      )}

      {/* Employees Grid / Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {filteredEmployees.map((employee, idx) => {
          const assignedCount = timetableSlots.filter(s => s.employeeId === employee.id).length;
          const percentage = employee.maxPeriodsPerWeek > 0 
            ? Math.round((assignedCount / employee.maxPeriodsPerWeek) * 100) 
            : 0;

          const employeeDelays = attendanceRecords.filter(r => r.employeeId === employee.id && r.status === 'late');
          const totalLateMins = employeeDelays.reduce((acc, r) => acc + r.delayMinutes, 0);

          return (
            <div
              key={`${employee.id}-${idx}`}
              className="bg-white rounded-2xl border border-slate-200/90 hover:border-emerald-500/50 hover:shadow-md transition-all p-4 flex flex-col justify-between group"
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5">
                    <input 
                      type="checkbox" 
                      className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                      checked={selectedEmployeeIds.includes(employee.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedEmployeeIds([...selectedEmployeeIds, employee.id]);
                        } else {
                          setSelectedEmployeeIds(selectedEmployeeIds.filter(id => id !== employee.id));
                        }
                      }}
                    />
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className={`w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 flex items-center justify-center font-bold text-xs shadow-2xs`}>
                      {employee.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 text-xs group-hover:text-emerald-700 transition-colors">
                        {employee.name}
                      </h3>
                      <p className="text-[11px] text-slate-500 font-medium">
                        {ROLE_LABELS[employee.role]} • {employee.subject}
                      </p>
                    </div>
                  </div>

                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                    employee.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {employee.status === 'active' ? 'نشط' : 'غير نشط'}
                  </span>
                </div>

                {/* Details Pills */}
                <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-600">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">الرقم الوظيفي:</span>
                    <span className="font-mono font-medium text-slate-800">{employee.nationalId}</span>
                  </div>
                  {isTeacherRole(employee.role) && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500">المادة / التخصص:</span>
                      <span className="font-medium text-slate-800">{employee.subject}</span>
                    </div>
                  )}

                  {isTeacherRole(employee.role) && (
                    <div className="mt-2.5 bg-slate-50 p-2 rounded-xl border border-slate-100">
                      <div className="flex justify-between items-center text-[11px] mb-1">
                        <span className="text-slate-600 font-medium">نصاب الحصص الموزع:</span>
                        <span className="font-bold text-slate-800">
                          {assignedCount} من {employee.maxPeriodsPerWeek} حصة
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            percentage > 100 ? 'bg-rose-500' : percentage === 100 ? 'bg-emerald-500' : 'bg-blue-500'
                          }`}
                          style={{ width: `${Math.min(percentage, 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {totalLateMins > 0 && (
                    <div className="mt-2.5 bg-slate-50 p-2 rounded-xl border border-slate-100">
                      <div className="flex justify-between items-center text-[11px] mb-1">
                        <span className="text-slate-600 font-medium">سجل التأخير التراكمي:</span>
                        <span className="font-bold text-slate-800">
                          {formatMinutes(totalLateMins)}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            totalLateMins >= 420 ? 'bg-rose-500' : totalLateMins >= 180 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min((totalLateMins / 420) * 100, 100)}%` }}
                        />
                      </div>
                      {totalLateMins >= 420 ? (
                        <p className="text-[10px] text-rose-600 mt-1.5 font-bold flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> تجاوز 7 ساعات (حسم)
                        </p>
                      ) : totalLateMins >= 180 ? (
                        <p className="text-[10px] text-amber-600 mt-1.5 font-bold flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> تجاوز 3 ساعات (لفت نظر)
                        </p>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>

              {/* Issued notices summary */}
              {(() => {
                const list = noticesByEmployee[employee.id];
                const certs = certificatesByEmployee[employee.id]?.length || 0;
                if ((!list || list.length === 0) && certs === 0) return null;
                const warnings = countNotices(list, 'warning') + countNotices(list, 'general');
                const deductions = countNotices(list, 'deduction');
                const noCheckout = countNotices(list, 'no_checkout');
                return (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="text-slate-500 font-medium">الخطابات الصادرة:</span>
                    {certs > 0 && <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">شكر ×{certs}</span>}
                    {warnings > 0 && <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">لفت نظر ×{warnings}</span>}
                    {noCheckout > 0 && <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 border border-purple-200">عدم انصراف ×{noCheckout}</span>}
                    {deductions > 0 && <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200">حسم ×{deductions}</span>}
                  </div>
                );
              })()}

              {/* Card Footer Actions */}
              <div className="mt-4 pt-2.5 border-t border-slate-100 flex items-center justify-between">
                <button
                  onClick={() => setSelectedEmployeeDetail(employee)}
                  className="text-[11px] text-emerald-700 font-semibold hover:underline flex items-center gap-1"
                >
                  عرض الملف الكامل
                </button>

                <div className="flex items-center gap-1">
                  {isTeacherRole(employee.role) && (
                    <button
                      onClick={() => onViewSchedule(employee.id)}
                      className="p-1 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                      title="عرض الجدول الدراسي"
                    >
                      <CalendarRange className="w-3.5 h-3.5 text-emerald-600" />
                    </button>
                  )}
                  <button
                    onClick={() => setCertificateEmployeeId(employee.id)}
                    className="p-1 hover:bg-amber-50 rounded-lg text-amber-600 transition-colors"
                    title="شهادة شكر"
                  >
                    <Award className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleOpenEditModal(employee)}
                    className="p-1 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                    title="تعديل البيانات"
                  >
                    <Edit3 className="w-3.5 h-3.5 text-slate-600" />
                  </button>
                  <button
                    onClick={() => setEmployeeToDelete(employee.id)}
                    className="p-1 hover:bg-rose-50 rounded-lg text-rose-600 transition-colors"
                    title="حذف الموظف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredEmployees.length === 0 && (
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200 text-slate-500">
          <p className="font-bold text-slate-700">لا يوجد موظفون يطابقون خيارات البحث</p>
          <p className="text-xs mt-1">تأكد من كتابة الاسم بشكل صحيح أو تغيير خيارات التصفية.</p>
        </div>
      )}

      {/* Add / Edit Employee Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-bold text-slate-900 text-base">
                {editingEmployee ? 'تعديل بيانات الموظف' : 'إضافة موظف / معلم جديد'}
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: محمد عبدالله "
                    value={formData.name}
                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">الرقم الوظيفي / السجل المدني *</label>
                  <input
                    type="text"
                    required
                    placeholder="10XXXXXXXX"
                    value={formData.nationalId}
                    onChange={e => setFormData({ ...formData, nationalId: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">المسمى الوظيفي *</label>
                  <select
                    value={formData.role}
                    onChange={e => {
                      const newRole = e.target.value as EmployeeRole;
                      let defaultSubj = formData.subject;
                      if (newRole === 'special_education' && (!defaultSubj || defaultSubj === 'اللغة العربية')) {
                        defaultSubj = 'تربية خاصة';
                      } else if (newRole === 'vice_principal' && (!defaultSubj || defaultSubj === 'اللغة العربية')) {
                        defaultSubj = 'وكيل شؤون مدرسية';
                      } else if (newRole === 'student_counselor' && (!defaultSubj || defaultSubj === 'اللغة العربية')) {
                        defaultSubj = 'توجيه وإرشاد طلابي';
                      }
                      setFormData({ ...formData, role: newRole, subject: defaultSubj });
                    }}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-medium text-slate-800"
                  >
                    <option value="teacher_m">معلم</option>
                    <option value="teacher_f">معلمة</option>
                    <option value="vice_principal">وكيل</option>
                    <option value="student_counselor">مرشد طلابي</option>
                    <option value="special_education">تربية خاصة</option>
                    <option value="admin_m">إداري</option>
                    <option value="admin_f">إدارية</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {formData.role === 'special_education'
                      ? 'مسار التربية الخاصة / التخصص'
                      : formData.role === 'vice_principal'
                      ? 'مجال الوكالة / الاختصاص'
                      : formData.role === 'student_counselor'
                      ? 'المجال / التخصص'
                      : isTeacherRole(formData.role)
                      ? 'المادة / التخصص الرئيسية'
                      : 'القسم / مجال العمل'}
                  </label>
                  <input
                    type="text"
                    placeholder={
                      formData.role === 'special_education'
                        ? 'مثال: صعوبات تعلم، توحد، فكري، عوق سمعي/بصري'
                        : formData.role === 'vice_principal'
                        ? 'مثال: وكيل الشؤون التعليمية، وكيل شؤون الطلاب، وكيل الشؤون المدرسية'
                        : formData.role === 'student_counselor'
                        ? 'مثال: توجيه وإرشاد طلابي'
                        : isTeacherRole(formData.role)
                        ? 'مثال: الرياضيات، اللغة العربية'
                        : 'مثال: الاتصالات الإدارية، شؤون الموظفين'
                    }
                    value={formData.subject}
                    onChange={e => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {isTeacherRole(formData.role) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      نصاب الحصص الأسبوعي <span className="text-[11px] font-normal text-emerald-700">(الحد الأقصى 24 حصة)</span>
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="24"
                      value={formData.maxPeriodsPerWeek}
                      onChange={e => {
                        const val = Number(e.target.value);
                        setFormData({ ...formData, maxPeriodsPerWeek: Math.min(24, Math.max(0, val)) });
                      }}
                      className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-bold"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">رقم التواصل</label>
                  <input
                    type="text"
                    placeholder="05XXXXXXXX"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    placeholder="name@school.edu"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الحالة الوظيفية</label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formData.status === 'active'}
                      onChange={() => setFormData({ ...formData, status: 'active' })}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>نشط في المدرسة</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="status"
                      checked={formData.status === 'inactive'}
                      onChange={() => setFormData({ ...formData, status: 'inactive' })}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>إجازة / غير نشط</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">ملاحظات إضافية</label>
                <textarea
                  rows={2}
                  placeholder="أي ملاحظات أو مهام خاصة..."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-medium shadow-sm flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>{editingEmployee ? 'حفظ التغييرات' : 'إضافة الموظف'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Detail Drawer / Modal */}
      {selectedEmployeeDetail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-xl border border-slate-200 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 flex items-center justify-center font-bold text-lg`}>
                  {selectedEmployeeDetail.name.charAt(0)}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {selectedEmployeeDetail.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {ROLE_LABELS[selectedEmployeeDetail.role]} • {selectedEmployeeDetail.subject}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedEmployeeDetail(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Info Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-2">
                <p className="text-slate-500 font-medium">البيانات الوظيفية</p>
                <div className="flex justify-between">
                  <span className="text-slate-600">الرقم الوظيفي:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedEmployeeDetail.nationalId}</span>
                </div>
                {isTeacherRole(selectedEmployeeDetail.role) && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">المادة / التخصص:</span>
                    <span className="font-medium text-slate-900">{selectedEmployeeDetail.subject}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">تاريخ الانضمام:</span>
                  <span className="font-medium text-slate-900">{selectedEmployeeDetail.joinedDate}</span>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 space-y-2">
                <p className="text-slate-500 font-medium">معلومات التواصل</p>
                <div className="flex items-center gap-2 text-slate-700">
                  <PhoneCall className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono">{selectedEmployeeDetail.phone || 'غير مسجل'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700">
                  <MailCheck className="w-3.5 h-3.5 text-slate-400" />
                  <span className="font-mono">{selectedEmployeeDetail.email || 'غير مسجل'}</span>
                </div>
              </div>
            </div>

            {/* Timetable Slots Assigned */}
            <div>
              <h4 className="font-bold text-slate-800 text-xs mb-2 flex items-center gap-1.5">
                <CalendarRange className="w-4 h-4 text-emerald-600" />
                <span>الحصص الموزعة في جدول الأسبوع</span>
              </h4>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                {timetableSlots.filter(s => s.employeeId === selectedEmployeeDetail.id).length > 0 ? (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {timetableSlots
                      .filter(s => s.employeeId === selectedEmployeeDetail.id)
                      .map(slot => (
                        <div key={slot.id} className="bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-2xs">
                          <span className="font-bold text-emerald-700">{slot.className}</span>
                          <span className="text-slate-500 mx-1">•</span>
                          <span className="text-slate-700">{slot.day} (حصة {slot.periodNumber})</span>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 italic">لا توجد حصص مسندة لهذا المعلم بعد.</p>
                )}
              </div>
            </div>

            {/* Tardiness Pledge Tracker */}
            <div>
              <h4 className="font-bold text-slate-800 text-xs mb-2 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-emerald-600" />
                <span>إدارة تعهدات التأخير الصباحي</span>
              </h4>
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handleTogglePledge(selectedEmployeeDetail)}
                    className={`w-10 h-6 flex items-center rounded-full transition-colors ${selectedEmployeeDetail.hasSignedTardinessPledge ? 'bg-emerald-500' : 'bg-slate-300'}`}
                  >
                    <div className={`w-4 h-4 bg-white rounded-full shadow-sm transform transition-transform ${selectedEmployeeDetail.hasSignedTardinessPledge ? 'translate-x-1' : 'translate-x-5'}`} />
                  </button>
                  <div>
                    <p className="text-xs font-bold text-slate-800">
                      {selectedEmployeeDetail.hasSignedTardinessPledge ? 'تم توقيع تعهد تأخير' : 'لم يوقع تعهد'}
                    </p>
                    {selectedEmployeeDetail.tardinessPledgeDate && (
                      <p className="text-[10px] text-slate-500">تاريخ التوقيع: {selectedEmployeeDetail.tardinessPledgeDate}</p>
                    )}
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleSendPledgeSMS(selectedEmployeeDetail)}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors border border-amber-200"
                  >
                    <PhoneCall className="w-3.5 h-3.5" />
                    <span>رسالة نصية</span>
                  </button>
                  <button
                    onClick={() => handleSendPledgeEmail(selectedEmployeeDetail)}
                    className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors border border-rose-200"
                  >
                    <MailCheck className="w-3.5 h-3.5" />
                    <span>تنبيه بريدي</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Issued Notices History */}
            {(() => {
              const list = noticesByEmployee[selectedEmployeeDetail.id] || [];
              const types: IssuedNoticeType[] = ['warning', 'no_checkout', 'deduction', 'general'];
              return (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-emerald-600" />
                      <span>الخطابات الصادرة للموظف ({list.length})</span>
                      {(certificatesByEmployee[selectedEmployeeDetail.id]?.length || 0) > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px]">
                          شهادات شكر ×{certificatesByEmployee[selectedEmployeeDetail.id].length}
                        </span>
                      )}
                    </h4>
                    <button
                      onClick={() => setCertificateEmployeeId(selectedEmployeeDetail.id)}
                      className="flex items-center gap-1.5 text-xs bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg transition-colors shadow-sm font-bold"
                    >
                      <Award className="w-3.5 h-3.5" />
                      <span>شهادة شكر</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
                    {types.map(t => (
                      <div key={t} className={`p-2 rounded-xl border text-center ${t === 'deduction' ? 'bg-rose-50 border-rose-200' : t === 'no_checkout' ? 'bg-purple-50 border-purple-200' : 'bg-amber-50 border-amber-200'}`}>
                        <p className="text-lg font-bold text-slate-900 tabular-nums">{countNotices(list, t)}</p>
                        <p className="text-[10px] text-slate-600 font-medium">{ISSUED_NOTICE_LABELS[t]}</p>
                      </div>
                    ))}
                  </div>
                  {list.length === 0 ? (
                    <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-xl p-3 text-center">
                      لم يصدر لهذا الموظف أي خطاب منذ تفعيل سجل الخطابات.
                    </p>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-x-auto">
                      <table className="w-full text-right text-[11px]">
                        <thead className="bg-slate-50 text-slate-500">
                          <tr>
                            <th className="p-2 font-bold">تاريخ الخطاب</th>
                            <th className="p-2 font-bold">النوع</th>
                            <th className="p-2 font-bold">رقم القيد</th>
                            <th className="p-2 font-bold">الفترة</th>
                            <th className="p-2 font-bold">الإرسال</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {list.map(n => (
                            <tr key={n.id}>
                              <td className="p-2 tabular-nums whitespace-nowrap">{n.issueDate}</td>
                              <td className="p-2 font-bold whitespace-nowrap">{ISSUED_NOTICE_LABELS[n.type]}</td>
                              <td className="p-2 tabular-nums whitespace-nowrap" dir="ltr">{n.referenceNumber}</td>
                              <td className="p-2 whitespace-nowrap">{n.period}{n.totalLateMinutes !== undefined ? ` (${formatMinutes(n.totalLateMinutes)})` : ''}</td>
                              <td className="p-2 whitespace-nowrap">{n.channel === 'print' ? 'طباعة' : 'واتساب'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Attendance History */}
            <div>
              <div className="flex justify-between items-center mb-2">
                <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-emerald-600" />
                  <span>سجل التأخيرات الصباحية الأخير</span>
                </h4>
                {attendanceRecords.filter(r => r.employeeId === selectedEmployeeDetail.id).length > 0 && (
                  <button
                    onClick={() => setIsEmployeePrintModalOpen(true)}
                    className="flex items-center gap-1.5 text-xs bg-white border border-slate-200 px-3 py-1.5 rounded-lg text-slate-700 hover:bg-slate-50 transition-colors shadow-sm font-bold"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة السجل</span>
                  </button>
                )}
              </div>
              <div className="space-y-1.5 text-xs">
                {attendanceRecords.filter(r => r.employeeId === selectedEmployeeDetail.id).length > 0 ? (
                  attendanceRecords
                    .filter(r => r.employeeId === selectedEmployeeDetail.id)
                    .map(record => (
                      <div key={record.id} className="flex justify-between items-center p-2.5 bg-slate-50 rounded-xl border border-slate-100">
                        <div>
                          <span className="font-bold text-slate-800">{record.date}</span>
                          <span className="text-slate-500 mx-2">وقت الوصول: {record.arrivalTime}</span>
                          {record.departureTime && (
                            <span className="text-slate-500 ml-2">
                              الانصراف: {to12h(record.departureTime)} {record.status === 'no_checkout' ? '(تلقائي)' : ''}
                            </span>
                          )}
                          {record.reasonDetails && (
                            <span className="text-slate-500 text-[11px]">({record.reasonDetails})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {record.status === 'no_checkout' ? (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                              عدم تسجيل انصراف
                            </span>
                          ) : (
                            <>
                              <span className="font-bold text-amber-700">{formatMinutes(record.delayMinutes)}</span>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                record.isApproved ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                              }`}>
                                {record.isApproved ? 'مقبول العذر' : 'غير مقبول'}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="text-xs text-slate-400 italic">لا يوجد أي تسجيلات تأخير لهذا الموظف.</p>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedEmployeeDetail(null)}
                className="px-5 py-2 bg-emerald-700 text-white rounded-xl text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Noor System Import Modal */}
      {isNoorModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex justify-between items-start pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-100/80 text-emerald-800 flex items-center justify-center font-bold">
                  <Sparkles className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                    استيراد بيانات المعلمين والموظفين من نظام نور 🇸🇦
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    انسخ الجدول مباشرة من نظام نور أو قم برفع ملف Excel / CSV لاستخراج الأسماء والتخصصات والسجلات فوراً.
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsNoorModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Steps & Instructions */}
            <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-4 text-xs space-y-2 text-emerald-950">
              <div className="font-bold flex items-center gap-1.5 text-emerald-800">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>كيفية الاستيراد السريع من نظام نور:</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-700 font-medium pr-1">
                <li>افتح صفحة (شؤون المعلمين / بيانات شاغلي الوظائف التعليمية) في نظام نور.</li>
                <li>حدد جدول البيانات وقم بنسخه (Ctrl+C) ثم الصقه مباشرة في الصندوق أدناه.</li>
                <li>أو قم برفع ملف CSV / Excel المصدر من نظام نور تلقائياً.</li>
              </ul>
            </div>

            {/* Quick Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <label className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer transition-colors flex items-center gap-1.5 border border-slate-200">
                  <Upload className="w-4 h-4 text-emerald-600" />
                  <span>رفع ملف CSV / Excel</span>
                  <input
                    type="file"
                    accept=".csv,.txt,.tsv,.xlsx"
                    onChange={handleFileUploadNoor}
                    className="hidden"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleLoadNoorSample}
                  className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 border border-slate-200"
                  title="تحميل صيغة تجريبية لمعاينة الآلية"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  <span>تحميل نموذج تجريبي</span>
                </button>
              </div>

              {noorResult && (
                <span className="text-xs font-bold text-emerald-700 bg-emerald-100/80 px-3 py-1 rounded-lg border border-emerald-200">
                  تم التعرف على {noorResult.successCount} موظف
                </span>
              )}
            </div>

            {/* Raw Text Box */}
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                الصق النص المنسوخ من نظام نور هنا:
              </label>
              <textarea
                rows={4}
                value={noorRawText}
                onChange={e => handleParseNoorInput(e.target.value)}
                placeholder="السجل المدني	اسم الموظف	الوظيفة	التخصص	الجوال...&#10;1098765432	سعد القحطاني	معلم	اللغة العربية	0501234567"
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all text-slate-800"
              />
            </div>

            {/* Parse Warnings if any */}
            {noorResult && noorResult.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 space-y-1">
                {noorResult.warnings.map((warn, wIdx) => (
                  <p key={wIdx} className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{warn}</span>
                  </p>
                ))}
              </div>
            )}

            {/* Parsed Employees Table Preview */}
            {noorResult && noorResult.importedEmployees.length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-800 block">معاينة البيانات المستخرجة قبل الاعتماد:</label>
                <div className="max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-100 text-slate-700 font-bold sticky top-0 border-b border-slate-200">
                      <tr>
                        <th className="p-2.5">السجل / الهوية</th>
                        <th className="p-2.5">الاسم الكامل</th>
                        <th className="p-2.5">الوظيفة</th>
                        <th className="p-2.5">التخصص / المادة</th>
                        <th className="p-2.5">النصاب</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {noorResult.importedEmployees.map((emp, idx) => (
                        <tr key={idx} className="hover:bg-white transition-colors">
                          <td className="p-2.5 font-mono text-slate-600 font-medium">{emp.nationalId}</td>
                          <td className="p-2.5 font-bold text-slate-900">{emp.name}</td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              {ROLE_LABELS[emp.role]}
                            </span>
                          </td>
                          <td className="p-2.5 font-semibold text-emerald-700">{emp.subject}</td>
                          <td className="p-2.5 font-bold text-slate-800">{emp.maxPeriodsPerWeek} حصة</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsNoorModalOpen(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
              >
                إلغاء
              </button>

              <button
                type="button"
                disabled={!noorResult || noorResult.importedEmployees.length === 0}
                onClick={handleApplyNoorImport}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-40 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md"
              >
                <CheckCheck className="w-4 h-4" />
                <span>اعتماد واستيراد ({noorResult?.importedEmployees.length || 0}) موظف</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {isMessageModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="font-extrabold text-slate-900 text-lg flex items-center gap-2">
                {messageType === 'whatsapp' ? 'إرسال رسالة واتساب' : 'إرسال رسالة نصية SMS'}
                <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
                  {selectedEmployeeIds.length} مستلم
                </span>
              </h3>
              <button onClick={() => setIsMessageModalOpen(false)} className="text-slate-400 hover:text-slate-700 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="text-sm font-bold text-slate-800 block mb-2">نص الرسالة</label>
                <textarea
                  value={messageBody}
                  onChange={e => setMessageBody(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl p-3 h-32 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 resize-none text-sm"
                  placeholder="اكتب رسالتك هنا..."
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  onClick={() => setIsMessageModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-bold transition-colors"
                >
                  إلغاء
                </button>
                <button
                  onClick={() => {
                    const selectedEmps = employees.filter(e => selectedEmployeeIds.includes(e.id) && e.phone);
                    if (selectedEmps.length === 0) {
                      alert('لا يوجد أرقام جوال صحيحة للموظفين المحددين.');
                      return;
                    }
                    if (!messageBody.trim()) {
                      alert('الرجاء كتابة نص الرسالة.');
                      return;
                    }
                    if (messageType === 'sms') {
                      const phones = selectedEmps.map(e => e.phone).join(',');
                      window.location.href = `sms:${phones}?body=${encodeURIComponent(messageBody)}`;
                    } else {
                      if (selectedEmps.length > 5) {
                         alert('نظراً لقيود المتصفح، لا يمكن فتح أكثر من 5 نوافذ واتساب دفعة واحدة. يرجى إرسال SMS للعدد الكبير.');
                         return;
                      }
                      selectedEmps.forEach(emp => {
                        const phone = emp.phone.replace(/\D/g, '');
                        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(messageBody)}`, '_blank');
                      });
                    }
                    setIsMessageModalOpen(false);
                    setMessageBody('');
                    setSelectedEmployeeIds([]);
                  }}
                  className={`px-6 py-2 text-white rounded-xl text-sm font-bold transition-colors shadow-md ${messageType === 'whatsapp' ? 'bg-[#25D366] hover:bg-[#1ebd57]' : 'bg-blue-600 hover:bg-blue-700'}`}
                >
                  إرسال
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {certificateEmployeeId && (
        <ThankYouCertificateModal
          isOpen={!!certificateEmployeeId}
          onClose={() => setCertificateEmployeeId(null)}
          employees={employees}
          settings={settings}
          defaultEmployeeId={certificateEmployeeId}
        />
      )}

      {selectedEmployeeDetail && (
        <PrintPreviewModal
          isOpen={isEmployeePrintModalOpen}
          onClose={() => setIsEmployeePrintModalOpen(false)}
          title={`سجل التأخيرات الصباحية - ${selectedEmployeeDetail.name}`}
          subtitle={`المسمى الوظيفي: ${ROLE_LABELS[selectedEmployeeDetail.role]} | إجمالي التعهدات: ${selectedEmployeeDetail.hasSignedTardinessPledge ? 'تم التوقيع' : 'لم يوقع'}`}
          settings={settings}
        >
          <div className="space-y-4">
            <table className="w-full text-right border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 font-bold">
                  <th className="p-2 border border-slate-200">التاريخ</th>
                  <th className="p-2 border border-slate-200">الحالة</th>
                  <th className="p-2 border border-slate-200">وقت الوصول</th>
                  <th className="p-2 border border-slate-200">وقت الانصراف</th>
                  <th className="p-2 border border-slate-200">دقائق التأخير</th>
                  <th className="p-2 border border-slate-200">السبب/ملاحظات</th>
                </tr>
              </thead>
              <tbody>
                {attendanceRecords.filter(r => r.employeeId === selectedEmployeeDetail.id).map(record => (
                  <tr key={record.id}>
                    <td className="p-2 border border-slate-200">{record.date}</td>
                    <td className="p-2 border border-slate-200 font-bold">
                      {record.status === 'no_checkout' ? (
                        <span className="text-purple-700">عدم تسجيل انصراف</span>
                      ) : (
                        STATUS_LABELS[record.status]?.label || record.status
                      )}
                    </td>
                    <td className="p-2 border border-slate-200">{record.arrivalTime}</td>
                    <td className="p-2 border border-slate-200">
                      {record.departureTime 
                        ? `${to12h(record.departureTime)} ${record.status === 'no_checkout' ? '(تلقائي)' : ''}`
                        : (record.status === 'no_checkout' ? 'لم يسجل' : '-')}
                    </td>
                    <td className="p-2 border border-slate-200 font-bold text-amber-700">{formatMinutes(record.delayMinutes)}</td>
                    <td className="p-2 border border-slate-200">{record.reasonDetails || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PrintPreviewModal>
      )}

      {/* Delete Confirmation Modal: الأرشفة هي الخيار الافتراضي، والحذف لا يمس سجل الحضور */}
      {employeeToDelete && (() => {
        const emp = employees.find(e => e.id === employeeToDelete);
        const recordsCount = attendanceRecords.filter(r => r.employeeId === employeeToDelete).length;
        const alreadyInactive = emp?.status === 'inactive';
        return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 text-center space-y-4 shadow-xl">
            <div className="w-16 h-16 bg-rose-50 rounded-full flex items-center justify-center mx-auto text-rose-600 mb-2">
              <Trash2 className="w-8 h-8" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100">إزالة الموظف{emp ? `: ${emp.name}` : ''}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {alreadyInactive
                ? 'الموظف غير نشط حالياً. الحذف يزيل بطاقته وحصصه من الجدول فقط.'
                : 'ننصح بنقله إلى «غير نشط»: يختفي من التسجيل اليومي ويبقى كل سجله محفوظاً، ويمكن إعادة تفعيله لاحقاً.'}
            </p>
            {recordsCount > 0 && (
              <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg p-2">
                سجل الحضور والتأخير لهذا الموظف ({recordsCount} سجل) يبقى محفوظاً في الحالتين.
              </p>
            )}
            <div className="flex flex-col gap-2 pt-2">
              {!alreadyInactive && (
                <button
                  onClick={() => {
                    onDeleteEmployee(employeeToDelete, 'archive');
                    setEmployeeToDelete(null);
                  }}
                  className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-xl transition-colors shadow-md"
                >
                  نقل إلى «غير نشط» (موصى به)
                </button>
              )}
              <button
                onClick={() => {
                  onDeleteEmployee(employeeToDelete, 'delete');
                  setEmployeeToDelete(null);
                }}
                className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-xl transition-colors"
              >
                حذف البطاقة نهائياً
              </button>
              <button
                onClick={() => setEmployeeToDelete(null)}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold rounded-xl transition-colors"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
        );
      })()}
    </div>
  );
};
