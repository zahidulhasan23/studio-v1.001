
import { UserProfile } from '@/lib/types';

type Action = 'create' | 'read' | 'update' | 'delete';
type Page = 
  | 'dashboard'
  | 'income'
  | 'expenses'
  | 'donations'
  | 'student-fees'
  | 'bank-transactions'
  | 'liabilities'
  | 'liability-payment'
  | 'balance-sheet'
  | 'ledger'
  | 'profile'
  | 'users'
  | 'organization-management'
  | 'settings'
  | 'trash';

const ROLES: Record<UserProfile['role'], Partial<Record<Page, Action[]>>> = {
    viewer: {
        dashboard: ['read'],
        income: ['read'],
        expenses: ['read'],
        donations: ['read'],
        "student-fees": ['read'],
        "bank-transactions": ['read'],
        liabilities: ['read'],
        "liability-payment": ['read'],
        "balance-sheet": ['read'],
        ledger: ['read'],
        profile: ['read', 'update'],
    },
    contributor: {
        dashboard: ['read'],
        income: ['read', 'create'],
        expenses: ['read', 'create'],
        donations: ['read', 'create'],
        "student-fees": ['read', 'create'],
        "bank-transactions": ['read', 'create'],
        liabilities: ['read', 'create'],
        "liability-payment": ['read', 'create'],
        "balance-sheet": ['read'],
        ledger: ['read'],
        profile: ['read', 'update'],
    },
    admin: {
        dashboard: ['read'],
        income: ['read', 'create', 'update', 'delete'],
        expenses: ['read', 'create', 'update', 'delete'],
        donations: ['read', 'create', 'update', 'delete'],
        "student-fees": ['read', 'create', 'update', 'delete'],
        "bank-transactions": ['read', 'create', 'update', 'delete'],
        liabilities: ['read', 'create', 'update', 'delete'],
        "liability-payment": ['read', 'create', 'update', 'delete'],
        "balance-sheet": ['read'],
        ledger: ['read'],
        profile: ['read', 'update'],
        "organization-management": ['read', 'update'],
    },
    global_admin: {
        dashboard: ['read', 'create', 'update', 'delete'],
        income: ['read', 'create', 'update', 'delete'],
        expenses: ['read', 'create', 'update', 'delete'],
        donations: ['read', 'create', 'update', 'delete'],
        "student-fees": ['read', 'create', 'update', 'delete'],
        "bank-transactions": ['read', 'create', 'update', 'delete'],
        liabilities: ['read', 'create', 'update', 'delete'],
        "liability-payment": ['read', 'create', 'update', 'delete'],
        "balance-sheet": ['read', 'create', 'update', 'delete'],
        ledger: ['read', 'create', 'update', 'delete'],
        profile: ['read', 'create', 'update', 'delete'],
        users: ['read', 'create', 'update', 'delete'],
        "organization-management": ['read', 'create', 'update', 'delete'],
        settings: ['read', 'create', 'update', 'delete'],
        trash: ['read', 'create', 'update', 'delete'],
    }
};

export const hasPermission = (role: UserProfile['role'], page: Page, action: Action) => {
    return ROLES[role]?.[page]?.includes(action) ?? false;
}
