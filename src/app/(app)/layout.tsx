'use client';

import AppSidebar from '@/components/layout/app-sidebar';
import AppHeader from '@/components/layout/app-header';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { useUser, UserProvider } from '@/firebase';
import Loader from '@/components/loader';
import { ScrollToTopButton } from '@/components/ScrollToTopButton';

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { loading } = useUser();

  if (loading) {
    return <Loader />;
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="flex flex-col min-h-screen w-full min-w-0 bg-background overflow-x-hidden">
        <AppHeader />
        <main className="flex-1 p-4 md:p-6 lg:p-10 relative w-full">
          {children}
        </main>
        <ScrollToTopButton />
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <UserProvider>
      <AppLayoutContent>{children}</AppLayoutContent>
    </UserProvider>
  );
}