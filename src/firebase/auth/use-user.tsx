
'use client';

import { useEffect, useState, useContext, createContext, useMemo } from 'react';
import { getAuth, onAuthStateChanged, type User } from 'firebase/auth';
import { doc, collection, getDoc, setDoc, addDoc, query, where, getDocs } from 'firebase/firestore';
import type { UserProfile, Organization } from '@/lib/types';
import { useMemoFirebase, useFirestore } from '../provider';
import { useFirebaseApp } from '../use-firebase-app';
import { useDoc } from '../firestore/use-doc';
import { useCollection } from '../firestore/use-collection';
import { useToast } from '@/hooks/use-toast';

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

async function ensureUserProfile(firestore: any, user: User, toast: (options: any) => void) {
    const userDocRef = doc(firestore, 'users', user.uid);
    const userDoc = await getDoc(userDocRef);

    if (userDoc.exists() && userDoc.data()?.organizationId) {
        return; // Profile is complete
    }

    const isGlobalAdmin = user.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

    try {
        const orgsRef = collection(firestore, 'organizations');
        const orgQuery = query(orgsRef, where('name', '==', 'Default Organization'));
        const orgSnapshot = await getDocs(orgQuery);
        let orgId: string;

        if (isGlobalAdmin) {
            toast({ title: 'Setting Up Admin Account', description: 'Your user profile is incomplete. We are setting it up for you now.' });
            
            if (orgSnapshot.empty) {
                const orgData = {
                    name: 'Default Organization',
                    logo: 'Landmark',
                    activePages: ['/dashboard', '/income', '/expenses', '/donations', '/student-fees', '/reports', '/reports/summary', '/categories', '/upload-file', '/bank-transactions', '/liabilities', '/balance-sheet', '/audit-log'],
                    members: { [user.uid]: 'Admin' },
                    order: 0,
                };
                const orgDocRef = await addDoc(orgsRef, orgData);
                orgId = orgDocRef.id;
            } else {
                const orgDocRef = orgSnapshot.docs[0].ref;
                orgId = orgSnapshot.docs[0].id;
                await setDoc(orgDocRef, { members: { [user.uid]: 'Admin' } }, { merge: true });
            }

            const userProfileData: Omit<UserProfile, 'id'> = {
                name: 'Global Admin',
                email: GLOBAL_ADMIN_EMAIL,
                role: 'Admin',
                avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${GLOBAL_ADMIN_EMAIL}`,
                organizationId: orgId,
                organizationIds: [orgId],
            };
            await setDoc(userDocRef, userProfileData, { merge: true });
            toast({ title: 'Account Ready', description: 'Your admin account has been configured.' });

        } else {
            // This is a regular user signing in for the first time.
            if (orgSnapshot.empty) {
                toast({ title: 'System Not Ready', description: 'The application has not been fully configured by the administrator yet.', variant: 'destructive'});
                return;
            }
            
            toast({ title: "First-Time Sign-In", description: "Creating your user profile..." });

            const orgDocRef = orgSnapshot.docs[0].ref;
            orgId = orgSnapshot.docs[0].id;

            const userProfileData: Omit<UserProfile, 'id'> = {
                name: user.displayName || user.email!.split('@')[0],
                email: user.email!,
                role: 'Viewer',
                avatarUrl: user.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`,
                organizationId: orgId,
                organizationIds: [orgId],
            };
            await setDoc(userDocRef, userProfileData, { merge: true });

            await setDoc(orgDocRef, { members: { [user.uid]: 'Viewer' } }, { merge: true });
            toast({ title: "Profile Created", description: "Welcome! Your user profile has been successfully created." });
        }
    } catch (e: any) {
        console.error("Profile setup failed:", e);
        toast({ title: 'Profile Setup Failed', description: `An error occurred: ${e.message}`, variant: 'destructive' });
    }
}


export function UserProvider({ children }: { children: React.ReactNode }) {
  const app = useFirebaseApp();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!app || !firestore) return;
    const auth = getAuth(app);
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
            await ensureUserProfile(firestore, firebaseUser, toast);
        }
        setUser(firebaseUser);
        setLoading(false);
    });
    return () => unsubscribe();
  }, [app, firestore, toast]);
  
  const userDocRef = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return doc(firestore, 'users', user.uid);
  }, [firestore, user]);

  const { data: rawUserData, isLoading: userDataLoading } = useDoc<UserProfile>(userDocRef);
  
  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const orgsQuery = useMemoFirebase(() => {
    if (!firestore || !isGlobalAdmin || !rawUserData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, isGlobalAdmin, rawUserData]);

  const { data: organizations } = useCollection<Organization>(orgsQuery);

  const userData = useMemo(() => {
    if (!rawUserData) return null;

    if (isGlobalAdmin && organizations) {
      const adminRoles = organizations.map(org => ({ organizationId: org.id, role: 'Admin' }));
      return { ...rawUserData, organizationRoles: adminRoles, role: 'Admin' };
    }

    return rawUserData;
  }, [rawUserData, isGlobalAdmin, organizations]);

  const isOverallLoading = loading || (!!user && !rawUserData) || userDataLoading;

  return (
    <UserContext.Provider value={{ user, userData, loading: isOverallLoading }}>
      {children}
    </UserContext.Provider>
  );
}
