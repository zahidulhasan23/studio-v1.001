'use client';

import { createContext, useContext, ReactNode } from 'react';
import { FirebaseApp } from 'firebase/app';

export const FirebaseAppContext = createContext<FirebaseApp | undefined>(undefined);

export function FirebaseAppProvider({ app, children }: { app: FirebaseApp, children: ReactNode }) {
  return (
    <FirebaseAppContext.Provider value={app}>
      {children}
    </FirebaseAppContext.Provider>
  );
}

export const useApp = (): FirebaseApp => {
  const context = useContext(FirebaseAppContext);
  if (context === undefined) {
    throw new Error('useApp must be used within a FirebaseAppProvider.');
  }
  return context;
};
