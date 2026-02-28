'use client';

import { useEffect, useState, useContext, createContext } from 'react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { createUserProfile } from '@/lib/firebase-utils';
import { useMemoFirebase, useFirestore, useFirebaseApp } from '../provider';
import { useDoc } from '../firestore/use-doc';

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

  const { data: userData, isLoading: userDataLoading } = useDoc<UserProfile>(userDocRef);

  // loading is true if auth is checking OR userData is fetching
  const isOverallLoading = loading || (user !== null && userDataLoading);

  return (
    <UserContext.Provider value={{ user, userData, loading: isOverallLoading }}>
      {children}
    </UserContext.Provider>
  );
}
