'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/firebase';

// This email is hardcoded as the permanent global administrator.
const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

/**
 * Determines if the current user is a global administrator.
 * This hook is the single source of truth for global admin status in the app.
 * To ensure 100% reliability, it bypasses database checks and relies solely on the user's email.
 */
export function useIsGlobalAdmin() {
  const auth = useAuth();
  const [isGlobalAdmin, setIsGlobalAdmin] = useState(false);
  const [isLoadingGlobalAdmin, setIsLoadingGlobalAdmin] = useState(true);

  useEffect(() => {
    setIsLoadingGlobalAdmin(true);

    // If the auth object is still loading, we can't make a determination yet.
    if (!auth.currentUser) {
      setIsGlobalAdmin(false);
    } else {
      // The user is authenticated, check their email.
      const isAdmin = auth.currentUser.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
      setIsGlobalAdmin(isAdmin);
    }

    // The check is complete.
    setIsLoadingGlobalAdmin(false);

  }, [auth.currentUser]); // Re-run this logic only when the user object changes.

  return { isGlobalAdmin, isLoadingGlobalAdmin, globalAdminError: null };
}
