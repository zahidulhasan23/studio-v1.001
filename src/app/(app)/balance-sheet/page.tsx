'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { 
  Loader2, 
  Wallet, 
  Landmark, 
  History, 
  ShieldCheck,
  Pencil,
  TrendingUp,
  TrendingDown,
  CircleDollarSign,
  PieChart,
  CalendarDays,
  GraduationCap,
  Calculator,
  Users
} from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase, useDoc } from '@/firebase';
import { collection, query, doc, updateDoc, addDoc, getDocs } from 'firebase/firestore';
import type { Organization, BankAccount, Liability, Income, Expense, BankTransaction, LiabilityPayment } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';

const cashFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)), {
    message: 'Please enter a valid number.',
  }),
  baseBalanceDate: z.date(),
});

type CashFormValues = z.infer<typeof cashFormSchema>;

export default function BalanceSheetPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [netLiability, setNetLiability] = useState<number | null>(null);

  const userRole = userData?.role;
  const canAdjustCash = userRole === 'Admin' || userRole === 'Global Admin';

  const form = useForm<CashFormValues>({
    resolver: zodResolver(cashFormSchema),
    defaultValues: { amount: '', baseBalanceDate: new Date() },
  });

  const organizationId = userData?.organizationId;

  // Organization Data
  const orgRef = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return doc(firestore, 'organizations', organizationId);
  }, [firestore, organizationId]);

  const { data: currentOrganization, isLoading: orgLoading } = useDoc<Organization>(orgRef);

  // Fetch Data
  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return query(collection(firestore, `organizations/${organizationId}/bankAccounts`));
  }, [firestore, organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return query(collection(firestore, `organizations/${organizationId}/liabilities`));
  }, [firestore, organizationId]);

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return query(collection(firestore, `organizations/${organizationId}/income`));
  }, [firestore, organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return query(collection(firestore, `organizations/${organizationId}/expenses`));
  }, [firestore, organizationId]);

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return query(collection(firestore, `organizations/${organizationId}/bankTransactions`));
  }, [firestore, organizationId]);

  const { data: bankData, isLoading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: liabilityData, isLoading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankTxData, isLoading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);

  useEffect(() => {
    if (!firestore || liabilityData === null) {
      return;
    }

    const activeLiabilities = liabilityData.filter(l => !l.isTrashed);

    if (activeLiabilities.length === 0) {
      setNetLiability(0);
      return;
    }

    let isMounted = true;
    setNetLiability(null);

    const calculateNetLiabilities = async () => {
      try {
        const netLiabilityPromises = activeLiabilities.map(async (liability) => {
          const paymentsPath = `organizations/${liability.organizationId}/liabilities/${liability.id}/payments`;
          const paymentsQuery = query(collection(firestore, paymentsPath));
          const paymentsSnapshot = await getDocs(paymentsQuery);
          const totalPaid = paymentsSnapshot.docs
            .filter(pDoc => !pDoc.data().isTrashed)
            .reduce((acc, pDoc) => acc + pDoc.data().amount, 0);
          return liability.amount - totalPaid;
        });

        const netLiabilities = await Promise.all(netLiabilityPromises);
        const totalNet = netLiabilities.reduce((acc, current) => acc + current, 0);

        if (isMounted) {
          setNetLiability(totalNet);
        }
      } catch (error) {
        console.error("Error calculating net liabilities:", error);
        if (isMounted) {
          setNetLiability(0);
          toast({ variant: 'destructive', title: 'Calculation Error', description: 'Could not calculate net liabilities.' });
        }
      }
    };

    calculateNetLiabilities();

    return () => {
      isMounted = false;
    };
  }, [liabilityData, firestore, toast]);

  const donationsPageActive = useMemo(() => {
    if (!currentOrganization) return true;
    if (currentOrganization.activePages === undefined) return true;
    return currentOrganization.activePages.includes('/donations');
  }, [currentOrganization]);

  const studentFeesPageActive = useMemo(() => {
    if (!currentOrganization) return true;
    if (currentOrganization.activePages === undefined) return true;
    return currentOrganization.activePages.includes('/student-fees');
  }, [currentOrganization]);

  const salaryPageActive = useMemo(() => {
    if (!currentOrganization) return true;
    if (currentOrganization.activePages === undefined) return true;
    return currentOrganization.activePages.includes('/salary');
  }, [currentOrganization]);

  const stats = useMemo(() => {
    const validIncome = (incomeData || []).filter(i => !i.isTrashed);
    const validExpenses = (expenseData || []).filter(e => !e.isTrashed);
    const validBankTxs = (bankTxData || []).filter(t => !t.isTrashed);

    const cashAcc = bankData?.find(b => 
      b.accountName.toLowerCase().includes('cash') || 
      b.bankName.toLowerCase().includes('physical')
    );
    const initialCash = cashAcc?.currentBalance || 0;

    const bankAccs = bankData?.filter(b => b.id !== cashAcc?.id) || [];
    const netBankBalance = bankAccs.reduce((acc, b) => acc + b.currentBalance, 0);
    
    const totalIncome = validIncome.reduce((acc, i) => acc + i.amount, 0);
    const totalExpense = validExpenses.reduce((acc, e) => acc + e.amount, 0);

    const totalWithdrawals = validBankTxs.filter(t => t.type === 'Withdraw').reduce((acc, t) => acc + t.amount, 0);
    const totalDeposits = validBankTxs.filter(t => t.type === 'Deposit').reduce((acc, t) => acc + t.amount, 0);

    const totalLiabilities = netLiability ?? 0;

    const cashInHand = (initialCash + totalIncome + totalWithdrawals) - (totalExpense + totalDeposits) + totalLiabilities;
    const totalLiquidity = cashInHand + netBankBalance;
    const netPosition = totalLiquidity - totalLiabilities;

    const incomeByCat: Record<string, number> = {};
    const donationsByYear: Record<number, number> = {};
    const feesByYear: Record<number, number> = {};

    validIncome.forEach(i => {
        if (!i.category) return;
        let cat = i.category;
        if (cat !== 'Student Fees' && i.donorId) {
            cat = 'Monthly Donation';
        }
        incomeByCat[cat] = (incomeByCat[cat] || 0) + i.amount;

        const date = (i.date as any)?.toDate ? (i.date as any).toDate() : new Date(i.date);
        const year = date.getFullYear();

        if (cat === 'Monthly Donation') {
            donationsByYear[year] = (donationsByYear[year] || 0) + i.amount;
        } else if (cat === 'Student Fees') {
            feesByYear[year] = (feesByYear[year] || 0) + i.amount;
        }
    });

    const expenseByCat: Record<string, number> = {};
    const salariesByYear: Record<number, number> = {};
    validExpenses.forEach(e => {
      let cat = e.category || 'Other';
      if (e.employeeId) {
          cat = 'Monthly Salary';
      }
      expenseByCat[cat] = (expenseByCat[cat] || 0) + e.amount;

      if (cat === 'Monthly Salary') {
        const date = (e.date as any)?.toDate ? (e.date as any).toDate() : new Date(e.date);
        const year = date.getFullYear();
        salariesByYear[year] = (salariesByYear[year] || 0) + e.amount;
      }
    });
    
    const orderedIncomeCategories = Object.entries(incomeByCat).sort(([keyA], [keyB]) => {
      if (keyA === 'Monthly Donation') return -1;
      if (keyB === 'Monthly Donation') return 1;
      if (keyA === 'Student Fees') return -1;
      if (keyB === 'Student Fees') return 1;
      return keyA.localeCompare(keyB);
    });

    const orderedExpenseCategories = Object.entries(expenseByCat).sort(([keyA], [keyB]) => {
        if (keyA === 'Monthly Salary') return -1;
        if (keyB === 'Monthly Salary') return 1;
        return keyA.localeCompare(keyB);
    });

    return {
      cashAcc,
      bankAccs,
      initialCash,
      cashInHand,
      netBankBalance,
      totalLiquidity,
      totalLiabilities,
      netPosition,
      incomeByCat: Object.fromEntries(orderedIncomeCategories),
      totalIncome,
      expenseByCat: Object.fromEntries(orderedExpenseCategories),
      totalExpense,
      donationsByYear,
      feesByYear,
      salariesByYear
    };
  }, [bankData, incomeData, expenseData, bankTxData, netLiability]);

  const handleOpenEditCash = () => {
    if (stats.cashAcc) {
      form.reset({ 
        amount: stats.cashAcc.currentBalance.toString(),
        baseBalanceDate: stats.cashAcc.baseBalanceDate ? (stats.cashAcc.baseBalanceDate as any).toDate() : new Date(),
      });
    } else {
      form.reset({ amount: '0', baseBalanceDate: new Date() });
    }
    setIsEditDialogOpen(true);
  };

  const onCashSubmit = async (values: CashFormValues) => {
    if (!canAdjustCash) {
      toast({ variant: 'destructive', title: 'Permission Denied', description: 'You do not have permission to perform this action.' });
      return;
    }
    if (!firestore || !organizationId) return;
    
    setIsSubmitting(true);
    
    try {
      if (stats.cashAcc) {
        const docRef = doc(firestore, `organizations/${organizationId}/bankAccounts`, stats.cashAcc.id);
        await updateDoc(docRef, { 
          currentBalance: Number(values.amount),
          baseBalanceDate: values.baseBalanceDate,
        });
      } else {
        await addDoc(collection(firestore, `organizations/${organizationId}/bankAccounts`), {
          organizationId: organizationId,
          accountName: 'Cash in Hand',
          bankName: 'Physical Cash',
          lastFourDigits: '0000',
          currentBalance: Number(values.amount),
          baseBalanceDate: values.baseBalanceDate,
        });
      }
      toast({ title: 'Balance Adjusted', description: 'The base cash balance has been updated.' });
      setIsEditDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'An unexpected error occurred.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = orgLoading || bankLoading || liabilityLoading || incomeLoading || expenseLoading || bankTxLoading || netLiability === null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Balance Sheet"
        description="Comprehensive summary of assets, activities, and liabilities."
      >
        {canAdjustCash && (
          <Button variant="outline" onClick={handleOpenEditCash}>
            <Pencil className="mr-2 h-4 w-4" />
            Adjust Base Cash
          </Button>
        )}
      </PageHeader>

      <div className="space-y-6">
        {/* Standing Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="bg-primary/5 border-primary/20 shadow-md">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider">Total Liquidity</CardDescription>
              <CardTitle className="text-xl font-bold text-primary flex items-center justify-between">
                {formatCurrency(stats.totalLiquidity)}
                <CircleDollarSign className="h-4 w-4 opacity-50" />
              </CardTitle>
              <p className="text-[10px] text-muted-foreground">Calculated Cash + Bank Balance</p>
            </CardHeader>
          </Card>
          <Card className="shadow-sm border-l-4 border-l-primary">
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
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider">Net Bank Balance</CardDescription>
              <CardTitle className="text-xl font-bold flex items-center justify-between">
                {formatCurrency(stats.netBankBalance)}
                <Landmark className="h-4 w-4 opacity-50" />
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="bg-destructive/5 border-destructive/20 border-l-4 border-l-destructive">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider text-destructive">Net Liability</CardDescription>
              <CardTitle className="text-xl font-bold text-destructive flex items-center justify-between">
                {formatCurrency(stats.totalLiabilities)}
                <History className="h-4 w-4 opacity-50" />
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Activities Overview */}
        <div className="grid gap-6 md:grid-cols-2">
          {/* Income Summary */}
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Lifetime Income Activity</CardTitle>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground uppercase font-bold">Total</p>
                  <p className="text-lg font-black text-primary">{formatCurrency(stats.totalIncome)}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Sum Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(stats.incomeByCat).map(([cat, amt]) => (
                    <TableRow key={cat}>
                      <TableCell className="font-medium">{cat}</TableCell>
                      <TableCell className="text-right font-bold text-primary">{formatCurrency(amt)}</TableCell>
                    </TableRow>
                  ))}
                  {Object.keys(stats.incomeByCat).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No income records.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Expense Summary */}
          <Card>
            <CardHeader className="pb-3 border-b">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TrendingDown className="h-5 w-5 text-destructive" />
                  <CardTitle className="text-lg">Lifetime Expense Activity</CardTitle>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground uppercase font-bold">Total</p>
                  <p className="text-lg font-black text-destructive">{formatCurrency(stats.totalExpense)}</p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Category</TableHead>
                    <TableHead className="text-right">Sum Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {Object.entries(stats.expenseByCat).map(([cat, amt]) => (
                    <TableRow key={cat}>
                      <TableCell className="font-medium">{cat}</TableCell>
                      <TableCell className="text-right font-bold text-destructive">{formatCurrency(amt)}</TableCell>
                    </TableRow>
                  ))}
                  {Object.keys(stats.expenseByCat).length === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No expense records.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Assets and Recurring Revenue Breakdown */}
        <div className={`grid gap-6 ${donationsPageActive && studentFeesPageActive && salaryPageActive ? 'lg:grid-cols-4' : (donationsPageActive || studentFeesPageActive || salaryPageActive ? 'lg:grid-cols-3' : 'lg:grid-cols-2')}`}>
          {/* Assets Breakdown */}
          <Card className={`${donationsPageActive && studentFeesPageActive && salaryPageActive ? 'col-span-1' : ''}`}>
            <CardHeader>
              <div className="flex items-center gap-2">
                <PieChart className="h-5 w-5 text-muted-foreground" />
                <CardTitle className="text-lg">Asset Details</CardTitle>
              </div>
              <CardDescription>Current liquid capital breakdown.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="bg-primary/5 font-semibold">
                    <TableCell className="flex items-center gap-2 text-xs">
                      <Wallet className="h-3 w-3" /> Cash in Hand (Calc)
                    </TableCell>
                    <TableCell className="text-right text-primary">{formatCurrency(stats.cashInHand)}</TableCell>
                  </TableRow>
                  {stats.bankAccs.map((acc) => (
                    <TableRow key={acc.id}>
                      <TableCell className="flex items-center gap-2 text-xs">
                        <Landmark className="h-3 w-3 text-muted-foreground" /> {acc.accountName}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(acc.currentBalance)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Donations Yearly Breakdown */}
          {donationsPageActive && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CalendarDays className="h-5 w-5 text-primary" />
                  <CardTitle className="text-lg">Monthly Donations by Year</CardTitle>
                </div>
                <CardDescription>Historical monthly donation matrix totals.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Year</TableHead>
                      <TableHead className="text-right">Total Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(stats.donationsByYear)
                      .sort(([a], [b]) => Number(b) - Number(a))
                      .map(([year, amt]) => (
                        <TableRow key={year}>
                          <TableCell className="font-bold">{year}</TableCell>
                          <TableCell className="text-right font-black text-primary">{formatCurrency(amt)}</TableCell>
                        </TableRow>
                      ))}
                    {Object.keys(stats.donationsByYear).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No donation history.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Student Fees Yearly Breakdown */}
          {studentFeesPageActive && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5 text-muted-foreground" />
                  <CardTitle className="text-lg">Student Fees by Year</CardTitle>
                </div>
                <CardDescription>Historical student fee collection totals.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Year</TableHead>
                      <TableHead className="text-right">Total Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(stats.feesByYear)
                      .sort(([a], [b]) => Number(b) - Number(a))
                      .map(([year, amt]) => (
                        <TableRow key={year}>
                          <TableCell className="font-bold">{year}</TableCell>
                          <TableCell className="text-right font-black text-primary">{formatCurrency(amt)}</TableCell>
                        </TableRow>
                      ))}
                    {Object.keys(stats.feesByYear).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No fee history.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          {/* Salaries Yearly Breakdown */}
          {salaryPageActive && (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-muted-foreground" />
                  <CardTitle className="text-lg">Monthly Salaries by Year</CardTitle>
                </div>
                <CardDescription>Historical monthly salary matrix totals.</CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Year</TableHead>
                      <TableHead className="text-right">Total Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {Object.entries(stats.salariesByYear)
                      .sort(([a], [b]) => Number(b) - Number(a))
                      .map(([year, amt]) => (
                        <TableRow key={year}>
                          <TableCell className="font-bold">{year}</TableCell>
                          <TableCell className="text-right font-black text-destructive">{formatCurrency(amt)}</TableCell>
                        </TableRow>
                      ))}
                    {Object.keys(stats.salariesByYear).length === 0 && (
                      <TableRow>
                        <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No salary history.</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Final Equity Status */}
        <Card className={stats.netPosition >= 0 ? "bg-green-50/50 border-green-200 shadow-lg" : "bg-orange-50/50 border-orange-200 shadow-lg"}>
          <CardHeader className="py-6">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-2xl font-black">Net Position</CardTitle>
                <CardDescription>Organizational Equity: Total Assets - Total Liabilities</CardDescription>
              </div>
              <div className={`text-4xl font-black ${stats.netPosition >= 0 ? 'text-green-700' : 'text-orange-700'}`}>
                {formatCurrency(stats.netPosition)}
              </div>
            </div>
          </CardHeader>
        </Card>

        {!canAdjustCash && (
          <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            Note: Only Admins can adjust fundamental capital base balances.
          </div>
        )}
      </div>

      {/* Edit Cash Dialog */}
      {canAdjustCash && <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust Base Cash Balance</DialogTitle>
            <DialogDescription>
              Set the fundamental starting "Base" for cash calculations.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onCashSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New Base Balance</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" placeholder="0.00" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="baseBalanceDate"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Base Balance Date</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground"
                            )}
                          >
                            {field.value ? (
                              format(field.value, "PPP")
                            ) : (
                              <span>Pick a date</span>
                            )}
                            <CalendarDays className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={field.value}
                          onSelect={field.onChange}
                          disabled={(date) =>
                            date > new Date() || date < new Date("1900-01-01")
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  Update Base
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>}
    </>
  );
}
