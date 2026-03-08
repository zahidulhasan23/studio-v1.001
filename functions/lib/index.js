"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onOrganizationUpdated = void 0;
const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();
exports.onOrganizationUpdated = functions.firestore
    .document('organizations/{orgId}')
    .onUpdate(async (change, context) => {
    const orgId = context.params.orgId;
    const beforeData = change.before.data();
    const afterData = change.after.data();
    // Get all members from before and after data
    const beforeMembers = beforeData.members || {};
    const afterMembers = afterData.members || {};
    // Combine all unique member IDs
    const allMemberIds = [...new Set([...Object.keys(beforeMembers), ...Object.keys(afterMembers)])];
    const promises = allMemberIds.map(async (uid) => {
        const beforeRole = beforeMembers[uid];
        const afterRole = afterMembers[uid];
        // If the role has changed, update the custom claims
        if (beforeRole !== afterRole) {
            try {
                const user = await admin.auth().getUser(uid);
                const currentClaims = user.customClaims || {};
                const newRoles = Object.assign(Object.assign({}, (currentClaims.roles || {})), { [orgId]: afterRole });
                // If the new role is null or undefined, remove the role from the claims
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
//# sourceMappingURL=index.js.map