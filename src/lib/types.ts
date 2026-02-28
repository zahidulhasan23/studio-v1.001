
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
  logo?: string;
  activePages?: string[];
  reportHeading?: {
    line1: string;
    line2: string;
    line3: string;
  };
  members?: Record<string, string>;
}

export interface BankAccount {
  id: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  bankBranch: string;
  accountType: 'Savings' | 'Current' | 'FDR' | 'DPS';
  initialBalance: number;
  currentBalance: number;
  organizationId: string;
}

export interface Income {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  category: 'Donation' | 'Student Fees' | 'Other' | string;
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
  currentBalance: number;
  dueDate: Timestamp | Date | string;
  description?: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
}

export interface LiabilityPayment {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  description: string;
  organizationId: string;
  userId: string;
  liabilityId: string;
}

export interface BankTransaction {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  description: string;
  type: 'Deposit' | 'Withdraw' | 'Charges' | 'Profit';
  bankAccountId: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
}

export type Transaction = (Income | Expense) & { type: 'Income' | 'Expense' };
