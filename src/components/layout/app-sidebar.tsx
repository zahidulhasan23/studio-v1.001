
'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import {
  Landmark,
  Home,
  TrendingUp,
  TrendingDown,
  FileText,
  Shapes,
  Settings,
  DollarSign,
  ScrollText,
  Sheet,
  CircleUser,
  LogOut,
  Users,
  ChevronDown,
  UploadCloud,
  PieChart,
  GraduationCap,
  PanelLeftClose,
  PanelRightClose,
} from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarGroup,
  SidebarGroupContent,
  useSidebar,
} from '@/components/ui/sidebar';
import { useUser, useFirestore, useCollection } from '@/firebase';
import { getAuth, signOut } from 'firebase/auth';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { collection, doc, updateDoc } from 'firebase/firestore';
import type { Organization } from '@/lib/types';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/income', icon: TrendingUp, label: 'Income' },
  { href: '/expenses', icon: TrendingDown, label: 'Expenses' },
  { href: '/donations', icon: DollarSign, label: 'Monthly Donations' },
  { href: '/student-fees', icon: GraduationCap, label: 'Student Fees' },
  { href: '/bank-transactions', icon: Landmark, label: 'Bank Transactions' },
  { href: '/liabilities', icon: ScrollText, label: 'Liabilities' },
  { href: '/balance-sheet', icon: Sheet, label: 'Balance Sheet' },
  { href: '/reports', icon: FileText, label: 'Reports' },
  { href: '/reports/summary', icon: PieChart, label: 'Summary Report' },
  { href: '/categories', icon: Shapes, label: 'Categories' },
  { href: '/upload-file', icon: UploadCloud, label: 'Upload File' },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userData, isLoading: isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { toggleSidebar, state } = useSidebar();
  const isCollapsed = state === 'collapsed';
  
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  const organizationsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !user) return null;
    return collection(firestore, 'organizations');
  }, [firestore, user, isUserLoading]);

  const { data: allOrganizations, isLoading: isOrgLoading } = useCollection<Organization>(
    organizationsQuery,
    isUserLoading || !user
  );

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const accessibleOrganizations = useMemo(() => {
    if (!allOrganizations) return [];
    if (isGlobalAdmin) return allOrganizations;
    const userOrgIds = userData?.organizationIds || (userData?.organizationId ? [userData.organizationId] : []);
    return allOrganizations.filter(org => userOrgIds.includes(org.id));
  }, [allOrganizations, userData, isGlobalAdmin]);

  const currentOrganization = allOrganizations?.find(
    (org) => org.id === userData?.organizationId
  );

  const handleLogout = async () => {
    const auth = getAuth();
    await signOut(auth);
    router.push('/login');
  };

  const handleOrgChange = (orgId: string) => {
    if (!firestore || !user) return;

    const userDocRef = doc(firestore, 'users', user.uid);
    updateDoc(userDocRef, { organizationId: orgId })
      .then(() => {
        const orgName = allOrganizations?.find((o) => o.id === orgId)?.name || 'Selected';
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
    if (!userData) return [];
    const role = userData.role;
    const activePages = currentOrganization?.activePages || [];
    
    return navItems.filter(item => {
      if (isGlobalAdmin) return true;

      // Check if page is explicitly allowed for this organization
      if (activePages.length > 0 && !activePages.includes(item.href)) {
        return false;
      }

      const commonPages = [
        '/dashboard', 
        '/income', 
        '/expenses', 
        '/donations', 
        '/student-fees',
        '/bank-transactions', 
        '/liabilities', 
        '/balance-sheet', 
        '/reports',
        '/reports/summary',
        '/profile'
      ];

      if (item.href === '/upload-file') {
        return role === 'Admin' || role === 'Contributor';
      }

      return commonPages.includes(item.href);
    });
  }, [userData, isGlobalAdmin, currentOrganization]);

  return (
    <Sidebar collapsible="icon">
        <Button
          variant="ghost"
          size="icon"
          className="absolute top-4 right-0 translate-x-1/2 rounded-full z-20 bg-background border text-foreground hover:bg-background"
          onClick={toggleSidebar}
        >
          {isCollapsed ? <PanelRightClose size={18} /> : <PanelLeftClose size={18} />}
        </Button>

      <SidebarHeader className="pt-[18px]">
        <div className="flex items-center gap-2 p-2 text-sidebar-foreground cursor-default group-data-[state=collapsed]:justify-center">
          <Landmark className="shrink-0 size-6" />
          <div className="flex flex-col leading-[1.2] group-data-[state=collapsed]:hidden">
            <span className="font-bold text-lg text-sidebar-foreground">GreenByte</span>
            <span className="font-bold text-lg text-sidebar-foreground">Finance</span>
          </div>
        </div>

        <div className="px-4 pb-2 group-data-[state=collapsed]:hidden h-10">
          {mounted && !isUserLoading && userData ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="w-full justify-between items-center text-sm h-8 bg-transparent text-sidebar-foreground border-sidebar-foreground/20 hover:bg-sidebar-foreground/10 hover:text-sidebar-foreground">
                  <span className="truncate pr-2">{currentOrganization?.name ?? 'Select Org...'}</span>
                  <ChevronDown className="h-4 w-4 opacity-50" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-[calc(var(--sidebar-width)_-_2rem)] ml-4">
                {accessibleOrganizations.map((org) => (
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
            <div className="h-8 w-full border rounded-md bg-sidebar-foreground/10 animate-pulse" />
          ) : null}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mounted && !isUserLoading ? (
                filteredNavItems.map((item) => (
                  <SidebarMenuItem key={item.label}>
                    <SidebarMenuButton asChild isActive={pathname === item.href} tooltip={item.label}>
                      <Link href={item.href}>
                        <item.icon />
                        <span className="group-data-[state=collapsed]:hidden">{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))
              ) : (
                [1, 2, 3, 4, 5].map((i) => (
                  <SidebarMenuItem key={i}>
                    <div className="h-8 w-full bg-sidebar-foreground/5 animate-pulse rounded-md group-data-[state=collapsed]:w-8" />
                  </SidebarMenuItem>
                ))
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {mounted && !isUserLoading && (
                <>
                  <SidebarMenuItem>
                    <SidebarMenuButton asChild tooltip="Profile" isActive={pathname === '/profile'}>
                      <Link href="/profile">
                        <CircleUser />
                        <span className="truncate group-data-[state=collapsed]:hidden">{userData?.name || 'Profile'}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                  
                  {isGlobalAdmin && (
                    <>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Users" isActive={pathname === '/users'}>
                          <Link href="/users">
                            <Users />
                            <span className="group-data-[state=collapsed]:hidden">Users</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                      <SidebarMenuItem>
                        <SidebarMenuButton asChild tooltip="Settings" isActive={pathname === '/settings'}>
                          <Link href="/settings">
                            <Settings />
                            <span className="group-data-[state=collapsed]:hidden">Settings</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    </>
                  )}
                  
                  <SidebarMenuItem>
                    <SidebarMenuButton onClick={handleLogout} tooltip="Logout">
                      <LogOut />
                      <span className="group-data-[state=collapsed]:hidden">Logout</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </>
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarFooter>
    </Sidebar>
  );
}
