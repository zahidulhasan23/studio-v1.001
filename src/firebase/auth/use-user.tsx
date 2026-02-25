'use client';

import { useEffect, useState, useContext } from 'react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { useFirebaseApp, useFirestore, useDoc } from '@/firebase';
import { UserContext } from './user-context';
import { doc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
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
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        await createUserProfile(user);
      }
      setUser(user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [app]);
  
  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: userData, loading: userDataLoading } = useDoc<UserProfile>(userDocRef);

  return (
    <UserContext.Provider value={{ user, userData, loading: loading || userDataLoading }}>
      {children}
    </UserContext.Provider>
  );
}
