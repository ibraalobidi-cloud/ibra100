import { SchoolStage } from '../types';

/**
 * توحيد أسماء المواد: «رياضيات» و«الرياضيات» مادة واحدة، و«دين» = «الدراسات الإسلامية»، وهكذا.
 * يستخدمه التوزيع الذكي وفلتر المرحلة حتى يطابق تخصص المعلم كما كُتب في بياناته.
 */
export type SubjectKey =
  | 'islamic' | 'arabic' | 'math' | 'science' | 'physics' | 'chemistry' | 'biology'
  | 'english' | 'social' | 'digital' | 'art' | 'pe' | 'critical';

export const SUBJECT_LABELS: Record<SubjectKey, string> = {
  islamic: 'الدراسات الإسلامية',
  arabic: 'اللغة العربية',
  math: 'الرياضيات',
  science: 'العلوم',
  physics: 'الفيزياء',
  chemistry: 'الكيمياء',
  biology: 'الأحياء',
  english: 'اللغة الإنجليزية',
  social: 'الدراسات الاجتماعية',
  digital: 'المهارات الرقمية',
  art: 'التربية الفنية',
  pe: 'التربية البدنية',
  critical: 'التفكير الناقد',
};

export const CORE_SUBJECT_KEYS: SubjectKey[] = ['islamic', 'arabic', 'math', 'science', 'physics', 'chemistry', 'biology', 'english'];

/** إزالة التشكيل والتطويل وتوحيد الهمزات والتاء المربوطة والألف المقصورة والمسافات */
export const normalizeArabicText = (text: string): string =>
  (text || '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, '')
    .toLowerCase();

// الكلمات الدالة على كل مادة (بعد التوحيد). الترتيب مهم: الأدق أولاً.
const SUBJECT_KEYWORDS: [SubjectKey, string[]][] = [
  ['physics', ['فيزياء']],
  ['chemistry', ['كيمياء']],
  ['biology', ['احياء', 'بيولوجي']],
  ['critical', ['تفكير']],
  ['digital', ['حاسب', 'رقمي', 'تقنيه', 'كمبيوتر', 'معلوماتيه']],
  ['english', ['انجليزي', 'انقليزي', 'english']],
  ['islamic', ['دين', 'اسلامي', 'قران', 'توحيد', 'فقه', 'حديث', 'تفسير', 'تجويد', 'شرعي']],
  ['arabic', ['عربي', 'لغتي', 'نحو', 'ادب', 'كفاياتلغويه', 'لغويه']],
  ['math', ['رياضيات', 'رياضه']],
  ['science', ['علوم']],
  ['social', ['اجتماعي', 'جغرافيا', 'تاريخ', 'وطنيه']],
  ['art', ['فنيه', 'رسم', 'فنون']],
  ['pe', ['بدنيه', 'رياضهبدنيه', 'لياقه']],
];

/** يعيد مفتاح المادة الموحّد، أو null إذا لم تُعرف (مثل «صعوبات تعلم») */
export const getSubjectKey = (subject?: string): SubjectKey | null => {
  const n = normalizeArabicText(subject || '');
  if (!n) return null;
  // «التربية البدنية» تُفحص قبل «الرياضيات» لأن «رياضة» قد ترد فيها
  if (n.includes('بدنيه')) return 'pe';
  for (const [key, words] of SUBJECT_KEYWORDS) {
    if (words.some(w => n.includes(w))) return key;
  }
  return null;
};

/** هل المادتان مادة واحدة؟ (مثلاً «رياضيات» و«الرياضيات») */
export const isSameSubject = (a?: string, b?: string): boolean => {
  const ka = getSubjectKey(a);
  const kb = getSubjectKey(b);
  if (ka && kb) return ka === kb;
  return normalizeArabicText(a || '') === normalizeArabicText(b || '');
};

/** عدد الحصص الأسبوعية لكل مادة في كل مرحلة (35 حصة = 5 أيام × 7 حصص) */
export const STAGE_WEEKLY_PLAN: Record<SchoolStage, { key: SubjectKey; count: number }[]> = {
  'ابتدائي': [
    { key: 'arabic', count: 8 },
    { key: 'math', count: 6 },
    { key: 'islamic', count: 5 },
    { key: 'science', count: 4 },
    { key: 'english', count: 3 },
    { key: 'pe', count: 3 },
    { key: 'social', count: 2 },
    { key: 'digital', count: 2 },
    { key: 'art', count: 2 },
  ],
  'متوسط': [
    { key: 'math', count: 6 },
    { key: 'arabic', count: 5 },
    { key: 'islamic', count: 5 },
    { key: 'science', count: 5 },
    { key: 'english', count: 4 },
    { key: 'social', count: 3 },
    { key: 'digital', count: 2 },
    { key: 'pe', count: 2 },
    { key: 'art', count: 2 },
    { key: 'critical', count: 1 },
  ],
  'ثانوي': [
    { key: 'math', count: 6 },
    { key: 'arabic', count: 5 },
    { key: 'english', count: 4 },
    { key: 'islamic', count: 4 },
    { key: 'physics', count: 3 },
    { key: 'chemistry', count: 3 },
    { key: 'biology', count: 3 },
    { key: 'social', count: 2 },
    { key: 'digital', count: 2 },
    { key: 'pe', count: 2 },
    { key: 'critical', count: 1 },
  ],
};

/** هل يُعرض هذا المعلم ضمن مرحلة معيّنة؟ (المواد غير المعروفة مثل «صعوبات تعلم» تظهر في كل المراحل) */
export const teacherFitsStage = (subject: string | undefined, stage: 'all' | SchoolStage): boolean => {
  if (stage === 'all') return true;
  const key = getSubjectKey(subject);
  if (!key) return true;
  return (STAGE_WEEKLY_PLAN[stage] || []).some(p => p.key === key);
};
