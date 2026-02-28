'use client';

import { useContext } from 'react';
import { FirebaseContext } from './provider';

export const useFirebaseApp = () => {
  const context = useContext(FirebaseContext);
  if (context === undefined) {
    throw new Error('useFirebaseApp must be used within a FirebaseProvider');
  }
  return context?.firebaseApp;
};
