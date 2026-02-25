'use client';

import { createContext } from 'react';
import type { User } from 'firebase/auth';
import type { UserProfile } from '@/lib/types';

export interface UserContextValue {
  user: User | null;
  userData: UserProfile | null;
  loading: boolean;
}

export const UserContext = createContext<UserContextValue>({
  user: null,
  userData: null,
  loading: true,
});
