import { useState, useEffect, useRef } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';

export function useSharedState<T>(docId: string, initialValue: T | (() => T)) {
  const [state, setState] = useState<T>(() => {
    return typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const isInternalUpdate = useRef(false);

  useEffect(() => {
    let unsubSnapshot: (() => void) | undefined;
    
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        unsubSnapshot = onSnapshot(doc(db, 'school_data', docId), (docSnap) => {
          if (docSnap.exists()) {
            const remoteData = docSnap.data().data;
            // Only update local state if this wasn't an update we just made
            if (!isInternalUpdate.current) {
              setState(remoteData);
            } else {
              isInternalUpdate.current = false; // Reset the flag
            }
          }
          setIsLoaded(true);
        }, (error) => {
          console.error(`Error syncing ${docId}:`, error);
          setIsLoaded(true); // Fallback to local state
        });
      } else {
        setIsLoaded(true);
        if (unsubSnapshot) unsubSnapshot();
      }
    });

    return () => {
      unsubAuth();
      if (unsubSnapshot) unsubSnapshot();
    };
  }, [docId]);

  const setSharedState = (newValue: T | ((prev: T) => T)) => {
    setState((prev) => {
      const updated = typeof newValue === 'function' ? (newValue as any)(prev) : newValue;
      
      // Update Firestore asynchronously if loaded
      if (isLoaded && auth.currentUser) {
        isInternalUpdate.current = true; // Mark that we caused this update
        // Strip undefined fields by parsing and stringifying
        const cleanData = JSON.parse(JSON.stringify(updated));
        setDoc(doc(db, 'school_data', docId), { data: cleanData }).catch((error) => {
          console.error(`Error saving ${docId}:`, error);
          isInternalUpdate.current = false;
        });
      }
      
      return updated;
    });
  };

  return [state, setSharedState, isLoaded] as const;
}
