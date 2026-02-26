'use client';

import { useContext } from 'react';
import { FirebaseAppContext } from './provider';

export const useFirebaseApp = () => {
  const context = useContext(FirebaseAppContext);
  if (context === undefined) {
    throw new Error('useFirebaseApp must be used within a FirebaseProvider');
  }
  return context;
};
