import type { Organization, User, Category, Transaction } from '@/lib/types';
import { Landmark, Briefcase, Leaf, HeartHandshake, Book, GraduationCap, Utensils, Home, Car, Shirt, Gamepad, Film, Plane, Gift, ShoppingCart } from 'lucide-react';

// This file used to contain mock data. It is now fetched from Firestore.
// The data below can be used to seed the database.

export const organizations: Omit<Organization, 'id'>[] = [
  { name: 'GreenByte Financial', logo: 'Landmark' },
  { name: 'Community Builders Inc.', logo: 'Briefcase' },
];

export const categories: Omit<Category, 'id' | 'organizationId'>[] = [
  // Income Categories
  { name: 'Donations', type: 'Income', icon: 'HeartHandshake' },
  { name: 'Grants', type: 'Income', icon: 'Book' },
  { name: 'Sales', type: 'Income', icon: 'ShoppingCart' },
  { name: 'Tuition Fees', type: 'Income', icon: 'GraduationCap' },

  // Expense Categories
  { name: 'Food & Dining', type: 'Expense', icon: 'Utensils' },
  { name: 'Rent & Utilities', type: 'Expense', icon: 'Home' },
  { name: 'Transportation', type: 'Expense', icon: 'Car' },
  { name: 'Salaries', type: 'Expense', icon: 'Utensils' },
  { name: 'Office Supplies', type: 'Expense', icon: 'Shirt' },
  { name: 'Marketing', type: 'Expense', icon: 'Gamepad' },
  { name: 'Travel', type: 'Expense', icon: 'Plane' },
  { name: 'Gifts', type: 'Expense', icon: 'Gift' },
];

// Transactions are now created dynamically per user.
