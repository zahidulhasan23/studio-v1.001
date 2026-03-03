
'use client';

import { useEffect, useState, useContext, createContext, useMemo } from 'react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc, collection } from 'firebase/firestore';
import type { UserProfile, Organization } from '@/lib/types';
import { createUserProfile } from '@/lib/firebase-utils';
import { useMemoFirebase, useFirestore, useFirebaseApp } from '../provider';
import { useDoc } from '../firestore/use-doc';
import { useCollection } from '../firestore/use-collection';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

export interface UserContextType {
  user: User | null;
  userData: UserProfile | null;
  loading: boolean;
}

export const UserContext = createContext<UserContextType>({
  user: null,
  userData: null,
  loading: true,
});

export const useUser = () => {
  return useContext(UserContext);
};

export function UserProvider({ children }: { children: React.ReactNode }) {
  const app = useFirebaseApp();
  const firestore = useFirestore();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!app) return;
    const auth = getAuth(app);
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        await createUserProfile(firebaseUser);
      }
      setUser(firebaseUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [app]);
  
  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: rawUserData, isLoading: userDataLoading } = useDoc<UserProfile>(userDocRef);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const orgsQuery = useMemoFirebase(() => {
    if (!firestore || !isGlobalAdmin) return null;
    return collection(firestore, 'organizations');
  }, [firestore, isGlobalAdmin]);

  const { data: organizations } = useCollection<Organization>(orgsQuery);

  const userData = useMemo(() => {
    if (!rawUserData) return null;

    if (isGlobalAdmin && organizations) {
      const adminRoles = organizations.map(org => ({
        organizationId: org.id,
        role: 'Admin'
      }));

      return {
        ...rawUserData,
        organizationRoles: adminRoles,
        role: 'Admin'
      };
    }

    return rawUserData;
  }, [rawUserData, isGlobalAdmin, organizations]);

  const isOverallLoading = loading || (user !== null && userDataLoading);

  return (
    <UserContext.Provider value={{ user, userData, loading: isOverallLoading }}>
      {children}
    </UserContext.Provider>
  );
}
