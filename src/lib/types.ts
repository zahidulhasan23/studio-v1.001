import type { Timestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  organizationId?: string;
  roles: string[];
}

export interface Organization {
  id?: string;
  name: string;
  ownerId: string;
  members: string[];
  reportHeadingLines?: HeadingLine[];
  pdfBodyFontSize?: number;
  pdfHeadingFontSize?: number;
}

export interface HeadingLine {
  text: string;
  fontSize: number;
  isBold: boolean;
  isArabic: boolean;
  spacing: number;
}

export interface Income {
  id?: string;
  date: Timestamp | Date | string;
  category: string;
  amount: number;
  description: string;
}

export interface Expense {
  id?: string;
  date: Timestamp | Date | string;
  category: string;
  amount: number;
  description: string;
}

export interface BankAccount {
  id?: string;
  accountName: string;
  bankName: string;
  accountNumber: string;
  IBAN: string;
  openingBalance: number;
  currentBalance: number;
  isPrimary: boolean;
  notes: string;
}

export interface BankTransaction {
  id?: string;
  accountId: string;
  date: Timestamp | Date | string;
  type: 'Deposit' | 'Withdrawal' | 'Transfer';
  category: string;
  amount: number;
  description: string;
  fromAccountId?: string;
  toAccountId?: string;
}

export interface Liability {
  id?: string;
  lenderName: string;
  initialAmount: number;
  currentBalance: number;
  interestRate: number;
  startDate: Timestamp | Date | string;
  paymentDate: string; 
  notes: string;
}

export interface LiabilityPayment {
  id?: string;
  liabilityId: string;
  date: Timestamp | Date | string;
  amount: number;
  principal: number;
  interest: number;
  notes: string;
}

export interface Report {
  id?: string;
  title: string;
  type: string; 
  startDate: string;
  endDate: string;
  generatedAt: Timestamp;
  data: any; 
}
