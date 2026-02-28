'use client';

import { useState, useMemo } from 'react';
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
  Calculator
} from 'lucide-react';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, doc, updateDoc, addDoc } from 'firebase/firestore';
import type { BankAccount, Liability, Income, Expense, BankTransaction } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const cashFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)), {
    message: 'Please enter a valid number.',
  }),
});

type CashFormValues = z.infer<typeof cashFormSchema>;

export default function BalanceSheetPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const form = useForm<CashFormValues>({
    resolver: zodResolver(cashFormSchema),
    defaultValues: { amount: '' },
  });

  // Fetch Data
  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`));
  }, [firestore, userData?.organizationId]);

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`));
  }, [firestore, userData?.organizationId]);

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`));
  }, [firestore, userData?.organizationId]);

  const { data: bankData, loading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: liabilityData, loading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: incomeData, loading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, loading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankTxData, loading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);

  const stats = useMemo(() => {
    // Robust search for the cash account (Initial Setting)
    const cashAcc = bankData?.find(b => 
      b.accountName.toLowerCase().includes('cash') || 
      b.bankName.toLowerCase().includes('physical')
    );
    const initialCash = cashAcc?.currentBalance || 0;

    // Bank Balances
    const bankAccs = bankData?.filter(b => b.id !== cashAcc?.id) || [];
    const netBankBalance = bankAccs.reduce((acc, b) => acc + b.currentBalance, 0);
    
    // Income and Expense Calculation
    const totalIncome = (incomeData || []).reduce((acc, i) => acc + i.amount, 0);
    const totalExpense = (expenseData || []).reduce((acc, e) => acc + e.amount, 0);

    // Bank Transaction Movement
    const totalWithdrawals = (bankTxData || []).filter(t => t.type === 'Withdraw').reduce((acc, t) => acc + t.amount, 0);
    const totalDeposits = (bankTxData || []).filter(t => t.type === 'Deposit').reduce((acc, t) => acc + t.amount, 0);

    // Liability
    const totalLiabilities = (liabilityData || []).reduce((acc, l) => acc + l.currentBalance, 0);

    // REQUESTED FORMULA: Cash in Hand = (Base + Income + Withdraw) - (Exp + Deposit) + Net Liability
    const cashInHand = (initialCash + totalIncome + totalWithdrawals) - (totalExpense + totalDeposits) + totalLiabilities;
    
    const totalLiquidity = cashInHand + netBankBalance;
    const netPosition = totalLiquidity - totalLiabilities;

    // Category breakdown
    const incomeByCat: Record<string, number> = {};
    const donationsByYear: Record<number, number> = {};
    const feesByYear: Record<number, number> = {};

    (incomeData || []).forEach(i => {
      const cat = i.category || 'Other';
      incomeByCat[cat] = (incomeByCat[cat] || 0) + i.amount;

      // Group by year for specific types
      const date = (i.date as any)?.toDate ? (i.date as any).toDate() : new Date(i.date);
      const year = date.getFullYear();
      if (i.category === 'Donation') {
        donationsByYear[year] = (donationsByYear[year] || 0) + i.amount;
      } else if (i.category === 'Student Fees') {
        feesByYear[year] = (feesByYear[year] || 0) + i.amount;
      }
    });

    const expenseByCat: Record<string, number> = {};
    (expenseData || []).forEach(e => {
      const cat = e.category || 'Other';
      expenseByCat[cat] = (expenseByCat[cat] || 0) + e.amount;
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
      incomeByCat,
      totalIncome,
      expenseByCat,
      totalExpense,
      donationsByYear,
      feesByYear
    };
  }, [bankData, liabilityData, incomeData, expenseData, bankTxData]);

  const handleOpenEditCash = () => {
    if (stats.cashAcc) {
      form.reset({ amount: stats.cashAcc.currentBalance.toString() });
    } else {
      form.reset({ amount: '0' });
    }
    setIsEditDialogOpen(true);
  };

  const onCashSubmit = async (values: CashFormValues) => {
    if (!firestore || !userData?.organizationId) return;
    
    setIsSubmitting(true);
    
    try {
      if (stats.cashAcc) {
        const docRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, stats.cashAcc.id);
        await updateDoc(docRef, { currentBalance: Number(values.amount) });
      } else {
        await addDoc(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`), {
          organizationId: userData.organizationId,
          accountName: 'Cash in Hand',
          bankName: 'Physical Cash',
          lastFourDigits: '0000',
          currentBalance: Number(values.amount)
        });
      }
      toast({ title: 'Balance Adjusted', description: 'The base cash balance has been updated.' });
      setIsEditDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'You might not have permission.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = bankLoading || liabilityLoading || incomeLoading || expenseLoading || bankTxLoading;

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
        {isGlobalAdmin && (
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
                <span>(Base {formatCurrency(stats.initialCash)} + Income + Withdraw) - (Exp + Deposit) + Liability</span>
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
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Assets Breakdown */}
          <Card>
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
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg">Donations by Year</CardTitle>
              </div>
              <CardDescription>Historical donation matrix totals.</CardDescription>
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

          {/* Student Fees Yearly Breakdown */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-muted-foreground" />
                <CardTitle className="text-lg">Fees by Year</CardTitle>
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

        {!isGlobalAdmin && (
          <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            Note: Only the Global Admin can adjust fundamental capital base balances.
          </div>
        )}
      </div>

      {/* Edit Cash Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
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
      </Dialog>
    </>
  );
}
