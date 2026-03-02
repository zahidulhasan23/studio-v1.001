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
        // Create the organization document with the creator as an Admin in the members map
        const newOrg = await addDoc(orgsRef, {
          name: DEFAULT_ORGANIZATION_NAME,
          logo: 'Landmark',
          ownerUserId: user.uid,
          members: { [user.uid]: 'Admin' }, 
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
          accountNumber: '0000000000',
          bankBranch: 'N/A',
          accountType: 'Savings',
          initialBalance: 0,
          currentBalance: 0
        });

      } else {
        orgId = querySnapshot.docs[0].id;
        // Ensure user is added to the members map of the existing default org
        const orgRef = doc(firestore, 'organizations', orgId);
        await setDoc(orgRef, { members: { [user.uid]: 'Admin' } }, { merge: true });
      }

      const { email, photoURL, displayName } = user;
      const name = displayName || (email ? email.split('@')[0] : 'New User');
      
      const userProfileData = {
          id: user.uid, // Required by security rules
          name: name,
          email: email || '',
          avatarUrl: photoURL || '',
          role: 'Admin',
          organizationId: orgId,
          organizationIds: [orgId],
          isDeleted: false,
        };

      await setDoc(userDocRef, userProfileData);
    } else {
      const currentData = userDoc.data();
      const updates: any = {};
      
      // Migration: Ensure organizationIds array exists
      if (!currentData.organizationIds || !Array.isArray(currentData.organizationIds)) {
        updates.organizationIds = [currentData.organizationId || 'missing-org'];
      }
      
      if (Object.keys(updates).length > 0) {
        await setDoc(userDocRef, updates, { merge: true });
      }

      // Sync Check: Ensure the user's role is reflected in the organization's membership map
      if (currentData.organizationId) {
        const orgRef = doc(firestore, 'organizations', currentData.organizationId);
        const role = currentData.role || 'Admin';
        await setDoc(orgRef, { members: { [user.uid]: role } }, { merge: true });
      }
    }

    // Ensure global admin status
    if (user.email === GLOBAL_ADMIN_EMAIL) {
        const globalAdminDocRef = doc(firestore, 'globalAdmins', user.uid);
        const globalAdminDoc = await getDoc(globalAdminDocRef);
        if (!globalAdminDoc.exists()) {
            await setDoc(globalAdminDocRef, { active: true });
        }
    }

  } catch (error: any) {
    console.error('Profile initialization failed:', error.message);
  }
};
