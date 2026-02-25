import AppSidebar from '@/components/layout/app-sidebar';
import AppHeader from '@/components/layout/app-header';
import { SidebarProvider } from '@/components/ui/sidebar';

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <div className="flex flex-1 flex-col">
        <AppHeader />
        <main className="grid flex-1 items-start gap-3 p-4 sm:px-6 sm:pt-6 md:gap-4">
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
