'use client';

import AppSidebar from '@/components/layout/app-sidebar';
import { SidebarProvider } from '@/components/ui/sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex h-screen bg-background overflow-hidden">
        <AppSidebar />
        <main className="flex-1 overflow-y-auto p-6 lg:p-10 relative">
          {/* Canvas Texture Layer - Localized to main area */}
          <div className="texture-overlay" />
          
          <div className="mx-auto w-full max-w-6xl relative z-10">
            {children}
          </div>
        </main>
      </div>
    </SidebarProvider>
  );
}
