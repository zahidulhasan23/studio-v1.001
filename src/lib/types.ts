
import type { Timestamp } from 'firebase/firestore';

export type Organization = {
  id: string;
  name: string;
  logo: string; // Icon name from lucide-react
  activePages?: string[];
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
};

export type Transaction = {
  id: string;
  type: 'Income' | 'Expense' | 'Liability';
  amount: number;
  date: Timestamp | Date;
  description: string;
  category: string;
  organizationId: string;
  userId: string;
  proofUrl?: string;
};

export type Category = {
  id: string;
  name: string;
  type: 'Income' | 'Expense' | 'Liability';
  icon: string; // Icon name from lucide-react
  organizationId: string;
};
