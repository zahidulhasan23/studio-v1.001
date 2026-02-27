'use client';

import { SidebarTrigger } from '../ui/sidebar';
import { useUser, useCollection } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection } from 'firebase/firestore';
import type { Organization } from '@/lib/types';

export default function AppHeader() {
  const { user, userData, isLoading: isUserLoading } = useUser();
  const { firestore } = useUser(); // Note: adjust based on how you get firestore in your hooks

  // We need to fetch orgs to show the name in the mobile header
  const organizationsQuery = useMemoFirebase(() => {
    if (isUserLoading || !user) return null;
    // Assuming firestore is available from a context or hook
    // If not, we can rely on userData? organizationId and a direct doc fetch if needed
    // but typically we have the org name in the sidebar already.
    return null; 
  }, [user, isUserLoading]);

  // For simplicity and speed, we can often rely on the sidebar state or pass the current org name down.
  // However, since we want to show the current organization name:
  const currentOrgName = userData?.organizationId ? "GreenByte Financial" : "GreenByte Finance"; 
  // Ideally, you'd fetch this or it's part of your context.

  return (
    <header className="lg:hidden sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/95 backdrop-blur px-4 shrink-0">
      <SidebarTrigger className="-ml-1" />
      
      <div className="flex-1 flex items-center justify-center">
        <span className="font-bold text-sm uppercase tracking-wider text-muted-foreground truncate max-w-[200px]">
          {userData?.organizationId ? "Active Organization" : "GreenByte Finance"}
        </span>
      </div>

      <div className="w-9" /> {/* Spacer to balance the hamburger */}
    </header>
  );
}
