
'use client';

import { 
  collection, 
  addDoc, 
  Timestamp, 
  Firestore,
  doc,
  updateDoc,
  WriteBatch
} from 'firebase/firestore';
import type { AuditLog } from './types';

/**
 * Records an activity log entry for auditing purposes.
 */
export const recordAuditLog = (
  firestore: Firestore,
  orgId: string,
  log: Omit<AuditLog, 'id' | 'timestamp' | 'organizationId'>
) => {
  const logData = {
    ...log,
    organizationId: orgId,
    timestamp: Timestamp.now()
  };

  // Trigger addDoc directly (non-blocking)
  addDoc(collection(firestore, `organizations/${orgId}/auditLogs`), logData)
    .catch((err) => {
      console.error('Failed to record audit log:', err);
    });
};

/**
 * Moves a document to a "trash" state by marking it as trashed.
 * This allows for recovery within a 30-day window.
 *
 * @param firestore - The Firestore instance.
 * @param collectionPath - The path to the collection containing the document.
 * @param docId - The ID of the document to move to trash.
 * @param batch - (Optional) A WriteBatch to include this operation in.
 */
export const moveToTrash = async (
  firestore: Firestore,
  collectionPath: string,
  docId: string,
  batch?: WriteBatch
) => {
  const docRef = doc(firestore, collectionPath, docId);
  const trashData = {
    isTrashed: true,
    trashedAt: Timestamp.now(),
  };

  if (batch) {
    batch.update(docRef, trashData);
  } else {
    await updateDoc(docRef, trashData);
  }
};
