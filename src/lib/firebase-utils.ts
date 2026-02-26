import { doc, setDoc, getDoc, getFirestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const DEFAULT_ORGANIZATION_ID = 'default-org'; 

/**
 * Ensures a user profile exists in Firestore.
 * This is called on every login/auth state change.
 */
export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);

  try {
    // Check if profile exists
    const userDoc = await getDoc(userDocRef);

    if (!userDoc.exists()) {
      const { email, photoURL, displayName } = user;
      const name = displayName || (email ? email.split('@')[0] : 'New User');
      
      const userProfileData = {
          name: name,
          email: email || '',
          avatarUrl: photoURL || '',
          role: 'Admin',
          organizationId: DEFAULT_ORGANIZATION_ID,
        };

      // Create the user profile document.
      // We don't try to create the organization document here from the client
      // as it would require admin permissions and often fails for new users.
      await setDoc(userDocRef, userProfileData);
      console.log('User profile created successfully');
    }
  } catch (error: any) {
    // Log error but don't crash the app. The UI handles missing profile data.
    console.error('Profile initialization failed:', error.message);
  }
};
