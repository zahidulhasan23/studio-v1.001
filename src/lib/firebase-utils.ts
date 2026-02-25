import { doc, setDoc, getDoc, getFirestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const HARDCODED_ORGANIZATION_ID = 'GreenByte-Financial'; 

export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);
  const userDoc = await getDoc(userDocRef);

  // If the user document doesn't exist, create it.
  if (!userDoc.exists()) {
    const { email, photoURL, displayName } = user;
    const name = displayName || (email ? email.split('@')[0] : 'New User');
    const userProfileData = {
        name: name,
        email: email,
        avatarUrl: photoURL || `https://api.dicebear.com/8.x/initials/svg?seed=${name}`,
        role: 'Admin', // Default role
        organizationId: HARDCODED_ORGANIZATION_ID,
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
