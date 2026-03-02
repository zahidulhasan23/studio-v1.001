import { doc, setDoc, getDoc, getFirestore, collection, addDoc, query, where, getDocs } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const DEFAULT_ORGANIZATION_NAME = 'My First Organization';
const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

/**
 * Ensures a user profile exists in Firestore and has a valid organization.
 * This is called on every login/auth state change.
 * It now performs an 'upsert' (create or update) to be more resilient.
 */
export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);

  try {
    let orgId: string;
    const userRole = 'Admin';

    // 1. Determine the Organization ID
    const orgsRef = collection(firestore, 'organizations');
    const orgQuery = query(orgsRef, where('name', '==', DEFAULT_ORGANIZATION_NAME));
    const orgSnapshot = await getDocs(orgQuery);

    if (orgSnapshot.empty) {
      // If the default organization doesn't exist, create it.
      const newOrgDoc = await addDoc(orgsRef, {
        name: DEFAULT_ORGANIZATION_NAME,
        logo: 'Landmark',
        ownerUserId: user.uid,
        members: { [user.uid]: userRole },
        activePages: ['/dashboard', '/income', '/expenses', '/donations', '/student-fees', '/reports', '/reports/summary', '/categories', '/upload-file', '/bank-transactions', '/liabilities', '/balance-sheet'],
      });
      orgId = newOrgDoc.id;
    } else {
      // If it exists, get its ID.
      orgId = orgSnapshot.docs[0].id;
    }

    // 2. Prepare the complete user profile data
    const { email, photoURL, displayName } = user;
    const name = displayName || email?.split('@')[0] || 'New User';
    const userProfileData = {
      id: user.uid,
      name: name,
      email: email || '',
      avatarUrl: photoURL || '',
      role: userRole,
      organizationId: orgId,
      organizationIds: [orgId],
      isDeleted: false,
    };

    // 3. Forcefully create or update the user document
    // Using { merge: true } ensures we don't overwrite existing fields if the doc exists.
    await setDoc(userDocRef, userProfileData, { merge: true });

    // 4. Unconditionally ensure the user is a member of the organization
    const orgRef = doc(firestore, 'organizations', orgId);
    await setDoc(orgRef, { members: { [user.uid]: userRole } }, { merge: true });

    // 5. Unconditionally ensure the global admin has their Firestore flag.
    if (user.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL) {
        const globalAdminDocRef = doc(firestore, 'globalAdmins', user.uid);
        await setDoc(globalAdminDocRef, { active: true });
    }

  } catch (error: any) {
    console.error('FATAL: Profile initialization failed. This is likely due to Firestore security rules.', error.message);
  }
};
