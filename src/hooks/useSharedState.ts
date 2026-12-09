import { useState, useEffect, useRef } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { ref, onValue, set as rtdbSet, off } from 'firebase/database';
import { db, auth, rtdb } from '../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { useDataOwnerId, getDataOwnerId } from '../lib/dataOwner';
import { reportSaveError, clearSaveError } from '../lib/saveStatus';

/**
 * scope 'owner' (الافتراضي): بيانات المدرسة المشتركة لصاحب البيانات.
 * scope 'user': بيانات شخصية لكل حساب (مثل سجل الإشعارات).
 */
export function useSharedState<T>(key: string, getInitialValue: () => T, scope: 'owner' | 'user' = 'owner') {
  const ownerId = useDataOwnerId();
  const storageIdFor = (uid: string) => (scope === 'owner' ? (getDataOwnerId() || uid) : uid);

  const [state, setState] = useState<T>(() => {
    const currentUid = auth.currentUser ? storageIdFor(auth.currentUser.uid) : undefined;
    if (currentUid) {
      try {
        const cached = localStorage.getItem(`school_${key}_${currentUid}`);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch {
        // ignore JSON parse error
      }
    }
    return getInitialValue();
  });

  const [isLoaded, setIsLoaded] = useState(false);
  const isInternalUpdate = useRef(false);
  const activeUserIdRef = useRef<string | null>(auth.currentUser?.uid || null);

  useEffect(() => {
    let unsubFirestore: (() => void) | undefined;
    let rtdbListenerRef: any = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      // 1. Unsubscribe previous user's listeners
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = undefined;
      }
      if (rtdb && rtdbListenerRef) {
        try {
          off(rtdbListenerRef);
        } catch {
          // ignore
        }
        rtdbListenerRef = null;
      }

      if (user) {
        const userId = storageIdFor(user.uid);
        activeUserIdRef.current = userId;

        // Restore this specific user's cached data or initialize clean defaults
        try {
          const cached = localStorage.getItem(`school_${key}_${userId}`);
          if (cached) {
            setState(JSON.parse(cached));
          } else {
            setState(getInitialValue());
          }
        } catch {
          setState(getInitialValue());
        }

        // 2. Read and listen to Firebase Realtime Database at: 'users/' + userId + '/' + key
        if (rtdb) {
          try {
            const userRtdbRef = ref(rtdb, `users/${userId}/${key}`);
            rtdbListenerRef = userRtdbRef;
            onValue(userRtdbRef, (snapshot) => {
              if (snapshot.exists()) {
                const remoteData = snapshot.val();
                if (!isInternalUpdate.current) {
                  setState(remoteData);
                  try {
                    localStorage.setItem(`school_${key}_${userId}`, JSON.stringify(remoteData));
                  } catch {
                    // ignore
                  }
                } else {
                  isInternalUpdate.current = false;
                }
              }
              setIsLoaded(true);
            }, (error) => {
              console.warn(`RTDB listen error for users/${userId}/${key}:`, error);
              setIsLoaded(true);
            });
          } catch (err) {
            console.warn("RTDB setup error:", err);
          }
        }

        // 3. Also read and listen to Firestore under: users/{userId}/school_data/{key}
        try {
          const userDocRef = doc(db, 'users', userId, 'school_data', key);
          unsubFirestore = onSnapshot(userDocRef, (docSnap) => {
            if (docSnap.exists()) {
              const remoteData = docSnap.data()?.data;
              if (remoteData !== undefined && !isInternalUpdate.current) {
                setState(remoteData);
                try {
                  localStorage.setItem(`school_${key}_${userId}`, JSON.stringify(remoteData));
                } catch {
                  // ignore
                }
              } else {
                isInternalUpdate.current = false;
              }
            }
            setIsLoaded(true);
          }, (error) => {
            console.warn(`Firestore listen error for users/${userId}:`, error);
            setIsLoaded(true);
          });
        } catch (err) {
          console.warn("Firestore setup error:", err);
          setIsLoaded(true);
        }
      } else {
        // User logged out: clear state to prevent data leakage between accounts
        activeUserIdRef.current = null;
        setState(getInitialValue());
        setIsLoaded(true);
      }
    });

    return () => {
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
      if (rtdb && rtdbListenerRef) {
        try {
          off(rtdbListenerRef);
        } catch {
          // ignore
        }
      }
    };
  }, [key, scope === 'owner' ? ownerId : null]);

  const setSharedState = (newValue: T | ((prev: T) => T)) => {
    setState((prev) => {
      const updated = typeof newValue === 'function' ? (newValue as any)(prev) : newValue;
      const currentUser = auth.currentUser;

      if (currentUser) {
        const userId = storageIdFor(currentUser.uid);
        isInternalUpdate.current = true;
        const cleanData = JSON.parse(JSON.stringify(updated));

        // Save locally for this specific user only
        try {
          localStorage.setItem(`school_${key}_${userId}`, JSON.stringify(cleanData));
        } catch {
          // ignore
        }

        // 1. Save to Firebase Realtime Database at: 'users/' + userId + '/' + key
        if (rtdb) {
          try {
            const userRtdbRef = ref(rtdb, `users/${userId}/${key}`);
            rtdbSet(userRtdbRef, cleanData).catch((err) => {
              console.warn(`RTDB save error for users/${userId}/${key}:`, err);
              isInternalUpdate.current = false;
            });
          } catch (err) {
            console.warn("RTDB set error:", err);
          }
        }

        // 2. Save to Firestore at: users/{userId}/school_data/{key}
        try {
          const userDocRef = doc(db, 'users', userId, 'school_data', key);
          setDoc(userDocRef, { data: cleanData })
            .then(() => clearSaveError(key))
            .catch((err) => {
              reportSaveError(key, err);
              isInternalUpdate.current = false;
            });
        } catch (err) {
          console.warn("Firestore set error:", err);
        }
      }

      return updated;
    });
  };

  return [state, setSharedState, isLoaded] as const;
}
