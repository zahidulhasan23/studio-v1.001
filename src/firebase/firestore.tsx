'use client';

import { createContext, useContext } from 'react';
import { Firestore } from 'firebase/firestore';

const FirestoreContext = createContext<Firestore | null>(null);

export function FirestoreProvider({
  children,
  value,
}: {
  children: React.ReactNode;
  value: Firestore;
}) {
  return (
    <FirestoreContext.Provider value={value}>
      {children}
    </FirestoreContext.Provider>
  );
}

export function useFirestoreContext() {
  return useContext(FirestoreContext);
}
