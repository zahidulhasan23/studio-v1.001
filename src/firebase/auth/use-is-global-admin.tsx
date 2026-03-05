'use client';

import { useEffect, useState } from 'react';
import { useAuth, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

// This UID is hardcoded as the permanent global administrator.
const GLOBAL_ADMIN_UID = '6ktVqDg7PoVaFB1GpbX0aiwmInR2';

/**
 * Determines if the current user is a global administrator.
 * This hook is the single source of truth for global admin status in the app.
 * It checks both the hardcoded UID and the `globalAdmins` collection in Firestore.
 */
export function useIsGlobalAdmin() {
  const auth = useAuth();
  const firestore = useFirestore();
  const [isGlobalAdmin, setIsGlobalAdmin] = useState(false);
  const [isLoadingGlobalAdmin, setIsLoadingGlobalAdmin] = useState(true);

  useEffect(() => {
    const checkAdminStatus = async () => {
      setIsLoadingGlobalAdmin(true);
      
      if (!auth.currentUser || !firestore) {
        setIsGlobalAdmin(false);
        setIsLoadingGlobalAdmin(false);
        return;
      }

      // First, check the hardcoded UID for a quick response.
      const isUidAdmin = auth.currentUser.uid === GLOBAL_ADMIN_UID;
      if (isUidAdmin) {
        setIsGlobalAdmin(true);
        setIsLoadingGlobalAdmin(false);
        return;
      }

      // If not the UID admin, check the globalAdmins collection.
      try {
        const adminDocRef = doc(firestore, 'globalAdmins', auth.currentUser.uid);
        const adminDoc = await getDoc(adminDocRef);
        setIsGlobalAdmin(adminDoc.exists());
      } catch (error) {
        console.error("Error checking for global admin status:", error);
        setIsGlobalAdmin(false);
      } finally {
        setIsLoadingGlobalAdmin(false);
      }
    };

    checkAdminStatus();

  }, [auth.currentUser, firestore]);

  return { isGlobalAdmin, isLoadingGlobalAdmin, globalAdminError: null };
}
