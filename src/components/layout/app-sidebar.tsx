
'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Landmark, Home, TrendingUp, TrendingDown, FileText, Shapes, Settings, DollarSign, 
  ScrollText, Sheet, CircleUser, LogOut, Users, ChevronDown, UploadCloud, PieChart, 
  GraduationCap, PanelLeftClose, PanelRightClose, Trash2, Copyright, ShieldCheck, 
  DatabaseBackup, Building
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Sidebar, SidebarContent, SidebarHeader, SidebarFooter, SidebarMenu, SidebarMenuItem, 
  SidebarMenuButton, SidebarGroup, SidebarGroupContent, useSidebar,
} from '@/components/ui/sidebar';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { getAuth, signOut } from 'firebase/auth';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { collection, doc, updateDoc, query, where, documentId } from 'firebase/firestore';
import type { Organization } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { UploadFileDialog } from '@/components/UploadFileDialog';

const navItems = [
    { href: '/dashboard', icon: Home, label: 'Dashboard', isDefault: true },
    { href: '/income', icon: TrendingUp, label: 'Income', isDefault: false },
    { href: '/expenses', icon: TrendingDown, label: 'Expenses', isDefault: false },
    { href: '/donations', icon: DollarSign, label: 'Monthly Donations', isDefault: false },
    { href: '/salary', icon: DollarSign, label: 'Monthly Salaries', isDefault: false },
    { href: '/student-fees', icon: GraduationCap, label: 'Student Fees', isDefault: false },
    { href: '/bank-transactions', icon: Landmark, label: 'Bank Transactions', isDefault: false },
    { href: '/liabilities', icon: ScrollText, label: 'Liabilities', isDefault: false },
    { href: '/balance-sheet', icon: Sheet, label: 'Balance Sheet', isDefault: true },
    { href: '/ledger', icon: ScrollText, label: 'Ledger', isDefault: true },
    { href: '/reports', icon: FileText, label: 'Reports', isDefault: true },
    { href: '/reports/summary', icon: PieChart, label: 'Summary Report', isDefault: true },
    { href: '/categories', icon: Shapes, label: 'Categories', isDefault: true },
    { href: '/upload-file', icon: UploadCloud, label: 'Upload File', isDefault: true },
    { href: '/audit-log', icon: ShieldCheck, label: 'Audit Log', isDefault: true },
    { href: '/backup', icon: DatabaseBackup, label: 'Backup/Restore', adminOnly: true, isDefault: false },
  ];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userData, loading: isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { toggleSidebar, state } = useSidebar();
  const isCollapsed = state === 'collapsed';

  const [mounted, setMounted] = useState(false);
  const [isUploadOpen, setUploadOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // CORRECTED AND SECURE: This query is now always constrained.
  const organizationsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData || !userData.organizationIds || userData.organizationIds.length === 0) {
      return null; // Do not query if user data or org IDs are not available.
    }
    // Always use a constrained query. This is secure and efficient.
    // Firestore validates this against the `get` rule for each document ID.
    return query(collection(firestore, 'organizations'), where(documentId(), 'in', userData.organizationIds));
  }, [firestore, userData, isUserLoading]);

  const { data: accessibleOrganizations } = useCollection<Organization>(organizationsQuery);

  const sortedOrganizations = useMemo(() => {
    if (!accessibleOrganizations) return [];
    return [...accessibleOrganizations].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [accessibleOrganizations]);

  const currentOrganization = useMemo(() => {
    if (!accessibleOrganizations || !userData?.organizationId) return null;
    return accessibleOrganizations.find(org => org.id === userData.organizationId) || sortedOrganizations[0] || null;
  }, [accessibleOrganizations, userData?.organizationId, sortedOrganizations]);

  useEffect(() => {
    if (sortedOrganizations.length > 0 && !currentOrganization) {
      handleOrgChange(sortedOrganizations[0].id, true);
    }
  }, [sortedOrganizations, currentOrganization]);


  const handleLogout = async () => {
    const auth = getAuth();
    await signOut(auth);
    router.push('/login');
  };

  const handleOrgChange = (orgId: string, silent = false) => {
    if (!firestore || !user) return;

    const userDocRef = doc(firestore, 'users', user.uid);
    updateDoc(userDocRef, { organizationId: orgId })
      .then(() => {
        if (silent) return;
        const orgName = sortedOrganizations?.find((o) => o.id === orgId)?.name || 'Selected';
        toast({ title: 'Organization Switched', description: `Switched to ${orgName}.` });
      })
      .catch((serverError) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'update',
          requestResourceData: { organizationId: orgId },
        }));
      });
  };

  const filteredNavItems = useMemo(() => {
    if (isUserLoading || !userData) return [];

    const activePages = currentOrganization?.activePages;
    const userRole = userData.role;

    return navItems.filter(item => {
      // Role-based filtering
      if (item.href === '/upload-file' && userRole === 'Viewer') {
        return false;
      }
      if (item.href === '/audit-log' && userRole !== 'Global Admin') {
        return false;
      }
      if (item.adminOnly && !(userRole === 'Admin' || userRole === 'Global Admin')) {
        return false;
      }

      // Page activity filtering
      if (item.isDefault) {
        return true;
      }
      if (activePages !== undefined) {
        return activePages.includes(item.href);
      }
      return true;
    });
  }, [isUserLoading, userData, currentOrganization]);

  const activeHref = useMemo(() => {
    const userRole = userData?.role;
    const isGlobalAdmin = userRole === 'Global Admin';
    const isAdmin = userRole === 'Admin';
    
    const extraLinks = [];
    if(isGlobalAdmin) {
      extraLinks.push({ href: '/users', label: 'Users' });
      extraLinks.push({ href: '/settings', label: 'Settings' });
      extraLinks.push({ href: '/organization-management', label: 'Organization Management' });
      extraLinks.push({ href: '/trash', label: 'Trash' });
    } else if (isAdmin) {
      extraLinks.push({ href: '/settings', label: 'Settings' });
      extraLinks.push({ href: '/organization-management', label: 'Organization Management' });
    }
  
    const allLinks = [
      ...filteredNavItems,
      { href: '/profile', label: 'Profile' },
      ...extraLinks,
    ];

    const exactMatch = allLinks.find((link) => link.href === pathname);
    if (exactMatch) return exactMatch.href;

    const partialMatches = allLinks.filter(
      (link) => pathname.startsWith(link.href) && link.href !== '/'
    );

    if (partialMatches.length > 0) {
      return partialMatches.reduce((best, current) =>
        current.href.length > best.href.length ? current : best
      ).href;
    }

    if (pathname === '/') return '/dashboard';
    return null;
  }, [pathname, filteredNavItems, userData]);

  return (
    <>
    <Sidebar collapsible="icon" className="border-r">
      <Button
        variant="ghost"
        size="icon"
        className="hidden lg:flex absolute top-4 right-0 translate-x-1/2 rounded-full z-20 bg-background border text-foreground hover:bg-accent h-6 w-6"
        onClick={toggleSidebar}
      >
        {isCollapsed ? <PanelRightClose size={14} /> : <PanelLeftClose size={14} />}
      </Button>

      <SidebarHeader className="pt-6">
        <div className="flex items-center gap-3 px-3 mb-2 group-data-[state=collapsed]:justify-center">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Landmark className="h-5 w-5" />
          </div>
          <div className="flex flex-col leading-tight group-data-[state=collapsed]:hidden">
            <span className="font-bold text-base truncate">GreenByte</span>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest">Financials</span>
          </div>
        </div>

        <div className="px-3 pb-2 group-data-[state=collapsed]:hidden">
          {mounted && !isUserLoading && userData ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between items-center text-xs h-8 bg-muted/50 border-none hover:bg-muted">
                  <span className="truncate pr-2">{currentOrganization?.name ?? 'Select Organization'}</span>
                  <ChevronDown className="h-3 w-3 opacity-50 shrink-0" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[calc(var(--sidebar-width)_-_1.5rem)] ml-3">
                {sortedOrganizations.map((org) => (
                  <DropdownMenuItem
                    key={org.id}
                    onSelect={() => handleOrgChange(org.id)}
                    disabled={org.id === currentOrganization?.id}
                  >
                    {org.name}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : mounted ? (
            <div className="h-8 w-full border rounded-md bg-muted/50 animate-pulse" />
          ) : null}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mounted && !isUserLoading ? (
                filteredNavItems.map((item) => {
                  if (item.href === '/upload-file') {
                    return (
                      <SidebarMenuItem key={item.label}>
                        <SidebarMenuButton onClick={() => setUploadOpen(true)} tooltip={item.label}>
                          <item.icon className="h-4 w-4" />
                          <span className="group-data-[state=collapsed]:hidden font-medium">{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }
                  return (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton asChild isActive={item.href === activeHref} tooltip={item.label}>
                      <Link href={item.href}>
                        <item.icon className="h-4 w-4" />
                        <span className="group-data-[state=collapsed]:hidden font-medium">{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )})
              ) : (
                [1, 2, 3, 4, 5].map((i) => (
                  <SidebarMenuItem key={i}>
                    <div className="h-8 w-full bg-muted/30 animate-pulse rounded-md group-data-[state=collapsed]:w-8" />
                  </SidebarMenuItem>
                ))
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 border-t">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            <SidebarMenu>
              {mounted && !isUserLoading && (
                <>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Profile" isActive={activeHref === '/profile'}>
                      <Link href="/profile">
                        <CircleUser className="h-4 w-4" />
                        <span className="truncate group-data-[state=collapsed]:hidden font-medium">Profile</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  
                  {(userData?.role === 'Admin' || userData?.role === 'Global Admin') && (
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild tooltip="Organization Management" isActive={activeHref === '/organization-management'}>
                        <Link href="/organization-management">
                          <Building className="h-4 w-4" />
                          <span className="group-data-[state=collapsed]:hidden font-medium">Org Management</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                  
                  {userData?.role === 'Global Admin' && (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Users" isActive={activeHref === '/users'}>
                          <Link href="/users">
                            <Users className="h-4 w-4" />
                            <span className="group-data-[state=collapsed]:hidden font-medium">Users</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                  )}

                  {(userData?.role === 'Admin' || userData?.role === 'Global Admin') && (
                     <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Settings" isActive={activeHref === '/settings'}>
                          <Link href="/settings">
                            <Settings className="h-4 w-4" />
                            <span className="group-data-[state=collapsed]:hidden font-medium">Settings</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                  )}

                  {userData?.role === 'Global Admin' && (
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Trash" isActive={activeHref === '/trash'} className="text-destructive hover:text-destructive">
                          <Link href="/trash">
                            <Trash2 className="h-4 w-4" />
                            <span className="group-data-[state=collapsed]:hidden font-medium">Trash</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                  )}
                  
                  <SidebarMenuItem>
                    <SidebarMenuButton onClick={handleLogout} tooltip="Logout" className="text-destructive hover:text-destructive">
                      <LogOut className="h-4 w-4" />
                      <span className="group-data-[state=collapsed]:hidden font-medium">Sign Out</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <div className="flex items-center justify-center text-xs text-muted-foreground mt-4 group-data-[state=collapsed]:hidden">
          v2.0.1 <Copyright className="h-3 w-3 mx-1" /> 2026
        </div>
      </SidebarFooter>
    </Sidebar>
    <UploadFileDialog open={isUploadOpen} onOpenChange={setUploadOpen} />
    </>
  );
}
