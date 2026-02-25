import { doc, setDoc, getDoc, getFirestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';

// This is a simplified example. In a real app, you'd want to handle this more robustly.
// For example, you might have a dedicated "organizations" collection and assign users to it.
const HARDCODED_ORGANIZATION_ID = 'YOUR_HARDCODED_ORGANIZATION_ID'; // Replace with a real org ID from your DB

export const createUserProfile = async (user: User) => {
  if (!user) return;

  const firestore = getFirestore();
  const userDocRef = doc(firestore, 'users', user.uid);
  const userDoc = await getDoc(userDocRef);

  // If the user document doesn't exist, create it.
  if (!userDoc.exists()) {
    const { displayName, email, photoURL } = user;
    try {
      await setDoc(userDocRef, {
        name: displayName,
        email: email,
        avatarUrl: photoURL,
        role: 'Admin', // Default role
        organizationId: HARDCODED_ORGANIZATION_ID,
      });
    } catch (error) {
      console.error('Error creating user profile:', error);
    }
  }
};
