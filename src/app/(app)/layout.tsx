"use client";
import { DraggableUploadButton } from "@/components/DraggableUploadButton";
import { ScrollToTopButton } from "@/components/ScrollToTopButton";
import { UploadFileDialog } from "@/components/UploadFileDialog";
import AppHeader from "@/components/layout/app-header";
import AppSidebar from "@/components/layout/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
} from "@/components/ui/sidebar";
import { useIsGlobalAdmin } from "@/firebase/auth/use-is-global-admin";
import { UserProvider, useUser } from "@/firebase/auth/use-user";
import { useState } from "react";

function AppLayoutContent({ children }: { children: React.ReactNode }) {
  const [isUploadOpen, setUploadOpen] = useState(false);
  const user = useUser();
  const isGlobalAdmin = useIsGlobalAdmin();

  if (!user) {
    return null;
  }

  return (
    <SidebarProvider>
      <AppSidebar setUploadOpen={setUploadOpen} />
      <SidebarInset className="flex flex-col min-h-screen w-full min-w-0 bg-background">
        <AppHeader />
        <main className="flex-1 p-4 md:p-6 lg:p-10 relative w-full">
          {children}
        </main>
        <ScrollToTopButton />
        <DraggableUploadButton setUploadOpen={setUploadOpen} />
        <UploadFileDialog open={isUploadOpen} onOpenChange={setUploadOpen} />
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
