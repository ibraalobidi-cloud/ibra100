import { useEffect, useRef, useState } from 'react';
import { collection, deleteField, doc, onSnapshot, query, where, writeBatch } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { getDataOwnerId, useDataOwnerId } from '../lib/dataOwner';
import { clearSaveError, reportSaveError } from '../lib/saveStatus';
import { MorningAttendanceRecord } from '../types';

/**
 * تخزين سجلات الحضور والتأخير على شكل أجزاء صغيرة (كل ربع شهر تقريباً في وثيقة مستقلة)
 * بدلاً من وثيقة واحدة كبيرة، لأن Firestore لا يقبل وثيقة أكبر من 1 ميغابايت.
 *
 * - كل سجل يُحفظ داخل وثيقة جزئه باسم معرّفه، ويُكتب السجل المعدَّل وحده فقط،
 *   فلا يمسح جهازٌ تعديلات جهاز آخر عند التسجيل في نفس الوقت.
 * - الوثيقة القديمة (attendanceRecords) لا تُحذف ولا تُعدَّل بياناتها أبداً:
 *   تُنسخ سجلاتها إلى الأجزاء الجديدة مرة واحدة، ويُضاف لها فقط علامة "تم النقل"،
 *   وتبقى نسخة احتياطية كما هي.
 */

const STORE_KEY = 'attendanceRecords';
const LEGACY_DOC_ID = 'attendanceRecords';
const BUCKET_KIND = 'attendance_bucket';

type RecordsMap = Record<string, MorningAttendanceRecord>;

interface BucketDoc {
  records: RecordsMap;
  tombstones: Record<string, unknown>;
  trash: Record<string, TrashEntry>;
}

/** سجل محذوف في سلة المحذوفات (يبقى 30 يوماً ويمكن استرجاعه) */
export interface TrashEntry {
  record: MorningAttendanceRecord;
  deletedAt: string;
  deletedBy?: string;
}

export interface TrashItem extends TrashEntry {
  id: string;
  bucketId: string;
  daysLeft: number;
}

export const TRASH_RETENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

interface LegacyDoc {
  records: MorningAttendanceRecord[];
  migrated: boolean;
}

/** اسم الجزء الذي يُحفظ فيه السجل حسب تاريخه: attendance_2026-12_1 … _4 */
export const bucketIdForDate = (date: string | undefined): string => {
  const m = /^(\d{4}-\d{2})-(\d{2})/.exec(date || '');
  if (!m) return 'attendance_undated';
  const day = Number(m[2]);
  const part = day <= 7 ? 1 : day <= 14 ? 2 : day <= 21 ? 3 : 4;
  return `attendance_${m[1]}_${part}`;
};

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

const sortRecords = (list: MorningAttendanceRecord[]) =>
  list.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    const ai = String(a.id || '');
    const bi = String(b.id || '');
    return ai < bi ? 1 : ai > bi ? -1 : 0;
  });

/** دمج الأجزاء الجديدة مع الوثيقة القديمة (إن لم تُنقل بعد) في قائمة واحدة */
const buildView = (buckets: Map<string, BucketDoc>, legacy: LegacyDoc | null) => {
  const byId = new Map<string, MorningAttendanceRecord>();
  const tomb = new Set<string>();
  buckets.forEach(b => {
    Object.keys(b.tombstones || {}).forEach(id => tomb.add(id));
  });
  buckets.forEach(b => {
    Object.entries(b.records || {}).forEach(([id, rec]) => {
      // السجل المحذوف لا يعود (إعادة إضافة نفس السجل تزيل علامة الحذف في نفس عملية الحفظ)
      if (tomb.has(id)) return;
      if (rec && typeof rec === 'object') byId.set(id, { ...rec, id });
    });
  });

  const legacyMissing: MorningAttendanceRecord[] = [];
  if (legacy && !legacy.migrated) {
    for (const r of legacy.records) {
      if (!r || !r.id || byId.has(r.id) || tomb.has(r.id)) continue;
      legacyMissing.push(r);
    }
  }
  const all = [...byId.values(), ...legacyMissing];
  // سلة المحذوفات: ما لم يُسترجع بعد ولم تمضِ عليه 30 يوماً
  const trash: TrashItem[] = [];
  const expired: { bucketId: string; id: string }[] = [];
  const now = Date.now();
  buckets.forEach((b, bucketId) => {
    Object.entries(b.trash || {}).forEach(([id, entry]) => {
      if (!entry || !entry.record || byId.has(id)) return;
      const age = now - (Date.parse(entry.deletedAt) || now);
      const daysLeft = Math.ceil((TRASH_RETENTION_DAYS * DAY_MS - age) / DAY_MS);
      if (daysLeft <= 0) {
        expired.push({ bucketId, id });
        return;
      }
      trash.push({ ...entry, record: { ...entry.record, id }, id, bucketId, daysLeft });
    });
  });
  trash.sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));

  return { records: sortRecords(all), legacyMissing, trash, expired };
};

