
import { collection, CollectionReference, DocumentData } from 'firebase/firestore';
import { initializeFirebase } from '@/firebase/initialize';

const { firestore } = initializeFirebase();

const createCollection = <T = DocumentData>(collectionName: string) => {
  return collection(firestore, collectionName) as CollectionReference<T>;
};

export const collections = {
  users: createCollection('users'),
  organizations: createCollection('organizations'),
  income: createCollection('income'),
  expenses: createCollection('expenses'),
  categories: createCollection('categories'),
  donors: createCollection('donors'),
  employees: createCollection('employees'),
  liabilities: createCollection('liabilities'),
  bankAccounts: createCollection('bankAccounts'),
  bankTransactions: createCollection('bankTransactions'),
  auditLogs: createCollection('auditLogs'),
  trash: createCollection('trash'),
};
