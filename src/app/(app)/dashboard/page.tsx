'use client';

import { useMemo } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency, formatDate } from '@/lib/utils';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Activity,
  Loader2,
  Wallet,
  Landmark,
  Scale,
  Calendar,
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import type { Income, Expense, Liability, BankAccount, Transaction } from '@/lib/types';

export default function DashboardPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`));
  }, [firestore, userData?.organizationId]);

  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, loading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, loading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: liabilityData, loading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: bankData, loading: bankLoading } = useCollection<BankAccount>(bankQuery);

  const stats = useMemo(() => {
    const currentYear = new Date().getFullYear();

    // Lifetime
    const lifetimeIncome = (incomeData || []).reduce((acc, t) => acc + t.amount, 0);
    const lifetimeExpenses = (expenseData || []).reduce((acc, t) => acc + t.amount, 0);

    // Current Year
    const yearIncome = (incomeData || []).filter(t => {
      const d = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
      return d.getFullYear() === currentYear;
    }).reduce((acc, t) => acc + t.amount, 0);

    const yearExpenses = (expenseData || []).filter(t => {
      const d = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
      return d.getFullYear() === currentYear;
    }).reduce((acc, t) => acc + t.amount, 0);

    // Liabilities
    const netLiability = (liabilityData || []).reduce((acc, l) => acc + l.currentBalance, 0);

    // Bank & Cash
    const bankBalance = (bankData || [])
      .filter(b => !b.accountName.toLowerCase().includes('cash'))
      .reduce((acc, b) => acc + b.currentBalance, 0);

    const cashInHand = (bankData || [])
      .filter(b => b.accountName.toLowerCase().includes('cash'))
      .reduce((acc, b) => acc + b.currentBalance, 0);

    const totalBalance = bankBalance + cashInHand;

    return {
      lifetimeIncome,
      lifetimeExpenses,
      yearIncome,
      yearExpenses,
      netLiability,
      bankBalance,
      cashInHand,
      totalBalance
    };
  }, [incomeData, expenseData, liabilityData, bankData]);

  const chartData = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const monthlyData: { [key: string]: { name: string; income: number; expense: number } } = {};
    
    // Pre-fill months for current year
    for (let i = 0; i < 12; i++) {
      const d = new Date(currentYear, i, 1);
      const monthLabel = d.toLocaleString('default', { month: 'short' });
      monthlyData[monthLabel] = { name: monthLabel, income: 0, expense: 0 };
    }

    (incomeData || []).forEach((t) => {
      const date = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
      if (date.getFullYear() === currentYear) {
        const month = date.toLocaleString('default', { month: 'short' });
        if (monthlyData[month]) monthlyData[month].income += t.amount;
      }
    });

    (expenseData || []).forEach((t) => {
      const date = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
      if (date.getFullYear() === currentYear) {
        const month = date.toLocaleString('default', { month: 'short' });
        if (monthlyData[month]) monthlyData[month].expense += t.amount;
      }
    });

    return Object.values(monthlyData);
  }, [incomeData, expenseData]);

  const recentTransactions = useMemo(() => {
    const combined: Transaction[] = [
      ...(incomeData || []).map(t => ({ ...t, type: 'Income' as const })),
      ...(expenseData || []).map(t => ({ ...t, type: 'Expense' as const }))
    ];

    return combined.sort((a, b) => {
      const dateA = (a.date as any).toDate ? (a.date as any).toDate().getTime() : new Date(a.date).getTime();
      const dateB = (b.date as any).toDate ? (b.date as any).toDate().getTime() : new Date(b.date).getTime();
      return dateB - dateA;
    }).slice(0, 5);
  }, [incomeData, expenseData]);

  const isLoading = incomeLoading || expenseLoading || liabilityLoading || bankLoading;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your organization's financials." />
      
      <div className="space-y-8">
        {/* Top Stats - Lifetime & Annual */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Income</CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.lifetimeIncome)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Expenses</CardTitle>
              <TrendingDown className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive" suppressHydrationWarning>{formatCurrency(stats.lifetimeExpenses)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{new Date().getFullYear()} Income</CardTitle>
              <Calendar className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.yearIncome)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{new Date().getFullYear()} Expenses</CardTitle>
              <Calendar className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive" suppressHydrationWarning>{formatCurrency(stats.yearExpenses)}</div>
            </CardContent>
          </Card>
        </div>

        {/* Liquidity & Liability Stats */}
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-orange-50/50">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-orange-600">Net Liability</CardTitle>
              <Scale className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-orange-700" suppressHydrationWarning>{formatCurrency(stats.netLiability)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Cash in Hand</CardTitle>
              <Wallet className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.cashInHand)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bank Balance</CardTitle>
              <Landmark className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.bankBalance)}</div>
            </CardContent>
          </Card>
          <Card className="bg-primary/5">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">Total Liquidity</CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-primary" suppressHydrationWarning>{formatCurrency(stats.totalBalance)}</div>
              <p className="text-[10px] text-muted-foreground mt-1">Cash + Bank Accounts</p>
            </CardContent>
          </Card>
        </div>

        {/* Chart & Recent Transactions */}
        <div className="grid gap-4 lg:grid-cols-7">
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle>Income vs Expenses Trend</CardTitle>
              <CardDescription>Monthly overview for {new Date().getFullYear()}</CardDescription>
            </CardHeader>
            <CardContent className="h-[350px] pl-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value) => `৳${value / 1000}k`}
                  />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="income"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name="Income"
                  />
                  <Line
                    type="monotone"
                    dataKey="expense"
                    stroke="hsl(var(--destructive))"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                    name="Expenses"
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>The 5 most recent financial entries.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">Date</TableHead>
                    <TableHead className="text-xs">Type</TableHead>
                    <TableHead className="text-right text-xs">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recentTransactions.map((tx) => {
                    const dateObj = (tx.date as any).toDate ? (tx.date as any).toDate() : new Date(tx.date);
                    return (
                      <TableRow key={`${tx.type}-${tx.id}`}>
                        <TableCell className="text-[12px] whitespace-nowrap">{formatDate(dateObj)}</TableCell>
                        <TableCell>
                          <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                            tx.type === 'Income' ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive'
                          }`}>
                            {tx.type}
                          </span>
                        </TableCell>
                        <TableCell suppressHydrationWarning className={`text-right text-[12px] font-medium ${
                          tx.type === 'Income' ? 'text-primary' : 'text-destructive'
                        }`}>
                          {formatCurrency(tx.amount)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {recentTransactions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-10 text-muted-foreground italic">
                        No transactions found.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
