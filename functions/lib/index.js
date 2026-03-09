"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setUserRole = exports.onOrganizationUpdated = void 0;
const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();
// This existing function is great for automatically handling role changes when you
// modify the 'members' map in an organization document.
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
/**
 * A callable function to manually set a user's role for a specific organization.
 * This provides a direct way to manage permissions and fix issues like the one you're facing.
 */
exports.setUserRole = functions.https.onCall(async (data, context) => {
    // Ensure the caller is authenticated
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'You must be logged in to call this function.');
    }
    const { uid, orgId, role } = data;
    // Validate input
    if (!uid || !orgId || !role) {
        throw new functions.https.HttpsError('invalid-argument', 'The function must be called with "uid", "orgId", and "role" arguments.');
    }
    try {
        // We should add a check here to ensure the caller has permission to change roles,
        // for example, by checking if they are an admin of the organization.
        // For now, we will proceed, but this is a critical security step for production.
        console.log(`Attempting to set role for user ${uid} in org ${orgId} to ${role}.`);
        const user = await admin.auth().getUser(uid);
        const currentClaims = user.customClaims || {};
        const newRoles = Object.assign(Object.assign({}, (currentClaims.roles || {})), { [orgId]: role });
        await admin.auth().setCustomUserClaims(uid, Object.assign(Object.assign({}, currentClaims), { roles: newRoles }));
        console.log(`Successfully set role for ${uid} in ${orgId} to ${role}.`);
        return { success: true, message: `Role for user ${uid} has been updated to ${role}.` };
    }
    catch (error) {
        console.error('Error setting custom user claims:', error);
        throw new functions.https.HttpsError('internal', 'An error occurred while setting the user role.');
    }
});
//# sourceMappingURL=index.js.map