'use server';

import admin from 'firebase-admin';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  try {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
    });
  } catch (e) {
    console.error('Firebase admin initialization error', e);
  }
}

const firestore = admin.firestore();
const auth = admin.auth();

async function getCallingUserId(): Promise<string | null> {
    try {
        const sessionCookie = cookies().get('__session')?.value || '';
        if (!sessionCookie) return null;
        const decodedToken = await auth.verifySessionCookie(sessionCookie, true);
        return decodedToken.uid;
    } catch (error) {
        console.error('Error verifying session cookie:', error);
        return null;
    }
}

/**
 * A secure, server-side action to make a user a global admin.
 * It verifies that the user making the request is already a global admin.
 * @param email The email of the user to promote.
 * @returns An object with a success flag and an optional error message.
 */
export async function makeUserGlobalAdmin(email: string): Promise<{ success: boolean; error?: string }> {
  try {
    const callingUserId = await getCallingUserId();

    if (!callingUserId) {
      return { success: false, error: 'Authentication failed. Please sign in again.' };
    }

    // 1. Check if the calling user is a Global Admin.
    const callingUserDoc = await firestore.collection('users').doc(callingUserId).get();
    if (!callingUserDoc.exists || callingUserDoc.data()?.role !== 'Global Admin') {
      return { success: false, error: 'You do not have permission to perform this action.' };
    }

    // 2. Find the target user by email.
    const userQuery = await firestore.collection('users').where('email', '==', email).limit(1).get();
    if (userQuery.empty) {
      return { success: false, error: `User with email ${email} not found.` };
    }
    const targetUserDoc = userQuery.docs[0];

    // 3. Update the target user's role to 'Global Admin'.
    await firestore.collection('users').doc(targetUserDoc.id).update({
      role: 'Global Admin'
    });

    // 4. Revalidate the paths to reflect the change.
    revalidatePath('/organization-management');

    return { success: true };

  } catch (error: any) {
    console.error('Error in makeUserGlobalAdmin:', error);
    if (error.code === 'auth/session-cookie-expired' || error.code === 'auth/session-cookie-revoked') {
        return { success: false, error: 'Your session has expired. Please sign in again.' };
    }
    return { success: false, error: 'An unexpected error occurred on the server.' };
  }
}
