'use client';

import { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  onSnapshot,
  DocumentData,
  FirestoreError,
} from 'firebase/firestore';
import { useFirestore } from './firestore';
import { User } from '@/lib/types';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { firebaseConfig } from './config';
import { createUserProfile } from '@/lib/firebase-utils';

// Initialize Firebase
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const FirebaseAppContext = createContext(app);

interface UserContextType {
  user: FirebaseUser | null;
  userData: User | null;
  isLoading: boolean; 
  error: FirestoreError | null;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

interface FirebaseProviderProps {
  children: React.ReactNode;
}

export function FirebaseProvider({ children }: FirebaseProviderProps) {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<FirestoreError | null>(null);
  const firestore = useFirestore();

  useEffect(() => {
    const auth = getAuth(app);
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        // Ensure profile exists when user is signed in
        await createUserProfile(user);
      } else {
        setUserData(null);
        setIsLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const userDocRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);

  useEffect(() => {
    if (!userDocRef) {
      if (!user) setIsLoading(false); 
      return;
    }

    setIsLoading(true);
    const unsubscribe = onSnapshot(
      userDocRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setUserData(snapshot.data() as User);
        } else {
          setUserData(null);
        }
        setIsLoading(false);
      },
      (err) => {
        console.error("Error fetching user data:", err);
        setError(err);
        setIsLoading(false);
      }
    );

    return () => unsubscribe();
  }, [userDocRef, user]);

  const value = useMemo(
    () => ({ user, userData, isLoading, error }),
    [user, userData, isLoading, error]
  );

  return (
    <FirebaseAppContext.Provider value={app}>
      <UserContext.Provider value={value}>{children}</UserContext.Provider>
    </FirebaseAppContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a FirebaseProvider');
  }
  return context;
}
