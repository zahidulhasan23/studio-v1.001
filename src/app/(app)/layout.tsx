
'use client';

import AppSidebar from '@/components/layout/app-sidebar';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex h-screen w-screen bg-background overflow-hidden">
        <AppSidebar />
        <SidebarInset className="flex-1 overflow-hidden flex flex-col">
          <main className="flex-1 overflow-y-auto p-6 lg:p-10 relative">
            <div className="w-full relative z-10">
              {children}
            </div>
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
