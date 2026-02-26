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
import { collection, doc, setDoc } from 'firebase/firestore';
import type { Organization } from '@/lib/types';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/income', icon: TrendingUp, label: 'Income' },
  { href: '/expenses', icon: TrendingDown, label: 'Expenses' },
  { href: '/donations', icon: DollarSign, label: 'Monthly Donations' },
  { href: '/bank-transactions', icon: Landmark, label: 'Bank Transactions' },
  { href: '/liabilities', icon: ScrollText, label: 'Liabilities' },
  { href: '/balance-sheet', icon: Sheet, label: 'Balance Sheet' },
  { href: '/reports', icon: FileText, label: 'Reports' },
  { href: '/categories', icon: Shapes, label: 'Categories' },
  { href: '/upload-file', icon: UploadCloud, label: 'Upload File' },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);

  const { data: organizations } = useCollection<Organization>(organizationsQuery);

  const currentOrganization = organizations?.find(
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
    const dataToSave = { organizationId: orgId };

    setDoc(userDocRef, dataToSave, { merge: true })
      .then(() => {
        const orgName =
          organizations?.find((o) => o.id === orgId)?.name || 'the new';
        toast({
          title: 'Organization Switched',
          description: `You are now viewing ${orgName} organization.`,
        });
      })
      .catch((serverError) => {
        const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'update',
          requestResourceData: dataToSave,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const filteredNavItems = useMemo(() => {
    if (!mounted || !currentOrganization || !currentOrganization.activePages) {
      return navItems;
    }
    return navItems.filter(item => 
      currentOrganization.activePages && currentOrganization.activePages.includes(item.href)
    );
  }, [currentOrganization, mounted]);

  if (!mounted) {
    return (
      <Sidebar collapsible="icon">
        <SidebarHeader className="pt-[18px]">
          <div className="flex items-center gap-2 p-2 text-[#1f613a] cursor-default">
            <Landmark className="shrink-0 size-6" />
            <div className="flex flex-col leading-[1.2]">
              <span className="font-semibold text-lg text-primary">GreenByte</span>
              <span className="font-semibold text-lg text-primary">Finance</span>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent />
      </Sidebar>
    );
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="pt-[18px]">
        <div className="flex items-center gap-2 p-2 text-[#1f613a] cursor-default">
          <Landmark className="shrink-0 size-6" />
          <div className="flex flex-col leading-[1.2]">
            <span className="font-semibold text-lg text-primary">GreenByte</span>
            <span className="font-semibold text-lg text-primary">Finance</span>
          </div>
        </div>
        <div className="px-4 pb-2 group-data-[collapsible=icon]:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                className="w-full justify-between items-center text-sm h-8 border-sidebar-border hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <span className="truncate pr-2">
                  {currentOrganization?.name ?? 'Select Org...'}
                </span>
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className="w-[calc(var(--sidebar-width)_-_2rem)] ml-4"
              side="bottom"
              align="start"
            >
              {organizations?.map((org) => (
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
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>
          {filteredNavItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <SidebarMenuItem key={item.label}>
                <SidebarMenuButton
                  asChild
                  isActive={isActive}
                  tooltip={item.label}
                  className="pl-3"
                >
                  <Link href={item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="w-full justify-start pl-3"
              asChild
              tooltip={{ children: 'Profile', side: 'right' }}
              isActive={pathname === '/profile'}
            >
              <Link href="/profile">
                <CircleUser />
                <span className="truncate">{userData?.name || 'Profile'}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="w-full justify-start pl-3"
              asChild
              tooltip={{ children: 'Users', side: 'right' }}
              isActive={pathname === '/users'}
            >
              <Link href="/users">
                <Users />
                <span>Users</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="w-full justify-start pl-3"
              asChild
              tooltip={{ children: 'Settings', side: 'right' }}
              isActive={pathname === '/settings'}
            >
              <Link href="/settings">
                <Settings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              className="w-full justify-start pl-3"
              onClick={handleLogout}
              tooltip={{ children: 'Logout', side: 'right' }}
            >
              <LogOut />
              <span>Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
