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
  Scale, 
  ArrowUpRight, 
  ArrowDownRight, 
  History, 
  ShieldCheck,
  Pencil
} from 'lucide-react';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, doc, updateDoc } from 'firebase/firestore';
import type { BankAccount, Liability } from '@/lib/types';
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

  // Fetch Bank Accounts (includes Cash)
  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  // Fetch Liabilities
  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`));
  }, [firestore, userData?.organizationId]);

  const { data: bankData, loading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: liabilityData, loading: liabilityLoading } = useCollection<Liability>(liabilityQuery);

  const stats = useMemo(() => {
    const cashAcc = bankData?.find(b => b.accountName.toLowerCase().includes('cash'));
    const bankAccs = bankData?.filter(b => !b.accountName.toLowerCase().includes('cash')) || [];
    
    const totalCash = cashAcc?.currentBalance || 0;
    const totalBank = bankAccs.reduce((acc, b) => acc + b.currentBalance, 0);
    const totalAssets = totalCash + totalBank;
    
    const totalLiabilities = (liabilityData || []).reduce((acc, l) => acc + l.amount, 0);
    const netPosition = totalAssets - totalLiabilities;

    return {
      cashAcc,
      bankAccs,
      totalCash,
      totalBank,
      totalAssets,
      totalLiabilities,
      netPosition
    };
  }, [bankData, liabilityData]);

  const handleOpenEditCash = () => {
    if (stats.cashAcc) {
      form.reset({ amount: stats.cashAcc.currentBalance.toString() });
      setIsEditDialogOpen(true);
    }
  };

  const onCashSubmit = async (values: CashFormValues) => {
    if (!firestore || !userData?.organizationId || !stats.cashAcc) return;
    
    setIsSubmitting(true);
    const docRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, stats.cashAcc.id);
    
    try {
      await updateDoc(docRef, { currentBalance: Number(values.amount) });
      toast({ title: 'Balance Adjusted', description: 'The initial cash balance has been updated.' });
      setIsEditDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast({ variant: 'destructive', title: 'Update Failed', description: 'You might not have permission to perform this action.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLoading = bankLoading || liabilityLoading;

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
        description="Real-time summary of assets, liabilities, and net worth."
      >
        {isGlobalAdmin && (
          <Button variant="outline" onClick={handleOpenEditCash}>
            <Pencil className="mr-2 h-4 w-4" />
            Adjust Initial Cash
          </Button>
        )}
      </PageHeader>

      <div className="space-y-6">
        {/* Top Level Summary */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Card className="bg-primary/5 border-primary/20">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider">Total Assets</CardDescription>
              <CardTitle className="text-2xl font-bold text-primary flex items-center justify-between">
                {formatCurrency(stats.totalAssets)}
                <ArrowUpRight className="h-5 w-5 opacity-50" />
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="bg-destructive/5 border-destructive/20">
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider text-destructive">Total Liabilities</CardDescription>
              <CardTitle className="text-2xl font-bold text-destructive flex items-center justify-between">
                {formatCurrency(stats.totalLiabilities)}
                <ArrowDownRight className="h-5 w-5 opacity-50" />
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className={stats.netPosition >= 0 ? "bg-green-50 border-green-200" : "bg-orange-50 border-orange-200"}>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase font-bold tracking-wider">Net Position</CardDescription>
              <CardTitle className={`text-2xl font-black flex items-center justify-between ${stats.netPosition >= 0 ? 'text-green-700' : 'text-orange-700'}`}>
                {formatCurrency(stats.netPosition)}
                <Scale className="h-5 w-5 opacity-50" />
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Assets Breakdown */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Wallet className="h-5 w-5 text-primary" />
                <CardTitle>Assets</CardTitle>
              </div>
              <CardDescription>Liquid capital and bank deposits.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Account Name</TableHead>
                    <TableHead className="text-right">Balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow className="bg-primary/5 font-semibold">
                    <TableCell className="flex items-center gap-2">
                      <Wallet className="h-3 w-3" /> Cash in Hand
                    </TableCell>
                    <TableCell className="text-right text-primary">{formatCurrency(stats.totalCash)}</TableCell>
                  </TableRow>
                  {stats.bankAccs.map((acc) => (
                    <TableRow key={acc.id}>
                      <TableCell className="flex items-center gap-2">
                        <Landmark className="h-3 w-3 text-muted-foreground" /> {acc.accountName}
                      </TableCell>
                      <TableCell className="text-right">{formatCurrency(acc.currentBalance)}</TableCell>
                    </TableRow>
                  ))}
                  {stats.bankAccs.length === 0 && stats.totalCash === 0 && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-4 text-muted-foreground italic">No assets recorded.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          {/* Liabilities Breakdown */}
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <History className="h-5 w-5 text-destructive" />
                <CardTitle>Liabilities</CardTitle>
              </div>
              <CardDescription>Outstanding financial obligations.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Obligation</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(liabilityData || []).map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.lenderName}</TableCell>
                      <TableCell className="text-right text-destructive">{formatCurrency(l.amount)}</TableCell>
                    </TableRow>
                  ))}
                  {(!liabilityData || liabilityData.length === 0) && (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center py-10 text-muted-foreground italic">
                        Excellent! No outstanding liabilities.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {!isGlobalAdmin && (
          <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border text-sm text-muted-foreground">
            <ShieldCheck className="h-4 w-4" />
            Note: Only the Global Admin can adjust the starting capital (Initial Cash).
          </div>
        )}
      </div>

      {/* Edit Cash Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adjust Cash Balance</DialogTitle>
            <DialogDescription>
              Set the current "Cash in Hand" to reflect your actual starting or adjusted capital.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onCashSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New Cash Balance</FormLabel>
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
                  Update Balance
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
