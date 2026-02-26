import { doc, setDoc, getDoc, getFirestore, collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const DEFAULT_ORGANIZATION_NAME = 'My First Organization'; 

/**
 * Ensures a user profile exists in Firestore and has a valid organization.
 * This is called on every login/auth state change.
 */
export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);

  try {
    const userDoc = await getDoc(userDocRef);

    if (!userDoc.exists()) {
      console.log('User profile not found, initializing...');
      
      // First, find or create a default organization
      const orgsRef = collection(firestore, 'organizations');
      const q = query(orgsRef, where('name', '==', DEFAULT_ORGANIZATION_NAME));
      const querySnapshot = await getDocs(q);
      
      let orgId;
      if (querySnapshot.empty) {
        console.log('Creating default organization...');
        const newOrg = await addDoc(orgsRef, {
          name: DEFAULT_ORGANIZATION_NAME,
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
            '/balance-sheet'
          ]
        });
        orgId = newOrg.id;
      } else {
        orgId = querySnapshot.docs[0].id;
      }

      const { email, photoURL, displayName } = user;
      const name = displayName || (email ? email.split('@')[0] : 'New User');
      
      const userProfileData = {
          name: name,
          email: email || '',
          avatarUrl: photoURL || '',
          role: 'Admin',
          organizationId: orgId,
        };

      await setDoc(userDocRef, userProfileData);
      console.log('User profile created successfully with org:', orgId);
    }
  } catch (error: any) {
    // We log but don't throw to prevent auth loops, though rules should now allow this
    console.error('Profile initialization failed:', error.message);
  }
};
