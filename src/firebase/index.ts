// Main providers
export { FirebaseClientProvider } from './client-provider';
export { FirebaseProvider } from './provider';
export { UserProvider } from './auth/use-user';
export { FirestoreProvider } from './firestore';

// Core functionality & config
export { initializeFirebase } from './initialize';
export { firebaseConfig } from './config';

// Hooks
export { useFirebaseApp, useAuth, useMemoFirebase } from './provider';
export { useUser } from './auth/use-user';
export { useIsGlobalAdmin } from './auth/use-is-global-admin';
export { useFirestore } from './firestore';
export { useCollection } from './firestore/use-collection';
export { useDoc } from './firestore/use-doc';

// Error handling
export { errorEmitter } from './error-emitter';
export { FirestorePermissionError } from './errors';

// Non-blocking operations
export {
  initiateAnonymousSignIn,
  initiateEmailSignIn,
  initiateEmailSignUp
} from './non-blocking-login';

export {
  addDocumentNonBlocking,
  deleteDocumentNonBlocking,
  setDocumentNonBlocking,
  updateDocumentNonBlocking
} from './non-blocking-updates';
