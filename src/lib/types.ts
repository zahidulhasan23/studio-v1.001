export type Organization = {
  id: string;
  name: string;
  logo: React.ComponentType<{ className?: string }>;
};

export type Role = 'Admin' | 'Contributor' | 'Viewer';

export type User = {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  role: Role;
};

export type Transaction = {
  id: string;
  type: 'Income' | 'Expense';
  amount: number;
  date: Date;
  description: string;
  category: string;
  organizationId: string;
};

export type Category = {
  id: string;
  name: string;
  type: 'Income' | 'Expense';
  icon: React.ComponentType<{ className?: string }>;
  organizationId: string;
};
