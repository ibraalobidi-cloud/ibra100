import { Employee, EmployeeRole } from '../types';

export interface NoorImportResult {
  successCount: number;
  skippedCount: number;
  importedEmployees: Omit<Employee, 'id' | 'joinedDate'>[];
  warnings: string[];
}

/**
 * Normalizes Arabic column headers for smart matching with Noor export variations
 */
function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, '');
}

/**
 * Maps Noor job titles to internal EmployeeRole
 */
export function mapNoorRole(jobTitle: string): EmployeeRole {
  const normalized = (jobTitle || '').trim().toLowerCase();
  
  if (normalized.includes('تربية خاصة') || normalized.includes('تربيه خاصه') || normalized.includes('صعوبات') || normalized.includes('فكري') || normalized.includes('توحد') || normalized.includes('عوق')) {
    return 'special_education';
  }
  if (normalized.includes('وكيل') || normalized.includes('وكيله') || normalized.includes('وكيلة')) {
    return 'vice_principal';
  }
  if (normalized.includes('مرشد') || normalized.includes('مرشده') || normalized.includes('مرشدة') || normalized.includes('توجيه') || normalized.includes('موجه طلابي') || normalized.includes('موجهة')) {
    return 'student_counselor';
  }
  if (normalized.includes('معلمه') || normalized.includes('معلمة') || normalized.includes('استاذه') || normalized.includes('أستاذة')) {
    return 'teacher_f';
  }
  if (normalized.includes('ادارية') || normalized.includes('إدارية') || normalized.includes('كاتبة')) {
    return 'admin_f';
  }
  if (normalized.includes('اداري') || normalized.includes('إداري') || normalized.includes('مدير') || normalized.includes('كاتب')) {
    return 'admin_m';
  }
  
  // Default fallback for teachers
  return 'teacher_m';
}

/**
 * Parses raw pasted text or CSV content exported from Saudi Noor system
 */
