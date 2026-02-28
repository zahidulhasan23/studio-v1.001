
'use client';

import { useEffect, useState, useContext } from 'react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { useFirebaseApp, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { UserContext } from './user-context';
import { doc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { createUserProfile } from '@/lib/firebase-utils';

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
