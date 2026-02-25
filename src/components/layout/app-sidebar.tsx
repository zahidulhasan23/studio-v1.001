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
  Sheet,
} from 'lucide-react';
import { usePathname } from 'next/navigation';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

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
    { href: '#', icon: Sheet, label: 'Balance Sheet', disabled: true },
]

export default function AppSidebar() {
  const pathname = usePathname();

  const renderNavItem = (item: (typeof navItems[0] & {disabled?: boolean})) => {
    const isActive = pathname === item.href;
    return (
      <TooltipProvider key={item.label} delayDuration={0}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Link href={item.href} passHref>
              <Button
                variant={isActive ? 'secondary' : 'ghost'}
                size="icon"
                className={cn('rounded-lg', { 'text-primary': isActive })}
                aria-label={item.label}
                disabled={item.disabled}
              >
                <item.icon className="h-5 w-5" />
              </Button>
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={5}>
            {item.label}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };

  return (
    <aside className="fixed inset-y-0 left-0 z-10 hidden w-14 flex-col border-r bg-card sm:flex">
      <nav className="flex flex-col items-center gap-4 px-2 sm:py-5">
        <Link
          href="/dashboard"
          className="group flex h-9 w-9 shrink-0 items-center justify-center gap-2 rounded-full bg-primary text-lg font-semibold text-primary-foreground md:h-8 md:w-8 md:text-base"
        >
          <Landmark className="h-5 w-5 transition-all group-hover:scale-110" />
          <span className="sr-only">GreenByte Financials</span>
        </Link>
        {navItems.map(renderNavItem)}
      </nav>
      <nav className="mt-auto flex flex-col items-center gap-4 px-2 sm:py-5">
        {secondaryNavItems.map(renderNavItem)}
        <TooltipProvider delayDuration={0}>
            <Tooltip>
            <TooltipTrigger asChild>
                <Link href="/settings">
                <Button
                    variant={pathname === '/settings' ? 'secondary' : 'ghost'}
                    size="icon"
                    className="mt-auto rounded-lg"
                    aria-label="Settings"
                >
                    <Settings className="h-5 w-5" />
                </Button>
                </Link>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={5}>
                Settings
            </TooltipContent>
            </Tooltip>
        </TooltipProvider>
      </nav>
    </aside>
  );
}
