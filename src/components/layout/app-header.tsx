'use client';

import { SidebarTrigger } from '../ui/sidebar';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Organization } from '@/lib/types';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';

export default function AppHeader() {
  const { user, userData } = useUser();
  const firestore = useFirestore();

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore || !user) return null;
    return collection(firestore, 'organizations');
  }, [firestore, user]);

  const { data: allOrganizations } = useCollection<Organization>(organizationsQuery);

  const currentOrganization = allOrganizations?.find(
    (org) => org.id === userData?.organizationId
  );

  return (
    <header className="lg:hidden sticky top-0 z-30 flex h-16 items-center gap-4 border-b bg-background/95 backdrop-blur px-4 shrink-0">
      <SidebarTrigger className="-ml-1" />
      
      <div className="flex-1 flex items-center justify-center">
        <span className="font-bold text-sm uppercase tracking-wider text-muted-foreground truncate max-w-[200px]">
          {currentOrganization?.name || "GreenByte Finance"}
        </span>
      </div>

      {/* Placeholder to balance the layout */}
      <div className="w-9" />
    </header>
  );
}
