'use client';

import { initializeFirebase, FirebaseProvider } from '@/firebase';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { UserProvider, useUser } from './auth/use-user';
import { getAuth } from 'firebase/auth';

const AuthGuard = ({ children }: { children: React.ReactNode }) => {
    const { user, loading } = useUser();
    const router = useRouter();
    const pathname = usePathname();
  
    useEffect(() => {
      if (!loading) {
        if (!user && pathname !== '/login') {
          router.replace('/login');
        }
      }
    }, [user, loading, pathname, router]);
  
    return <>{children}</>;
  };

export const FirebaseClientProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [firebaseInstances, setFirebaseInstances] = useState<any>(null);

  useEffect(() => {
    const instances = initializeFirebase();
    setFirebaseInstances(instances);
  }, []);

  return (
    <FirebaseProvider
      firebaseApp={firebaseInstances?.app || null}
      auth={firebaseInstances?.auth || null}
      firestore={firebaseInstances?.firestore || null}
    >
      <UserProvider>
        <AuthGuard>{children}</AuthGuard>
      </UserProvider>
    </FirebaseProvider>
  );
};