export function parseNoorData(
  rawData: string,
  existingEmployees: Employee[] = []
): NoorImportResult {
  const warnings: string[] = [];
  const importedEmployees: Omit<Employee, 'id' | 'joinedDate'>[] = [];
  const existingNationalIds = new Set(existingEmployees.map(e => e.nationalId.trim()));

  if (!rawData || !rawData.trim()) {
    return {
      successCount: 0,
      skippedCount: 0,
      importedEmployees: [],
      warnings: ['النص أو الملف المدخل فارغ. يرجى لصق بيانات نظام نور أو رفع ملف CSV/Excel.'],
    };
  }

  // Split into lines
  const lines = rawData
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  if (lines.length === 0) {
    return {
      successCount: 0,
      skippedCount: 0,
      importedEmployees: [],
      warnings: ['لم يتم العثور على أسطر بيانات صالحة.'],
    };
  }

  // Detect delimiter (Tab, Comma, Semicolon, or Multiple Spaces)
  const firstLine = lines[0];
  let delimiter: string | RegExp = '\t';
  if (firstLine.includes('\t')) {
    delimiter = '\t';
  } else if (firstLine.includes(',')) {
    delimiter = ',';
  } else if (firstLine.includes(';')) {
    delimiter = ';';
  } else {
    delimiter = /\s{2,}/; // double space tab fallback
  }

  // Check if line 0 is a header line
  const headersRaw = firstLine.split(delimiter).map(h => h.replace(/^["']|["']$/g, '').trim());
  const headersNormalized = headersRaw.map(normalizeHeader);

  let idIdx = -1;
  let nameIdx = -1;
  let roleIdx = -1;
  let subjectIdx = -1;
  let deptIdx = -1;
  let phoneIdx = -1;
  let emailIdx = -1;
  let quotaIdx = -1;

  headersNormalized.forEach((h, idx) => {
    if (h.includes('سجل') || h.includes('هويه') || h.includes('رقموظيفي') || h.includes('الرقم') || h.includes('السجل')) {
      if (idIdx === -1) idIdx = idx;
    } else if (h.includes('اسم') || h.includes('معلم') || h.includes('موظف')) {
      if (nameIdx === -1) nameIdx = idx;
    } else if (h.includes('وظيفه') || h.includes('مسمى') || h.includes('دور') || h.includes('عمل')) {
      if (roleIdx === -1) roleIdx = idx;
    } else if (h.includes('تخصص') || h.includes('ماده') || h.includes('مادة') || h.includes('تدريس')) {
      if (subjectIdx === -1) subjectIdx = idx;
    } else if (h.includes('قسم') || h.includes('مرحله') || h.includes('مدرسة')) {
      if (deptIdx === -1) deptIdx = idx;
    } else if (h.includes('جوال') || h.includes('هاتف') || h.includes('تلفون')) {
      if (phoneIdx === -1) phoneIdx = idx;
    } else if (h.includes('بريد') || h.includes('ايميل') || h.includes('إيميل')) {
      if (emailIdx === -1) emailIdx = idx;
    } else if (h.includes('نصاب') || h.includes('حصص') || h.includes('ساعات')) {
      if (quotaIdx === -1) quotaIdx = idx;
    }
  });

  const hasHeaderRow = nameIdx !== -1 || idIdx !== -1 || roleIdx !== -1;
  const startRowIndex = hasHeaderRow ? 1 : 0;

  // Fallback index mapping if headers weren't found clearly
  if (!hasHeaderRow) {
    idIdx = 0;
    nameIdx = 1;
    roleIdx = 2;
    subjectIdx = 3;
    deptIdx = 4;
    phoneIdx = 5;
  }

  let skippedCount = 0;

  for (let i = startRowIndex; i < lines.length; i++) {
    const row = lines[i].split(delimiter).map(cell => cell.replace(/^["']|["']$/g, '').trim());
    if (row.length === 0 || row.every(c => !c)) continue;

    const rawName = nameIdx >= 0 && row[nameIdx] ? row[nameIdx] : '';
    const rawId = idIdx >= 0 && row[idIdx] ? row[idIdx] : '';
    const rawRole = roleIdx >= 0 && row[roleIdx] ? row[roleIdx] : 'معلم';
    const rawSubject = subjectIdx >= 0 && row[subjectIdx] ? row[subjectIdx] : 'عام';
    const rawDept = deptIdx >= 0 && row[deptIdx] ? row[deptIdx] : 'قسم التعليم';
    const rawPhone = phoneIdx >= 0 && row[phoneIdx] ? row[phoneIdx] : '';
    const rawEmail = emailIdx >= 0 && row[emailIdx] ? row[emailIdx] : '';
    const rawQuota = quotaIdx >= 0 && row[quotaIdx] ? parseInt(row[quotaIdx], 10) : 24;

    // Must have a valid name
    if (!rawName || rawName.length < 2) {
      skippedCount++;
      continue;
    }

    // Generate national ID if missing
    const nationalId = rawId || `10${Math.floor(100000000 + Math.random() * 900000000)}`;

    // Skip duplicate national IDs if already present
    if (existingNationalIds.has(nationalId)) {
      warnings.push(`تم تخطي الموظف (${rawName}) لأن السجل المدني (${nationalId}) مسجل مسبقاً.`);
      skippedCount++;
      continue;
    }

    existingNationalIds.add(nationalId);

    const mappedRole = mapNoorRole(rawRole);
    const validQuota = !isNaN(rawQuota) && rawQuota > 0 ? Math.min(24, rawQuota) : 24;

    importedEmployees.push({
      nationalId,
      name: rawName,
      role: mappedRole,
      subject: rawSubject || 'اللغة العربية',
      phone: rawPhone || `05${Math.floor(10000000 + Math.random() * 90000000)}`,
      email: rawEmail || `${nationalId}@school.edu.sa`,
      maxPeriodsPerWeek: validQuota,
      status: 'active',
      avatarColor: 'bg-emerald-700',
    });
  }

  return {
    successCount: importedEmployees.length,
    skippedCount,
    importedEmployees,
    warnings,
  };
}

/**
 * Returns a downloadable Noor sample CSV string for users to test or structure their data
 */
export function getNoorSampleCSV(): string {
  return `السجل المدني,اسم الموظف,الوظيفة,التخصص,رقم الجوال,البريد الإلكتروني,نصاب الحصص
,   ,معلم,اللغة العربية,,,,18
,   ,معلم,,,,,20
,   ,وكيل,إدارة مدرسية,,,,0
, ,معلمة,العلوم,,,,16
,,موجه طلابي,توجيه وإرشاد,,,,0`;
}
