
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
