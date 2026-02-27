'use client';

import { SidebarTrigger } from '../ui/sidebar';
import { useUser } from '@/firebase';

export default function AppHeader() {
  const { userData } = useUser();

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
