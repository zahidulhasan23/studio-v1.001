'use client';

import { useEffect, useState } from 'react';
import { useAuth, useFirestore } from '@/firebase';
import { doc, getDoc } from 'firebase/firestore';

// This email is hardcoded as the permanent global administrator.
const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

/**
 * Determines if the current user is a global administrator.
 * This hook is the single source of truth for global admin status in the app.
 * It checks both the hardcoded email and the `globalAdmins` collection in Firestore.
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
      
      console.log('Checking admin status for user:', auth.currentUser.email);

      // First, check the hardcoded email for a quick response.
      const isEmailAdmin = auth.currentUser.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
      if (isEmailAdmin) {
        setIsGlobalAdmin(true);
        setIsLoadingGlobalAdmin(false);
        return;
      }

      // If not the email admin, check the globalAdmins collection.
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