export function useAttendanceStore(getInitialValue: () => MorningAttendanceRecord[]) {
  const ownerId = useDataOwnerId();
  const storageIdFor = (uid: string) => getDataOwnerId() || uid;

  const [state, setState] = useState<MorningAttendanceRecord[]>(() => {
    const u = auth.currentUser;
    if (u) {
      try {
        const cached = localStorage.getItem(`school_${STORE_KEY}_${storageIdFor(u.uid)}`);
        if (cached) return JSON.parse(cached);
      } catch {
        // ignore
      }
    }
    return getInitialValue();
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [trash, setTrash] = useState<TrashItem[]>([]);

  const currentRef = useRef<MorningAttendanceRecord[]>(state);
  const storageIdRef = useRef<string | null>(null);

  useEffect(() => {
    let unsubBuckets: (() => void) | undefined;
    let unsubLegacy: (() => void) | undefined;

    const stopListeners = () => {
      if (unsubBuckets) unsubBuckets();
      if (unsubLegacy) unsubLegacy();
      unsubBuckets = undefined;
      unsubLegacy = undefined;
    };

    const unsubAuth = onAuthStateChanged(auth, user => {
      stopListeners();

      if (!user) {
        storageIdRef.current = null;
        const init = getInitialValue();
        currentRef.current = init;
        setState(init);
        setIsLoaded(true);
        return;
      }

      const storageId = storageIdFor(user.uid);
      storageIdRef.current = storageId;
      const cacheKey = `school_${STORE_KEY}_${storageId}`;

      try {
        const cached = localStorage.getItem(cacheKey);
        const initial = cached ? JSON.parse(cached) : getInitialValue();
        currentRef.current = initial;
        setState(initial);
      } catch {
        const init = getInitialValue();
        currentRef.current = init;
        setState(init);
      }

      const buckets = new Map<string, BucketDoc>();
      let legacy: LegacyDoc | null = null;
      let bucketsReady = false;
      let legacyReady = false;
      let migrating = false;

      const publish = () => {
        if (!bucketsReady || !legacyReady) return;
        if (storageIdRef.current !== storageId) return;
        const { records, legacyMissing, trash: trashItems, expired } = buildView(buckets, legacy);
        currentRef.current = records;
        setState(records);
        setTrash(trashItems);
        // إزالة ما مضى عليه أكثر من 30 يوماً في السلة (الفشل هنا لا يضر: يبقى مخفياً)
        if (expired.length > 0) purgeTrash(storageId, expired).catch(() => {});
        setIsLoaded(true);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(records));
        } catch {
          // ignore
        }

        // نسخ سجلات الوثيقة القديمة إلى الأجزاء الجديدة (مرة واحدة، بدون حذف أي شيء)
        if (legacy && !legacy.migrated && !migrating) {
          migrating = true;
          migrateLegacy(storageId, legacyMissing)
            .catch(err => {
              // المعلم لا يملك صلاحية الكتابة: تبقى البيانات معروضة من الوثيقة القديمة
              console.warn('Attendance migration skipped:', err);
            })
            .finally(() => {
              migrating = false;
            });
        }
      };

      const bucketsQuery = query(
        collection(db, 'users', storageId, 'school_data'),
        where('kind', '==', BUCKET_KIND)
      );
      unsubBuckets = onSnapshot(
        bucketsQuery,
        snap => {
          buckets.clear();
          snap.forEach(d => {
            const data = d.data() || {};
            buckets.set(d.id, {
              records: (data.records as RecordsMap) || {},
              tombstones: (data.tombstones as Record<string, unknown>) || {},
              trash: (data.trash as Record<string, TrashEntry>) || {},
            });
          });
          bucketsReady = true;
          publish();
        },
        err => {
          console.warn('Attendance buckets listen error:', err);
          bucketsReady = true;
          publish();
        }
      );

      unsubLegacy = onSnapshot(
        doc(db, 'users', storageId, 'school_data', LEGACY_DOC_ID),
        snap => {
          if (snap.exists()) {
            const data = snap.data() || {};
            legacy = {
              records: Array.isArray(data.data) ? (data.data as MorningAttendanceRecord[]) : [],
              migrated: data.migratedToBuckets === true,
            };
          } else {
            legacy = null;
          }
          legacyReady = true;
          publish();
        },
        err => {
          console.warn('Attendance legacy listen error:', err);
          legacyReady = true;
          publish();
        }
      );
    });

    return () => {
      unsubAuth();
      stopListeners();
    };
  }, [ownerId]);

  const setRecords = (
    newValue: MorningAttendanceRecord[] | ((prev: MorningAttendanceRecord[]) => MorningAttendanceRecord[])
  ) => {
    const prev = currentRef.current;
    const next = typeof newValue === 'function' ? newValue(prev) : newValue;
    currentRef.current = next;
    setState(next);

    const storageId = storageIdRef.current;
    if (!storageId || !auth.currentUser) return;

    try {
      localStorage.setItem(`school_${STORE_KEY}_${storageId}`, JSON.stringify(next));
    } catch {
      // ignore
    }

    persistDiff(storageId, prev, next);
  };

  /** استرجاع سجلات من السلة إلى السجل */
  const restoreFromTrash = (ids: string[]) => {
    const wanted = new Set(ids);
    const items = trash.filter(t => wanted.has(t.id));
    if (items.length === 0) return;
    setRecords(prev => {
      const existing = new Set(prev.map(r => r.id));
      return [...items.filter(t => !existing.has(t.id)).map(t => t.record), ...prev];
    });
  };

  /** حذف نهائي من السلة */
  const deleteFromTrash = (ids: string[]) => {
    const storageId = storageIdRef.current;
    if (!storageId) return;
    const wanted = new Set(ids);
    const items = trash.filter(t => wanted.has(t.id)).map(t => ({ bucketId: t.bucketId, id: t.id }));
    setTrash(prev => prev.filter(t => !wanted.has(t.id)));
    purgeTrash(storageId, items)
      .then(() => clearSaveError(STORE_KEY))
      .catch(err => reportSaveError(STORE_KEY, err));
  };

  const trashApi = { items: trash, restore: restoreFromTrash, deletePermanently: deleteFromTrash };

  return [state, setRecords, isLoaded, trashApi] as const;
}

