'use client';

import { useEffect, useState } from 'react';
import { useUser } from '@/firebase';

/**
 * Determines if the current user is a global administrator.
 * This hook is the single source of truth for global admin status in the app.
 * It checks the `role` field in the user's profile.
 */
export function useIsGlobalAdmin() {
  const { userData, loading } = useUser();
  const [isGlobalAdmin, setIsGlobalAdmin] = useState(false);
  const [isLoadingGlobalAdmin, setIsLoadingGlobalAdmin] = useState(true);

  useEffect(() => {
    setIsLoadingGlobalAdmin(loading);
    if (!loading && userData) {
        setIsGlobalAdmin(userData.role === 'global_admin');
    }
  }, [userData, loading]);

  return { isGlobalAdmin, isLoadingGlobalAdmin, globalAdminError: null };
}
