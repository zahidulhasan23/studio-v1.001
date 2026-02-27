import { Timestamp } from 'firebase/firestore';

export interface UserData {
  organizationId: string;
  name: string;
  email: string;
}

export interface Organization {
  id: string;
  name: string;
  ownerId: string;
}

export interface BankAccount {
  id: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  branchName: string;
  currentBalance: number;
  organizationId: string;
}

export interface Income {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  category: 'Donation' | 'Student Fees' | 'Other';
  description: string;
  organizationId: string;
  userId: string;
  donorId?: string;
  bankAccountId: string;
  proofUrl?: string;
}

export interface Expense {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  category: string;
  description: string;
  organizationId: string;
  userId: string;
  bankAccountId: string;
  proofUrl?: string;
}

export interface Donor {
  id: string;
  name: string;
  fatherName?: string;
  phone?: string;
  monthlyAmount: number;
  note?: string;
  organizationId: string;
  type: 'Donor' | 'Student';
  activeYears?: number[];
  status?: 'Active' | 'Inactive';
}

export interface Student extends Donor {
  className?: string;
  studentId?: string;
  classRoll?: string;
  address?: string;
}

export interface Liability {
  id: string;
  lenderName: string;
  amount: number;
  dueDate: Timestamp | Date | string;
  description?: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
}
