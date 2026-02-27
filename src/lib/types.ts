import type { Timestamp } from 'firebase/firestore';

export type Organization = {
  id: string;
  name: string;
  logo: string; // Icon name from lucide-react
  activePages?: string[];
  members?: Record<string, Role>;
};

export type Role = 'Admin' | 'Contributor' | 'Viewer';

export type UserProfile = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  role: Role;
  organizationId: string; // Active organization
  organizationIds: string[]; // List of organizations member belongs to
  phone?: string;
  appearance?: {
    font?: string;
    color?: string;
    texture?: string;
  };
};

export type BankAccount = {
  id: string;
  organizationId: string;
  accountName: string;
  bankName: string;
  lastFourDigits: string;
  currentBalance: number;
};

export type Income = {
  id: string;
  amount: number;
  date: Timestamp | Date;
  description: string;
  category: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
  donorId?: string; // Link to donor/student for monthly tracking
};

export type Expense = {
  id: string;
  amount: number;
  date: Timestamp | Date;
  description: string;
  category: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
};

export type Liability = {
  id: string;
  personOrOrganizationName: string;
  description: string;
  originalAmount: number;
  currentBalance: number;
  date: Timestamp | Date;
  dueDate?: Timestamp | Date;
  organizationId: string;
  userId: string;
  proofUrl?: string;
};

export type LiabilityPayment = {
  id: string;
  liabilityId: string;
  amount: number;
  date: Timestamp | Date;
  description: string;
  organizationId: string;
  userId: string;
};

export type BankTransaction = {
  id: string;
  bankAccountId: string;
  amount: number;
  date: Timestamp | Date;
  description: string;
  type: 'Deposit' | 'Withdraw' | 'Charges' | 'Profit';
  organizationId: string;
  userId: string;
};

export type Transaction = (Income | Expense) & { type: 'Income' | 'Expense' };

export type Category = {
  id: string;
  name: string;
  type: 'Income' | 'Expense';
  icon: string; // Icon name from lucide-react
  organizationId: string;
};

export type Donor = {
  id: string;
  organizationId: string;
  name: string;
  email?: string;
  phone?: string;
  monthlyAmount: number;
  status: 'Active' | 'Inactive';
  activeYears?: number[]; // Years this donor is actively participating in
  type?: 'Donor' | 'Student'; // To distinguish between standard donors and students
};
