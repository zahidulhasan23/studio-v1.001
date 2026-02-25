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
  
    if (loading || (!user && pathname !== '/login')) {
      return (
        <div className="flex h-screen w-full items-center justify-center">
            <p>Loading...</p>
        </div>
      );
    }
  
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

  if (!firebaseInstances) {
    return <div className="flex h-screen w-full items-center justify-center"><p>Initializing Firebase...</p></div>;
  }

  return (
    <FirebaseProvider
      firebaseApp={firebaseInstances.app}
      auth={getAuth(firebaseInstances.app)}
      firestore={firebaseInstances.firestore}
    >
      <UserProvider>
        <AuthGuard>{children}</AuthGuard>
      </UserProvider>
    </FirebaseProvider>
  );
};
