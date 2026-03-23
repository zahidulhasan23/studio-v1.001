"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteUser = exports.setUserRole = exports.onOrganizationUpdated = void 0;
const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();
exports.onOrganizationUpdated = functions.firestore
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
                const newRoles = Object.assign(Object.assign({}, (currentClaims.roles || {})), { [orgId]: afterRole });
                if (afterRole === null || afterRole === undefined) {
                    delete newRoles[orgId];
                }
                await admin.auth().setCustomUserClaims(uid, Object.assign(Object.assign({}, currentClaims), { roles: newRoles }));
                console.log(`Successfully updated custom claims for user ${uid}.`);
            }
            catch (error) {
                console.error(`Error updating custom claims for user ${uid}:`, error);
            }
        }
    });
    await Promise.all(promises);
});
exports.setUserRole = functions.https.onCall(async (data, context) => {
    var _a;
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
        const callerRole = (_a = orgData.members) === null || _a === void 0 ? void 0 : _a[callerUid];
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
    }
    catch (error) {
        console.error("Error in setUserRole:", error);
        if (error instanceof functions.https.HttpsError) {
            throw error;
        }
        throw new functions.https.HttpsError('internal', 'An unexpected error occurred.');
    }
});
exports.deleteUser = functions.https.onCall(async (data, context) => {
    var _a;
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
        const callerRole = (_a = orgData.members) === null || _a === void 0 ? void 0 : _a[callerUid];
        if (callerRole !== 'Admin' && callerRole !== 'Global Admin') {
            throw new functions.https.HttpsError('permission-denied', 'You do not have permission to delete users.');
        }
        try {
            await admin.auth().deleteUser(userId);
        }
        catch (error) {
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
    }
    catch (error) {
        console.error("Error in deleteUser:", error);
        if (error instanceof functions.https.HttpsError) {
            throw error;
        }
        throw new functions.https.HttpsError('internal', 'An unexpected error occurred.');
    }
});
//# sourceMappingURL=index.js.map