async function purgeTrash(storageId: string, items: { bucketId: string; id: string }[]) {
  const grouped = new Map<string, Record<string, unknown>>();
  items.forEach(({ bucketId, id }) => {
    if (!grouped.has(bucketId)) grouped.set(bucketId, {});
    grouped.get(bucketId)![id] = deleteField();
  });
  const batch = writeBatch(db);
  grouped.forEach((trashFields, bucketId) => {
    batch.set(doc(db, 'users', storageId, 'school_data', bucketId), { trash: trashFields }, { merge: true });
  });
  await batch.commit();
}

/** كتابة السجلات التي تغيّرت فقط، كلٌّ في جزئه */
function persistDiff(storageId: string, prev: MorningAttendanceRecord[], next: MorningAttendanceRecord[]) {
  const prevById = new Map<string, MorningAttendanceRecord>();
  prev.forEach(r => r && r.id && prevById.set(r.id, r));
  const nextIds = new Set<string>();

  const updates = new Map<
    string,
    { records: Record<string, unknown>; tombstones: Record<string, unknown>; trash: Record<string, unknown> }
  >();
  const deletedBy = auth.currentUser?.email || auth.currentUser?.displayName || undefined;
  const deletedAt = new Date().toISOString();
  const bucket = (id: string) => {
    let u = updates.get(id);
    if (!u) {
      u = { records: {}, tombstones: {}, trash: {} };
      updates.set(id, u);
    }
    return u;
  };

  for (const r of next) {
    if (!r || !r.id) continue;
    nextIds.add(r.id);
    const old = prevById.get(r.id);
    const cleaned = clean(r);
    if (old && JSON.stringify(clean(old)) === JSON.stringify(cleaned)) continue;
    const b = bucketIdForDate(r.date);
    bucket(b).records[r.id] = cleaned;
    bucket(b).tombstones[r.id] = deleteField();
    bucket(b).trash[r.id] = deleteField();
    // إذا تغيّر تاريخ السجل ينتقل إلى جزئه الجديد
    if (old) {
      const oldB = bucketIdForDate(old.date);
      if (oldB !== b) bucket(oldB).records[r.id] = deleteField();
    }
  }

  prevById.forEach((old, id) => {
    if (nextIds.has(id)) return;
    const b = bucketIdForDate(old.date);
    bucket(b).records[id] = deleteField();
    bucket(b).tombstones[id] = true;
    // لا حذف نهائي: السجل يُنقل إلى سلة المحذوفات ويمكن استرجاعه خلال 30 يوماً
    bucket(b).trash[id] = { record: clean(old), deletedAt, ...(deletedBy ? { deletedBy } : {}) };
  });

  if (updates.size === 0) return;

  const entries = [...updates.entries()];
  // حد Firestore: 500 عملية في الدفعة الواحدة
  const chunks: typeof entries[] = [];
  for (let i = 0; i < entries.length; i += 400) chunks.push(entries.slice(i, i + 400));

  Promise.all(
    chunks.map(chunk => {
      const batch = writeBatch(db);
      chunk.forEach(([bucketId, u]) => {
        const payload: Record<string, unknown> = { kind: BUCKET_KIND, bucket: bucketId, records: u.records };
        if (Object.keys(u.tombstones).length > 0) payload.tombstones = u.tombstones;
        if (Object.keys(u.trash).length > 0) payload.trash = u.trash;
        batch.set(doc(db, 'users', storageId, 'school_data', bucketId), payload, { merge: true });
      });
      return batch.commit();
    })
  )
    .then(() => clearSaveError(STORE_KEY))
    .catch(err => reportSaveError(STORE_KEY, err));
}

