'use client';

import AppSidebar from '@/components/layout/app-sidebar';
import AppHeader from '@/components/layout/app-header';
import { SidebarProvider, SidebarInset } from '@/components/ui/sidebar';
import { useUser, UserProvider } from '@/firebase'; // Import UserProvider
import Loader from '@/components/loader';
import { AuthProvider } from '@/firebase/auth/auth-context';

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const { loading } = useUser();

  if (loading) {
    return <Loader />;
  }

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="flex flex-col min-h-screen bg-background">
        <AppHeader />
        <main className="flex-1 p-4 md:p-6 lg:p-10 overflow-y-auto">
          <div className="w-full h-full">
            {children}
          </div>
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <UserProvider>
        <AppLayoutContent>{children}</AppLayoutContent>
      </UserProvider>
    </AuthProvider>
  );
}
