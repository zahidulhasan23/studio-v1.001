
import { Timestamp } from 'firebase/firestore';

export interface UserData {
  organizationId: string;
  name: string;
  email: string;
}

export interface HeadingLine {
  text: string;
  fontSize: number;
  isBold: boolean;
  spacing: number; // bottom margin in mm
  isArabic: boolean;
  lineHeight?: number;
}

export interface Organization {
  id: string;
  name: string;
  ownerId: string;
  logo?: string;
  activePages?: string[];
  reportHeadingLines?: HeadingLine[];
  pdfFontSizes?: {
    headingFontSize: number;
    bodyFontSize: number;
  };
  members?: Record<string, string>;
  order?: number;
  cashBalance?: number; // Added cashBalance
}

export interface CustomPalette {
  id: string;
  name: string;
  background: string;
  card: string;
  primary: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  phone?: string;
  role: 'Admin' | 'Contributor' | 'Viewer' | 'Global Admin';
  organizationId: string;
  organizationIds: string[];
  appearance?: {
    font?: string;
    color?: string;
    customPalettes?: CustomPalette[];
  };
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
  isTrashed?: boolean;
  date?: Timestamp | Date | string;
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
  isTrashed?: boolean;
}

export interface Expense {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  category: string;
  description: string;
  organizationId: string;
  userId: string;
  employeeId?: string;
  bankAccountId: string;
  proofUrl?: string;
  isTrashed?: boolean;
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
  isTrashed?: boolean;
}

export interface Employee {
    id: string;
    name: string;
    fatherName?: string;
    phone?: string;
    monthlySalary: number;
    note?: string;
    organizationId: string;
    type: 'Employee';
    activeYears?: number[];
    status?: 'Active' | 'Inactive';
    isTrashed?: boolean;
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
  takenDate: Timestamp | Date | string;
  dueDate: Timestamp | Date | string;
  description?: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
  isTrashed?: boolean;
}

export interface LiabilityPayment {
  id: string;
  amount: number;
  date: Timestamp | Date | string;
  paymentDate: Timestamp | Date | string;
  description: string;
  notes?: string;
  organizationId: string;
  liabilityId: string;
  paymentMethod: 'Bank' | 'Cash'; // Added paymentMethod
  bankAccountId?: string; // Made optional
  proofUrl?: string;
  userId: string;
  isTrashed?: boolean;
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
  isTrashed?: boolean;
}

export interface AuditLog {
  id: string;
  userId: string;
  userName: string;
  action: 'Create' | 'Update' | 'Delete' | 'Restore';
  entityType: 'Income' | 'Expense' | 'Donor' | 'Student' | 'BankTransaction' | 'BankAccount' | 'Liability' | 'LiabilityPayment' | 'Monthly Donor' | 'Monthly Donation';
  entityId: string;
  details: string;
  timestamp: Timestamp | Date | string;
  organizationId: string;
}

export interface TrashItem {
  id: string;
  originalPath: string;
  entityType: string;
  data: any;
  deletedByUserId: string;
  deletedByUserName: string;
  deletedAt: Timestamp | Date | string;
  expiresAt: Timestamp | Date | string;
}

export type Transaction = (Income | Expense) & { type: 'Income' | 'Expense' };

export interface Category {
  id: string;
  name: string;
  type: 'Income' | 'Expense';
  icon: string;
  organizationId: string;
  status?: 'Active' | 'Inactive';
  isTrashed?: boolean;
}