/** نسخ السجلات غير الموجودة في الأجزاء من الوثيقة القديمة، ثم وضع علامة "تم النقل" عليها */
async function migrateLegacy(storageId: string, missing: MorningAttendanceRecord[]) {
  const grouped = new Map<string, Record<string, unknown>>();
  for (const r of missing) {
    const b = bucketIdForDate(r.date);
    if (!grouped.has(b)) grouped.set(b, {});
    grouped.get(b)![r.id] = clean(r);
  }

  const entries = [...grouped.entries()];
  // الأجزاء أولاً على دفعات، ثم العلامة في الدفعة الأخيرة
  const chunkSize = 50;
  for (let i = 0; i < entries.length; i += chunkSize) {
    const batch = writeBatch(db);
    entries.slice(i, i + chunkSize).forEach(([bucketId, records]) => {
      batch.set(
        doc(db, 'users', storageId, 'school_data', bucketId),
        { kind: BUCKET_KIND, bucket: bucketId, records },
        { merge: true }
      );
    });
    await batch.commit();
  }

  const finalBatch = writeBatch(db);
  // إضافة علامة فقط؛ حقل data القديم يبقى كما هو نسخةً احتياطية
  finalBatch.set(
    doc(db, 'users', storageId, 'school_data', LEGACY_DOC_ID),
    { migratedToBuckets: true, migratedAt: new Date().toISOString() },
    { merge: true }
  );
  await finalBatch.commit();
}
