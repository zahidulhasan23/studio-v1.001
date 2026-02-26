import { doc, setDoc, getDoc, getFirestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const DEFAULT_ORGANIZATION_ID = 'default-org'; 

export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);
  const userDoc = await getDoc(userDocRef);

  // If the user document doesn't exist, create it.
  if (!userDoc.exists()) {
    const { email, photoURL, displayName } = user;
    const name = displayName || (email ? email.split('@')[0] : 'New User');
    
    // Ensure the default organization exists
    const orgRef = doc(firestore, 'organizations', DEFAULT_ORGANIZATION_ID);
    const orgDoc = await getDoc(orgRef);
    
    if (!orgDoc.exists()) {
      await setDoc(orgRef, {
        name: 'My First Organization',
        logo: 'Landmark',
        activePages: [
          '/dashboard',
          '/income',
          '/expenses',
          '/donations',
          '/reports',
          '/categories',
          '/upload-file',
          '/bank-transactions',
          '/liabilities',
          '/balance-sheet',
        ]
      });
    }

    const userProfileData = {
        name: name,
        email: email,
        avatarUrl: photoURL || '',
        role: 'Admin', // Default role
        organizationId: DEFAULT_ORGANIZATION_ID,
      };

    try {
        await setDoc(userDocRef, userProfileData);
    } catch(serverError) {
        const permissionError = new FirestorePermissionError({
            path: userDocRef.path,
            operation: 'create',
            requestResourceData: userProfileData,
        });
        errorEmitter.emit('permission-error', permissionError);
        throw serverError;
    }
  }
};