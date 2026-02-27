import { doc, setDoc, getDoc, getFirestore, collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const DEFAULT_ORGANIZATION_NAME = 'My First Organization'; 
const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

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
      const orgsRef = collection(firestore, 'organizations');
      const q = query(orgsRef, where('name', '==', DEFAULT_ORGANIZATION_NAME));
      const querySnapshot = await getDocs(q);
      
      let orgId;
      if (querySnapshot.empty) {
        const newOrg = await addDoc(orgsRef, {
          name: DEFAULT_ORGANIZATION_NAME,
          logo: 'Landmark',
          activePages: [
            '/dashboard',
            '/income',
            '/expenses',
            '/donations',
            '/student-fees',
            '/reports',
            '/reports/summary',
            '/categories',
            '/upload-file',
            '/bank-transactions',
            '/liabilities',
            '/balance-sheet'
          ]
        });
        orgId = newOrg.id;

        // Create default Cash account for new organization
        await addDoc(collection(firestore, `organizations/${orgId}/bankAccounts`), {
          organizationId: orgId,
          accountName: 'Cash in Hand',
          bankName: 'Physical Cash',
          lastFourDigits: '0000',
          currentBalance: 0
        });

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
          organizationIds: [orgId],
        };

      await setDoc(userDocRef, userProfileData);
    } else {
      const currentData = userDoc.data();
      const updates: any = {};
      
      if (!currentData.organizationIds || !Array.isArray(currentData.organizationIds)) {
        updates.organizationIds = [currentData.organizationId || 'missing-org'];
      }
      
      if (Object.keys(updates).length > 0) {
        await setDoc(userDocRef, updates, { merge: true });
      }
    }
  } catch (error: any) {
    console.error('Profile initialization failed:', error.message);
  }
};
