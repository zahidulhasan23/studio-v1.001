
import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, initializeFirestore, type Firestore, persistentLocalCache, collection, getDocs, addDoc, query, where, limit, doc, updateDoc, writeBatch } from 'firebase/firestore';
import { getAuth, type Auth } from 'firebase/auth';
import { firebaseConfig } from './config';

interface FirebaseServices {
  app: FirebaseApp;
  firestore: Firestore;
  auth: Auth;
}

let firestoreInstance: Firestore | null = null;
let isDefaultOrgSetupDone = false; // Flag to prevent multiple executions

async function setupDefaultOrganization(firestore: Firestore) {
    if (isDefaultOrgSetupDone) return;
    isDefaultOrgSetupDone = true;

    const orgsCollection = collection(firestore, 'organizations');
    const orgsSnapshot = await getDocs(orgsCollection);

    let defaultOrgId: string;

    if (orgsSnapshot.empty) {
        console.log("No organizations found, creating a default one.");
        const defaultOrg = {
            name: 'Default Organization',
            createdAt: new Date(),
        };
        const docRef = await addDoc(orgsCollection, defaultOrg);
        defaultOrgId = docRef.id;
        console.log(`Default organization created with ID: ${defaultOrgId}`);
    } else {
        defaultOrgId = orgsSnapshot.docs[0].id;
    }

    const usersCollection = collection(firestore, 'users');
    const q = query(usersCollection, where("email", "==", "zahidulhasan23@gmail.com"), limit(1));
    const userSnapshot = await getDocs(q);

    if (!userSnapshot.empty) {
        const userDoc = userSnapshot.docs[0];
        const userData = userDoc.data();
        
        const organizationRoles = Array.isArray(userData.organizationRoles) ? userData.organizationRoles : [];
        const orgRoleExists = organizationRoles.some(role => role.organizationId === defaultOrgId);

        if (!orgRoleExists) {
            console.log("Assigning Global Admin to the default organization.");
            const batch = writeBatch(firestore);
            const userRef = doc(firestore, 'users', userDoc.id);
            
            const newRole = { organizationId: defaultOrgId, role: 'Admin' };
            organizationRoles.push(newRole);

            batch.update(userRef, { 
                organizationRoles: organizationRoles,
                organizationId: defaultOrgId
            });

            await batch.commit();
            console.log("Global Admin assigned to default organization.");
        }
    }
}


export function initializeFirebase(): FirebaseServices {
  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);

  if (!firestoreInstance) {
    // Check if running in a browser environment
    if (typeof window !== 'undefined') {
      try {
        // Use initializeFirestore to enable persistence
        firestoreInstance = initializeFirestore(app, {
          cache: persistentLocalCache({})
        });
        setupDefaultOrganization(firestoreInstance);
      } catch (error: any) {
        if (error.code === 'failed-precondition') {
          // Multiple tabs open, persistence can only be enabled in one tab at a time.
          console.warn('Firestore persistence failed to initialize. This can happen if multiple tabs are open.');
        } else if (error.code === 'unimplemented') {
          // The current browser does not support all of the features required to enable persistence
          console.warn('Firestore persistence is not supported in this browser.');
        }
        // In case of error, fall back to the default getFirestore instance.
        firestoreInstance = getFirestore(app);
      }
    } else {
      // For server-side rendering, just get the default Firestore instance
      firestoreInstance = getFirestore(app);
    }
  }

  return { app, firestore: firestoreInstance, auth };
}
