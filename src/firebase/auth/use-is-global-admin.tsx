'use client';

import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useFirestore, useAuth } from '@/firebase';

export function useIsGlobalAdmin() {
  const firestore = useFirestore();
  const auth = useAuth();
  const [isGlobalAdmin, setIsGlobalAdmin] = useState(false);
  const [isLoadingGlobalAdmin, setIsLoadingGlobalAdmin] = useState(true);
  const [globalAdminError, setGlobalAdminError] = useState<Error | null>(null);

  useEffect(() => {
    const checkGlobalAdmin = async () => {
      if (!firestore || !auth || !auth.currentUser) {
        setIsGlobalAdmin(false);
        setIsLoadingGlobalAdmin(false);
        return;
      }

      // Check for hardcoded email in addition to the globalAdmins collection
      if (auth.currentUser.email === 'zahidulhasan23@gmail.com') {
        setIsGlobalAdmin(true);
        setIsLoadingGlobalAdmin(false);
        return;
      }

      setIsLoadingGlobalAdmin(true);
      setGlobalAdminError(null);

      try {
        const globalAdminDocRef = doc(firestore, 'globalAdmins', auth.currentUser.uid);
        const docSnap = await getDoc(globalAdminDocRef);
        setIsGlobalAdmin(docSnap.exists());
      } catch (error) {
        console.error("Error checking global admin status:", error);
        setGlobalAdminError(error as Error);
        setIsGlobalAdmin(false);
      } finally {
        setIsLoadingGlobalAdmin(false);
      }
    };

    checkGlobalAdmin();
  }, [firestore, auth, auth?.currentUser?.email]);

  return { isGlobalAdmin, isLoadingGlobalAdmin, globalAdminError };
}
