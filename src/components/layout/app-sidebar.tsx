'use client';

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
  Sheet as SheetIcon,
  Building2,
  User as UserIcon,
  LogOut,
  Users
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
import { useUser } from '@/firebase';
import { getAuth, signOut } from 'firebase/auth';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/income', icon: TrendingUp, label: 'Income' },
  { href: '/expenses', icon: TrendingDown, label: 'Expenses' },
  { href: '/donations', icon: DollarSign, label: 'Monthly Donations' },
  { href: '#', icon: Landmark, label: 'Bank Transactions', disabled: true },
  { href: '#', icon: ScrollText, label: 'Liabilities', disabled: true },
  { href: '#', icon: SheetIcon, label: 'Balance Sheet', disabled: true },
  { href: '/reports', icon: FileText, label: 'Reports' },
  { href: '/categories', icon: Shapes, label: 'Categories' },
];

export default function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, userData } = useUser();

  const handleLogout = async () => {
    const auth = getAuth();
    await signOut(auth);
    router.push('/login');
  };

  const renderNavItem = (item: (typeof navItems[0] & {disabled?: boolean})) => {
    const isActive = pathname === item.href;
    return (
      <SidebarMenuItem key={item.label}>
        <SidebarMenuButton
          asChild
          isActive={isActive}
          disabled={item.disabled}
          tooltip={item.label}
        >
          <Link href={item.href}>
            <item.icon />
            <span>{item.label}</span>
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenuButton asChild tooltip="GreenByte Financials" isActive={pathname.startsWith('/dashboard')}>
            <Link href="/dashboard">
                <Landmark />
                <span className="font-semibold text-lg">GreenByte</span>
            </Link>
        </SidebarMenuButton>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>{navItems.map(renderNavItem)}</SidebarMenu>
      </SidebarContent>
      <SidebarFooter>
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <SidebarMenuButton className="w-full justify-start" tooltip={{ children: userData?.name || 'Account', side: 'right' }}>
                    {user?.photoURL ? (
                    <Image
                        src={user.photoURL}
                        width={24}
                        height={24}
                        alt="User Avatar"
                        className="rounded-full"
                    />
                    ) : (
                    <UserIcon />
                    )}
                    <span className="truncate">{userData?.name}</span>
                </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="mb-2 w-[calc(var(--sidebar-width)_-_1rem)] ml-2">
                <DropdownMenuLabel>{userData?.name || 'My Account'}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => router.push('/settings')}>
                    <Settings />
                    <span>Settings</span>
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push('/users')}>
                    <Users />
                    <span>Users</span>
                </DropdownMenuItem>
                <DropdownMenuItem>
                    <Building2 />
                    <span>Organizations</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout}>
                    <LogOut />
                    <span>Logout</span>
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
