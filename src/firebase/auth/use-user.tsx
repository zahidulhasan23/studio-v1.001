
'use client';

import { useEffect, useState, useContext, createContext, useMemo } from 'react';
import { usePathname } from 'next/navigation';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc, getDoc, setDoc, addDoc, query, where, getDocs, collection } from 'firebase/firestore';
import type { UserProfile, Organization } from '@/lib/types';
import { useMemoFirebase, useFirestore, useFirebaseApp } from '../provider';
import { useDoc } from '../firestore/use-doc';
import { useCollection } from '../firestore/use-collection';
import { useToast } from '@/hooks/use-toast';
import { useIsGlobalAdmin } from './use-is-global-admin';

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

async function ensureUserProfile(firestore: any, user: User, toast: (options: any) => void, isGlobalAdmin: boolean): Promise<boolean> {
    // This function remains the same as it is correct when called.
    const userDocRef = doc(firestore, 'users', user.uid);
    try {
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists() && userDoc.data()?.organizationId) {
            return true; 
        }

        const orgsRef = collection(firestore, 'organizations');
        const orgQuery = query(orgsRef, where('name', '==', 'Default Organization'));
        const orgSnapshot = await getDocs(orgQuery);
        if (orgSnapshot.empty) {
            toast({ title: 'System Not Ready', description: 'The application has not been fully configured.', variant: 'destructive'});
            return false;
        }
        const orgId = orgSnapshot.docs[0].id;
        const role = isGlobalAdmin ? 'Global Admin' : 'Viewer';
        const userProfileData: Omit<UserProfile, 'id'> = {
            name: user.displayName || user.email!.split('@')[0],
            email: user.email!,
            role: role,
            avatarUrl: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`,
            organizationId: orgId,
            organizationIds: [orgId],
        };
        await setDoc(userDocRef, userProfileData, { merge: true });
        const orgDocRef = doc(firestore, 'organizations', orgId);
        await setDoc(orgDocRef, { members: { [user.uid]: role } }, { merge: true });
        toast({ title: "Profile Created", description: "Welcome! Your user profile has been successfully set up." });
        return true;
    } catch (e: any) {
        console.error("Profile setup failed:", e);
        toast({ title: 'Profile Setup Failed', description: `An error occurred: ${e.message}`, variant: 'destructive' });
        return false;
    }
}

const PUBLIC_PAGES = ['/', '/login', '/signup', '/forgot-password'];

export function UserProvider({ children }: { children: React.ReactNode }) {
  const app = useFirebaseApp();
  const firestore = useFirestore();
  const { toast } = useToast();
  const pathname = usePathname();

  const [user, setUser] = useState<User | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  
  const { isGlobalAdmin, isLoadingGlobalAdmin } = useIsGlobalAdmin();

  const isPublicPage = PUBLIC_PAGES.includes(pathname);

  useEffect(() => {
    if (!app || !firestore || isPublicPage) {
        setAuthLoading(false);
        return;
    }

    const auth = getAuth(app);
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setAuthLoading(true);
      setProfileReady(false);

      if (firebaseUser) {
        const isProfileReady = await ensureUserProfile(firestore, firebaseUser, toast, isGlobalAdmin);
        setUser(firebaseUser);
        setProfileReady(isProfileReady);
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, [app, firestore, toast, isGlobalAdmin, isPublicPage]);

  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user || isPublicPage) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user, isPublicPage]);

  const { data: userData } = useDoc<UserProfile>(userDocRef, { disabled: !profileReady });
  
  // On public pages, loading is always false.
  // On private pages, we are loading until auth is done and a user's profile is ready.
  const isOverallLoading = isPublicPage ? false : (authLoading || (!!user && !profileReady));

  return (
    <UserContext.Provider value={{ user, userData, loading: isOverallLoading }}>
      {children}
    </UserContext.Provider>
  );
}
