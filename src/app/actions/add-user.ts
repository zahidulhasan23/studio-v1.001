
'use server';

import { getAuth } from 'firebase-admin/auth';
import { initializeApp, getApps, cert } from 'firebase-admin/app';

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY as string);

if (!getApps().length) {
  initializeApp({ credential: cert(serviceAccount) });
}

export async function createUser(email: string, name: string, password: string) {
  try {
    const userRecord = await getAuth().createUser({
      email,
      password,
      displayName: name,
      emailVerified: true, // You might want to set this to false and have a verification flow
    });
    return { success: true, uid: userRecord.uid };
  } catch (error: any) {
    // Provide a more specific error message if the user already exists
    if (error.code === 'auth/email-already-exists') {
        return { success: false, error: 'A user with this email address already exists.' };
    }
    return { success: false, error: error.message };
  }
}
