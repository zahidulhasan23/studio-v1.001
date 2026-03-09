'use client';

import React, { useMemo, type ReactNode } from 'react';
import { FirebaseAppProvider } from './app-context';
import { initializeFirebase } from './initialize';

interface FirebaseClientProviderProps {
  children: ReactNode;
}

export function FirebaseClientProvider({ children }: FirebaseClientProviderProps) {
  const firebaseServices = useMemo(() => {
    // Initialize Firebase on the client side, once per component mount.
    return initializeFirebase();
  }, []); // Empty dependency array ensures this runs only once on mount

  return (
    <FirebaseAppProvider app={firebaseServices.app}>
      {children}
    </FirebaseAppProvider>
  );
}
