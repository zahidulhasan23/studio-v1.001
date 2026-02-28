
'use client';

import { 
  doc, 
  setDoc, 
  deleteDoc, 
  collection, 
  addDoc, 
  Firestore, 
  Timestamp,
  writeBatch
} from 'firebase/firestore';

/**
 * Moves a document to the centralized trash collection.
 * This effectively implements logical deletion with physical segregation.
 */
export const moveToTrash = async (
  firestore: Firestore,
  originalPath: string,
  entityType: string,
  data: any,
  userId: string,
  userName: string
) => {
  const batch = writeBatch(firestore);
  
  const trashRef = collection(firestore, 'trashItems');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30 days

  // 1. Create the trash record
  const newTrashItem = {
    originalPath,
    entityType,
    data,
    deletedByUserId: userId,
    deletedByUserName: userName,
    deletedAt: Timestamp.fromDate(now),
    expiresAt: Timestamp.fromDate(expiresAt)
  };

  // Note: addDoc is used here, but we could generate an ID if needed for the batch.
  // To keep it atomic, we generate a ref manually.
  const trashDocRef = doc(trashRef);
  batch.set(trashDocRef, newTrashItem);

  // 2. Remove from original location
  const originalDocRef = doc(firestore, originalPath);
  batch.delete(originalDocRef);

  await batch.commit();
};

/**
 * Restores an item from trash to its original location.
 */
export const restoreFromTrash = async (
  firestore: Firestore,
  trashItemId: string,
  originalPath: string,
  data: any
) => {
  const batch = writeBatch(firestore);

  // 1. Re-create in original location
  const originalDocRef = doc(firestore, originalPath);
  batch.set(originalDocRef, data);

  // 2. Remove from trash
  const trashDocRef = doc(firestore, 'trashItems', trashItemId);
  batch.delete(trashDocRef);

  await batch.commit();
};

/**
 * Permanently deletes an item from trash.
 */
export const permanentlyDelete = async (
  firestore: Firestore,
  trashItemId: string
) => {
  const trashDocRef = doc(firestore, 'trashItems', trashItemId);
  await deleteDoc(trashDocRef);
};
