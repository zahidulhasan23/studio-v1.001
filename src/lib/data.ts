import type { Organization, User, Category, Transaction } from '@/lib/types';
import { Briefcase, Leaf, HeartHandshake, Book, GraduationCap, Utensils, Home, ShoppingCart, Car, Shirt, Gamepad, Film, Plane, Gift } from 'lucide-react';

export const organizations: Organization[] = [
  { id: 'org_1', name: 'GreenScape Solutions', logo: Leaf },
  { id: 'org_2', name: 'Community Builders Inc.', logo: Briefcase },
];

export const users: User[] = [
  { id: 'user_1', name: 'Alex Johnson', email: 'alex@greenscape.com', avatarUrl: 'https://picsum.photos/seed/user-1/100/100', role: 'Admin' },
  { id: 'user_2', name: 'Maria Garcia', email: 'maria@community.com', avatarUrl: 'https://picsum.photos/seed/user-2/100/100', role: 'Contributor' },
];

export const categories: Category[] = [
  // Income Categories
  { id: 'cat_inc_1', name: 'Donations', type: 'Income', icon: HeartHandshake, organizationId: 'org_1' },
  { id: 'cat_inc_2', name: 'Grants', type: 'Income', icon: Book, organizationId: 'org_1' },
  { id: 'cat_inc_3', name: 'Sales', type: 'Income', icon: ShoppingCart, organizationId: 'org_2' },
  { id: 'cat_inc_4', name: 'Tuition Fees', type: 'Income', icon: GraduationCap, organizationId: 'org_2' },

  // Expense Categories
  { id: 'cat_exp_1', name: 'Food & Dining', type: 'Expense', icon: Utensils, organizationId: 'org_1' },
  { id: 'cat_exp_2', name: 'Rent & Utilities', type: 'Expense', icon: Home, organizationId: 'org_1' },
  { id: 'cat_exp_3', name: 'Transportation', type: 'Expense', icon: Car, organizationId: 'org_1' },
  { id: 'cat_exp_4', name: 'Salaries', type: 'Expense', icon: Utensils, organizationId: 'org_2' },
  { id: 'cat_exp_5', name: 'Office Supplies', type: 'Expense', icon: Shirt, organizationId: 'org_2' },
  { id: 'cat_exp_6', name: 'Marketing', type: 'Expense', icon: Gamepad, organizationId: 'org_2' },
  { id: 'cat_exp_7', name: 'Travel', type: 'Expense', icon: Plane, organizationId: 'org_1' },
  { id: 'cat_exp_8', name: 'Gifts', type: 'Expense', icon: Gift, organizationId: 'org_2' },
];

const generateTransactions = (): Transaction[] => {
  const transactions: Transaction[] = [];
  const today = new Date();
  for (let i = 0; i < 50; i++) {
    const isIncome = Math.random() > 0.6;
    const org = Math.random() > 0.5 ? organizations[0] : organizations[1];
    const incomeCategories = categories.filter(c => c.type === 'Income' && c.organizationId === org.id);
    const expenseCategories = categories.filter(c => c.type === 'Expense' && c.organizationId === org.id);
    
    const date = new Date(today);
    date.setDate(today.getDate() - Math.floor(Math.random() * 90));

    transactions.push({
      id: `trans_${i + 1}`,
      type: isIncome ? 'Income' : 'Expense',
      amount: parseFloat((Math.random() * (isIncome ? 5000 : 1000) + (isIncome ? 200 : 20)).toFixed(2)),
      date: date,
      description: isIncome ? `Received funds for project ${i % 5}` : `Purchase of materials item ${i}`,
      category: isIncome 
        ? incomeCategories[Math.floor(Math.random() * incomeCategories.length)]?.name || 'Donations'
        : expenseCategories[Math.floor(Math.random() * expenseCategories.length)]?.name || 'Food & Dining',
      organizationId: org.id,
    });
  }
  return transactions;
};

export const transactions: Transaction[] = generateTransactions();
