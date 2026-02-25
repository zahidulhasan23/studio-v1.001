'use client';

import { SidebarTrigger } from '../ui/sidebar';

export default function AppHeader() {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-start gap-4 border-b bg-background px-4 pt-[10px] sm:static sm:h-auto sm:border-0 sm:bg-transparent sm:px-6">
      <SidebarTrigger />
    </header>
  );
}
