
import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import { createBackup, uploadToGoogleDrive } from './backup';

admin.initializeApp();

// Existing functions
export const onOrganizationUpdated = functions.firestore
  .document('organizations/{orgId}')
  .onUpdate(async (change, context) => {
    const orgId = context.params.orgId;
    const beforeData = change.before.data();
    const afterData = change.after.data();

    const beforeMembers = beforeData.members || {};
    const afterMembers = afterData.members || {};

    const allMemberIds = [...new Set([...Object.keys(beforeMembers), ...Object.keys(afterMembers)])];

    const promises = allMemberIds.map(async (uid) => {
      const beforeRole = beforeMembers[uid];
      const afterRole = afterMembers[uid];

      if (beforeRole !== afterRole) {
        try {
          const user = await admin.auth().getUser(uid);
          const currentClaims = user.customClaims || {};
          const newRoles = { ...(currentClaims.roles || {}), [orgId]: afterRole };

          if (afterRole === null || afterRole === undefined) {
            delete newRoles[orgId];
          }

          await admin.auth().setCustomUserClaims(uid, { ...currentClaims, roles: newRoles });
          console.log(`Successfully updated custom claims for user ${uid}.`);
        } catch (error) {
          console.error(`Error updating custom claims for user ${uid}:`, error);
        }
      }
    });

    await Promise.all(promises);
  });

export const setUserRole = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'You must be authenticated to make this change.');
  }

  const { userId, role, organizationId } = data;
  if (!userId || !role || !organizationId) {
    throw new functions.https.HttpsError('invalid-argument', 'The function must be called with "userId", "role", and "organizationId".');
  }

  const callerUid = context.auth.uid;
  const db = admin.firestore();

  try {
    const orgDoc = await db.collection('organizations').doc(organizationId).get();
    if (!orgDoc.exists) {
      throw new functions.https.HttpsError('not-found', 'Organization not found.');
    }

    const orgData = orgDoc.data();
    if (!orgData) {
      throw new functions.https.HttpsError('internal', 'Organization data is missing.');
    }

    const callerRole = orgData.members?.[callerUid];
    if (callerRole !== 'Admin' && callerRole !== 'Global Admin') {
      throw new functions.https.HttpsError('permission-denied', 'You do not have permission to change user roles.');
    }

    const userRef = db.collection('users').doc(userId);
    const orgRef = db.collection('organizations').doc(organizationId);

    const batch = db.batch();
    batch.update(userRef, { role: role });
    batch.update(orgRef, { [`members.${userId}`]: role });
    await batch.commit();

    return { success: true };
  } catch (error) {
    console.error("Error in setUserRole:", error);
    if (error instanceof functions.https.HttpsError) {
      throw error;
    }
    throw new functions.https.HttpsError('internal', 'An unexpected error occurred.');
  }
});

export const deleteUser = functions.https.onCall(async (data, context) => {
    if (!context.auth) {
      throw new functions.https.HttpsError('unauthenticated', 'You must be authenticated to make this change.');
    }
  
    const { userId, organizationId } = data;
    if (!userId || !organizationId) {
      throw new functions.https.HttpsError('invalid-argument', 'The function must be called with "userId" and "organizationId".');
    }
  
    const callerUid = context.auth.uid;
    const db = admin.firestore();
  
    try {
      const orgDoc = await db.collection('organizations').doc(organizationId).get();
      if (!orgDoc.exists) {
        throw new functions.https.HttpsError('not-found', 'Organization not found.');
      }
  
      const orgData = orgDoc.data();
      if (!orgData) {
        throw new functions.https.HttpsError('internal', 'Organization data is missing.');
      }
  
      const callerRole = orgData.members?.[callerUid];
      if (callerRole !== 'Admin' && callerRole !== 'Global Admin') {
        throw new functions.https.HttpsError('permission-denied', 'You do not have permission to delete users.');
      }
  
      try {
        await admin.auth().deleteUser(userId);
      } catch (error: any) {
        if (error.code !== 'auth/user-not-found') {
          throw error;
        }
        console.log(`User ${userId} not found in auth, proceeding with Firestore deletion.`);
      }
  
      const userRef = db.collection('users').doc(userId);
      const orgRef = db.collection('organizations').doc(organizationId);
  
      const batch = db.batch();
      batch.delete(userRef);
      batch.update(orgRef, { [`members.${userId}`]: admin.firestore.FieldValue.delete() });
      await batch.commit();
  
      return { success: true };
    } catch (error) {
      console.error("Error in deleteUser:", error);
      if (error instanceof functions.https.HttpsError) {
        throw error;
      }
      throw new functions.https.HttpsError('internal', 'An unexpected error occurred.');
    }
});

// Google Drive functions
export { getGoogleDriveAuthUrl, saveGoogleDriveCredentials } from './google-drive';

// Scheduled backup function
export const dailyBackup = functions.pubsub.schedule('every 24 hours').onRun(async (context) => {
    const firestore = admin.firestore();
    const organizationsRef = firestore.collection('organizations');
    const snapshot = await organizationsRef.get();

    for (const doc of snapshot.docs) {
        const orgData = doc.data();
        if (orgData.googleDrive && orgData.googleDrive.credentials) {
            console.log(`Starting backup for organization ${doc.id}`);
            const backupData = await createBackup(doc.id);
            await uploadToGoogleDrive(orgData.googleDrive.credentials, backupData, doc.id);
            console.log(`Backup for organization ${doc.id} completed.`);
        }
    }
});
