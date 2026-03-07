'use client';

import { useMemo, useState, useEffect } from 'react';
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
  Calculator
} from 'lucide-react';
import { PageHeader } from '@/components/page-header';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, getDocs } from 'firebase/firestore';
import type { Income, Expense, Liability, BankAccount, Transaction, BankTransaction } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';

// Helper to convert Firestore timestamp to a Date object, robustly
const toDate = (timestamp: any): Date | null => {
  if (!timestamp) return null;
  // Firestore Timestamp object
  if (timestamp.toDate) return timestamp.toDate();
  // Plain object from Firestore (after serialization)
  if (typeof timestamp.seconds === 'number' && typeof timestamp.nanoseconds === 'number') {
    return new Date(timestamp.seconds * 1000);
  }
  // ISO string
  if (typeof timestamp === 'string') return new Date(timestamp);
  // Milliseconds
  if (typeof timestamp === 'number') return new Date(timestamp);
  return null;
};

export default function DashboardPage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [netLiability, setNetLiability] = useState<number | null>(null);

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

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`));
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: liabilityData, isLoading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: bankData, isLoading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: bankTxData, isLoading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);

  const filteredLiabilities = useMemo(() => (liabilityData || []).filter(l => !l.isTrashed), [liabilityData]);

  useEffect(() => {
    if (!firestore || filteredLiabilities === null) {
      if (filteredLiabilities?.length === 0) setNetLiability(0);
      return;
    }

    let isMounted = true;
    setNetLiability(null); // Loading state

    const calculateNetLiabilities = async () => {
      try {
        const netLiabilityPromises = filteredLiabilities.map(async (liability) => {
          const paymentsPath = `organizations/${liability.organizationId}/liabilities/${liability.id}/payments`;
          const paymentsQuery = query(collection(firestore, paymentsPath));
          const paymentsSnapshot = await getDocs(paymentsQuery);
          const totalPaid = paymentsSnapshot.docs
            .filter(pDoc => !pDoc.data().isTrashed)
            .reduce((acc, pDoc) => acc + pDoc.data().amount, 0);
          return liability.amount - totalPaid;
        });

        const netLiabilities = await Promise.all(netLiabilityPromises);
        if (isMounted) {
          setNetLiability(netLiabilities.reduce((acc, current) => acc + current, 0));
        }
      } catch (error) {
        console.error("Error calculating net liabilities:", error);
        if (isMounted) setNetLiability(0);
      }
    };

    calculateNetLiabilities();

    return () => { isMounted = false; };
  }, [filteredLiabilities, firestore]);

  const stats = useMemo(() => {
    const currentYear = new Date().getFullYear();

    const validIncome = (incomeData || []).filter(i => !i.isTrashed);
    const validExpenses = (expenseData || []).filter(e => !e.isTrashed);
    const validBankTxs = (bankTxData || []).filter(t => !t.isTrashed);

    const getYearTotal = (data: any[]) => 
      data.reduce((acc, t) => {
        const d = toDate(t.date);
        if (d && d.getFullYear() === currentYear) {
          return acc + t.amount;
        }
        return acc;
      }, 0);

    const lifetimeIncome = validIncome.reduce((acc, t) => acc + t.amount, 0);
    const lifetimeExpenses = validExpenses.reduce((acc, t) => acc + t.amount, 0);

    const yearIncome = getYearTotal(validIncome);
    const yearExpenses = getYearTotal(validExpenses);

    const totalLiabilities = netLiability ?? 0;

    const cashAcc = bankData?.find(b => b.accountName.toLowerCase().includes('cash') || b.bankName.toLowerCase().includes('physical'));
    const initialCash = cashAcc?.currentBalance || 0;

    const bankAccs = bankData?.filter(b => b.id !== cashAcc?.id) || [];
    const netBankBalance = bankAccs.reduce((acc, b) => acc + b.currentBalance, 0);

    const totalWithdrawals = validBankTxs.filter(t => t.type === 'Withdraw').reduce((acc, t) => acc + t.amount, 0);
    const totalDeposits = validBankTxs.filter(t => t.type === 'Deposit').reduce((acc, t) => acc + t.amount, 0);

    const cashInHand = (initialCash + lifetimeIncome + totalWithdrawals) - (lifetimeExpenses + totalDeposits) + totalLiabilities;
    const totalLiquidity = cashInHand + netBankBalance;

    return {
      lifetimeIncome,
      lifetimeExpenses,
      yearIncome,
      yearExpenses,
      netLiability: totalLiabilities,
      bankBalance: netBankBalance,
      cashInHand,
      totalBalance: totalLiquidity,
      initialCash
    };
  }, [incomeData, expenseData, netLiability, bankData, bankTxData]);


  const chartData = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const monthlyData: { [key: string]: { name: string; income: number; expense: number } } = {};
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    
    monthLabels.forEach(label => {
      monthlyData[label] = { name: label, income: 0, expense: 0 };
    });

    const processDataForChart = (data: any[] | null, type: 'income' | 'expense') => {
        (data || []).filter(t => !t.isTrashed).forEach((t) => {
            const date = toDate(t.date);
            if (date && date.getFullYear() === currentYear) {
                const monthIndex = date.getMonth();
                const monthLabel = monthLabels[monthIndex];
                if (monthlyData[monthLabel]) {
                    monthlyData[monthLabel][type] += t.amount;
                }
            }
        });
    };

    processDataForChart(incomeData, 'income');
    processDataForChart(expenseData, 'expense');

    return Object.values(monthlyData);
}, [incomeData, expenseData]);


  const recentTransactions = useMemo(() => {
    const validIncome = (incomeData || []).filter(i => !i.isTrashed);
    const validExpenses = (expenseData || []).filter(e => !e.isTrashed);

    const combined: Transaction[] = [
      ...validIncome.map(t => ({ ...t, type: 'Income' as const })),
      ...validExpenses.map(t => ({ ...t, type: 'Expense' as const }))
    ];

    return combined.sort((a, b) => {
      const dateA = toDate(a.date)?.getTime() || 0;
      const dateB = toDate(b.date)?.getTime() || 0;
      return dateB - dateA;
    }).slice(0, 5);
  }, [incomeData, expenseData]);

  const isLoading = incomeLoading || expenseLoading || liabilityLoading || bankLoading || bankTxQuery === null || netLiability === null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" description="Overview of your organization's financials."/>
      
      <div className="space-y-6">
        {/* Top Stats - Responsive Grid */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Income</CardTitle>
              <TrendingUp className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.lifetimeIncome)}</div>
            </CardContent>
          </Card>
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Lifetime Expenses</CardTitle>
              <TrendingDown className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold text-destructive" suppressHydrationWarning>{formatCurrency(stats.lifetimeExpenses)}</div>
            </CardContent>
          </Card>
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{new Date().getFullYear()} Income</CardTitle>
              <Calendar className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.yearIncome)}</div>
            </CardContent>
          </Card>
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{new Date().getFullYear()} Expenses</CardTitle>
              <Calendar className="h-4 w-4 text-destructive" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold text-destructive" suppressHydrationWarning>{formatCurrency(stats.yearExpenses)}</div>
            </CardContent>
          </Card>
        </div>

        {/* Liquidity Stats */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-orange-50/50 transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-orange-600">Net Liability</CardTitle>
              <Scale className="h-4 w-4 text-orange-600" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold text-orange-700" suppressHydrationWarning>{formatCurrency(stats.netLiability)}</div>
            </CardContent>
          </Card>
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider">Cash in Hand</CardDescription>
              <CardTitle className="text-xl font-bold flex items-center justify-between">
                {formatCurrency(stats.cashInHand)}
                <Wallet className="h-4 w-4 opacity-50" />
              </CardTitle>
              <div className="flex items-center gap-1 text-[9px] text-muted-foreground mt-1">
                <Calculator className="h-2 w-2" />
                <span>(Base {formatCurrency(stats.initialCash)} + Inc + Withdraw) - (Exp + Deposit) + Liability</span>
              </div>
            </CardHeader>
          </Card>
          <Card className="transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bank Balance</CardTitle>
              <Landmark className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold" suppressHydrationWarning>{formatCurrency(stats.bankBalance)}</div>
            </CardContent>
          </Card>
          <Card className="bg-primary/5 transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-semibold uppercase tracking-wider text-primary">Total Liquidity</CardTitle>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-xl sm:text-2xl font-bold text-primary" suppressHydrationWarning>{formatCurrency(stats.totalBalance)}</div>
              <p className="text-[10px] text-muted-foreground mt-1">Cash + Bank Accounts</p>
            </CardContent>
          </Card>
        </div>

        {/* Charts and Tables */}
        <div className="grid gap-4 lg:grid-cols-7">
          <Card className="lg:col-span-4 overflow-hidden transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader>
              <CardTitle>Income vs Expenses Trend</CardTitle>
              <CardDescription>Monthly overview for {new Date().getFullYear()}</CardDescription>
            </CardHeader>
            <CardContent className="h-[300px] sm:h-[350px] pl-2">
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
                  <Line type="monotone" dataKey="income" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Income" />
                  <Line type="monotone" dataKey="expense" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} name="Expenses" />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="lg:col-span-3 transition duration-300 hover:shadow-lg cursor-default">
            <CardHeader>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest financial activities.</CardDescription>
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
                  {recentTransactions.map((tx, index) => {
                    const dateObj = toDate(tx.date);
                    return (
                      <TableRow key={`${tx.id}-${index}`}>
                        <TableCell className="text-[12px] whitespace-nowrap">{dateObj ? formatDate(dateObj) : 'Invalid Date'}</TableCell>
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
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
