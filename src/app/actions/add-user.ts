'use server';

import { getAuth } from 'firebase-admin/auth';
import { initializeApp, getApps, cert, App } from 'firebase-admin/app';

let adminApp: App;

if (!getApps().length) {
  // The GCLOUD_PROJECT environment variable is a reliable indicator of a Google Cloud environment,
  // including Firebase App Hosting.
  if (process.env.GCLOUD_PROJECT) {
    // In a Google Cloud environment, the SDK automatically discovers credentials.
    adminApp = initializeApp();
  } else {
    // For local development, use the service account key from the environment variable.
    if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
      throw new Error('Firebase Admin SDK Service Account Key is not set. Please set the FIREBASE_SERVICE_ACCOUNT_KEY environment variable for local development.');
    }
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    adminApp = initializeApp({
      credential: cert(serviceAccount),
    });
  }
} else {
  adminApp = getApps()[0];
}

const adminAuth = getAuth(adminApp);

export async function createUser(email: string, name: string, password: string) {
  try {
    const userRecord = await adminAuth.createUser({
      email,
      password,
      displayName: name,
      emailVerified: true,
    });
    return { success: true, uid: userRecord.uid };
  } catch (error: any) {
    if (error.code === 'auth/email-already-exists') {
        return { success: false, error: 'A user with this email address already exists.' };
    }
    console.error('Error creating user:', error);
    return { success: false, error: error.message };
  }
}

export async function updateUserPassword(uid: string, password: string) {
    try {
        await adminAuth.updateUser(uid, { password });
        return { success: true };
    } catch (error: any) {
        console.error('Error updating password:', error);
        return { success: false, error: error.message };
    }
}

export async function deleteUser(uid: string) {
    try {
        await adminAuth.deleteUser(uid);
        return { success: true };
    } catch (error: any) {
        console.error('Error deleting user:', error);
        return { success: false, error: error.message };
    }
}
