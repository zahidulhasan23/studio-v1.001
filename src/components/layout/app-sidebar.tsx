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
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';

const navItems = [
  { href: '/dashboard', icon: Home, label: 'Dashboard' },
  { href: '/income', icon: TrendingUp, label: 'Income' },
  { href: '/expenses', icon: TrendingDown, label: 'Expenses' },
  { href: '/donations', icon: DollarSign, label: 'Donations' },
  { href: '/reports', icon: FileText, label: 'Reports' },
  { href: '/categories', icon: Shapes, label: 'Categories' },
];

const secondaryNavItems = [
    { href: '#', icon: Landmark, label: 'Bank Transactions', disabled: true },
    { href: '#', icon: ScrollText, label: 'Liabilities', disabled: true },
    { href: '#', icon: SheetIcon, label: 'Balance Sheet', disabled: true },
]

export default function AppSidebar() {
  const pathname = usePathname();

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
        <SidebarMenu>
          {secondaryNavItems.map(renderNavItem)}
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === '/settings'} tooltip="Settings">
              <Link href="/settings">
                <Settings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
