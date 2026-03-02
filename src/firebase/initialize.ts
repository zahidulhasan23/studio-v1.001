import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, initializeFirestore, type Firestore, persistentLocalCache } from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';
import { firebaseConfig } from './config';

interface FirebaseServices {
  app: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
}

let firestoreInstance: Firestore | null = null;

export function initializeFirebase(): FirebaseServices {
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);

  if (!firestoreInstance) {
    // Check if running in a browser environment
    if (typeof window !== 'undefined') {
      try {
        // Use initializeFirestore to enable persistence
        firestoreInstance = initializeFirestore(app, {
          cache: persistentLocalCache({})
        });
      } catch (error: any) {
        if (error.code === 'failed-precondition') {
          // Multiple tabs open, persistence can only be enabled in one tab at a time.
          console.warn('Firestore persistence failed to initialize. This can happen if multiple tabs are open.');
        } else if (error.code === 'unimplemented') {
          // The current browser does not support all of the features required to enable persistence
          console.warn('Firestore persistence is not supported in this browser.');
        }
        // In case of error, fall back to the default getFirestore instance.
        firestoreInstance = getFirestore(app);
      }
    } else {
      // For server-side rendering, just get the default Firestore instance
      firestoreInstance = getFirestore(app);
    }
  }

  return { app, firestore: firestoreInstance, auth };
}
