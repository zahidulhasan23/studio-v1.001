'use client';

import { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { formatCurrency } from '@/lib/utils';
import type { Transaction } from '@/lib/types';
import { TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { collection, query, limit, orderBy } from 'firebase/firestore';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';

// Helper function to process data
const getFinancials = (data: Transaction[]) => {
  const totalIncome = data
    .filter((t) => t.type === 'Income')
    .reduce((acc, t) => acc + t.amount, 0);
  const totalExpenses = data
    .filter((t) => t.type === 'Expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const netBalance = totalIncome - totalExpenses;
  const totalTransactions = data.length;

  return { totalIncome, totalExpenses, netBalance, totalTransactions };
};

const getChartData = (data: Transaction[]) => {
  const monthlyData: { [key: string]: { income: number; expense: number } } = {};
  data.forEach((t) => {
    const date = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
    const month = date.toLocaleString('default', {
      month: 'short',
      year: '2-digit',
    });
    if (!monthlyData[month]) {
      monthlyData[month] = { income: 0, expense: 0 };
    }
    if (t.type === 'Income') {
      monthlyData[month].income += t.amount;
    } else {
      monthlyData[month].expense += t.amount;
    }
  });

  return Object.entries(monthlyData)
    .map(([name, values]) => ({ name, ...values }))
    .sort((a, b) => new Date(a.name).getTime() - new Date(b.name).getTime()) // sort by date
    .slice(-12); // last 12 months
};

export default function DashboardPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/transactions`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: transactions, loading } = useCollection<Transaction>(transactionsQuery);

  const { totalIncome, totalExpenses, netBalance, totalTransactions } = getFinancials(transactions || []);
  const chartData = getChartData(transactions || []);
  const recentTransactions = transactions?.slice(0, 5) || [];


  if (loading) {
    return (
        <>
            <PageHeader
                title="Dashboard"
                description="Here's a summary of your financial activity."
            />
            <p>Loading your financial data...</p>
        </>
    )
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Here's a summary of your financial activity."
      />
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Income</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {formatCurrency(totalIncome)}
              </div>
              <p className="text-xs text-muted-foreground">
                Across all transactions
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total Expenses</CardTitle>
              <TrendingDown className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-destructive">
                {formatCurrency(totalExpenses)}
              </div>
              <p className="text-xs text-muted-foreground">
                Across all transactions
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Net Balance</CardTitle>
              <DollarSign className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{formatCurrency(netBalance)}</div>
              <p className="text-xs text-muted-foreground">Income - Expenses</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                Total Transactions
              </CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalTransactions}</div>
              <p className="text-xs text-muted-foreground">
                Income and expense entries
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
          <Card className="col-span-4">
            <CardHeader>
              <CardTitle>Overview</CardTitle>
              <CardDescription>Monthly income vs. expenses.</CardDescription>
            </CardHeader>
            <CardContent className="pl-2">
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" stroke="#888888" fontSize={12} />
                  <YAxis
                    stroke="#888888"
                    fontSize={12}
                    tickFormatter={(value) => `$${value / 1000}k`}
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--accent))' }}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                    }}
                  />
                  <Legend />
                  <Bar
                    dataKey="income"
                    fill="hsl(var(--primary))"
                    name="Income"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="expense"
                    fill="hsl(var(--destructive))"
                    name="Expenses"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          <Card className="col-span-4 lg:col-span-3">
            <CardHeader>
              <CardTitle>Recent Activity</CardTitle>
              <CardDescription>
                A log of your most recent transactions.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentTransactions.length > 0 ? (
                  <div className="space-y-4">
                  {recentTransactions.map((transaction) => (
                      <div key={transaction.id} className="flex items-center">
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                          {transaction.type === 'Income' ? (
                          <TrendingUp className="h-5 w-5" />
                          ) : (
                          <TrendingDown className="h-5 w-5" />
                          )}
                      </div>
                      <div className="ml-4 space-y-1">
                          <p className="text-sm font-medium leading-none">
                          {transaction.description}
                          </p>
                          <p className="text-sm text-muted-foreground">
                          {transaction.category}
                          </p>
                      </div>
                      <div className="ml-auto font-medium">
                          {transaction.type === 'Expense' ? '-' : '+'}
                          {formatCurrency(transaction.amount)}
                      </div>
                      </div>
                  ))}
                  </div>
              ) : (
                  <p className="text-sm text-muted-foreground">No recent transactions. Add an income or expense to get started.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
