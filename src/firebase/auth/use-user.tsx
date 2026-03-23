'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { getAuth, onAuthStateChanged, User, Auth } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { useFirebaseApp } from '../use-firebase-app';
import { useFirestore } from '../provider';
import { useToast } from '@/hooks/use-toast';
import { FirestorePermissionError } from '../errors';

// ... (user data interfaces)

interface UserContextType {
  user: User | null;
  loading: boolean;
  error: any;
  userDocument: UserDocument | null;
  isUserDocLoading: boolean;
  setupProfile: (orgId: string, role: string) => Promise<boolean>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);
  const [userDocument, setUserDocument] = useState<UserDocument | null>(null);
  const [isUserDocLoading, setIsUserDocLoading] = useState(true);
  const firestore = useFirestore();
  const firebaseApp = useFirebaseApp();
  const [auth, setAuth] = useState<Auth | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (firebaseApp) {
      setAuth(getAuth(firebaseApp));
    }
  }, [firebaseApp]);

  useEffect(() => {
    if (!auth) return;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      setLoading(false);
      if (user) {
        setIsUserDocLoading(true);
        const userDocRef = doc(firestore, 'users', user.uid);
        try {
          const docSnap = await getDoc(userDocRef);
          if (docSnap.exists()) {
            setUserDocument(docSnap.data() as UserDocument);
          } else {
            setUserDocument(null);
          }
        } catch (e) {
          console.error("Failed to fetch user document:", e);
          setUserDocument(null);
        } finally {
          setIsUserDocLoading(false);
        }
      } else {
        setUserDocument(null);
        setIsUserDocLoading(false);
      }
    });

    return () => unsubscribe();
  }, [auth, firestore]);

  const setupProfile = async (orgId: string, role: string): Promise<boolean> => {
    if (!user) {
      toast({ title: 'Authentication Error', description: 'No user is logged in.', variant: 'destructive' });
      return false;
    }

    const userDocRef = doc(firestore, 'users', user.uid);
    const orgDocRef = doc(firestore, 'organizations', orgId);
    const userData = {
      organizationId: orgId,
      role: role,
      name: user.displayName || 'Unnamed User',
      email: user.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(userDocRef, userData, { merge: true });
      await setDoc(orgDocRef, { members: { [user.uid]: role } }, { merge: true });

      toast({ title: "Profile Created", description: "Welcome! Your user profile has been successfully set up." });
      return true;
    } catch (e: any) {
      console.error("Profile setup failed:", e);
      const permissionError = new FirestorePermissionError({
        path: `organizations/${orgId}`,
        operation: 'update',
        requestResourceData: { members: { [user.uid]: role } },
      });
      toast({
        title: 'Profile Setup Failed',
        description: permissionError.message,
        variant: 'destructive',
      });
      return false;
    }
  };
  
  if (!auth) {
    return null; // Or a loading indicator
  }

  return (
    <UserContext.Provider value={{ user, loading, error, userDocument, isUserDocLoading, setupProfile }}>
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (context === undefined) {
    throw new Error('useUser must be used within a UserProvider');
  }
  return context;
};
