
'use client';

import { useState, useMemo, use } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlusCircle, MoreHorizontal, Pencil, Trash2, Loader2, Eye, ArrowLeft } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useCollection, useDoc, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, addDoc, updateDoc, deleteDoc, doc, Timestamp, orderBy, writeBatch } from 'firebase/firestore';
import type { Liability, LiabilityPayment, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import Link from 'next/link';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { recordAuditLog } from '@/lib/audit-utils';

const paymentFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && parseFloat(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  paymentDate: z.string(),
  bankAccountId: z.string().min(1, 'Please select a payment method.'),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')), 
  notes: z.string().optional(),
});

type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export default function LiabilityPaymentsPage({ params }: { params: { liabilityId: string } }) {
  const { liabilityId } = use(params);
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);

  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedPayment, setSelectedPayment] = useState<LiabilityPayment | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const liabilityRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return doc(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId);
  }, [firestore, userData?.organizationId, liabilityId]);

  const { data: liability, isLoading: liabilityLoading } = useDoc<Liability>(liabilityRef);

  const paymentsQuery = useMemoFirebase(() => {
    if (!liabilityRef) return null;
    return query(collection(liabilityRef, 'payments'), orderBy('paymentDate', 'desc'));
  }, [liabilityRef]);

  const { data: payments, isLoading: paymentsLoading } = useCollection<LiabilityPayment>(paymentsQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: bankAccounts, isLoading: bankAccountsLoading } = useCollection<BankAccount>(bankAccountsQuery);

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: { amount: '', paymentDate: '', bankAccountId: '', proofUrl: '', notes: '' },
  });

  const totalPaid = useMemo(() => {
    return payments?.reduce((acc, p) => acc + p.amount, 0) || 0;
  }, [payments]);
  const balance = liability ? liability.amount - totalPaid : 0;

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedPayment(null);
    form.reset({ amount: '', paymentDate: new Date().toISOString().split('T')[0], bankAccountId: '', proofUrl: '', notes: '' });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (payment: LiabilityPayment) => {
    setDialogMode('edit');
    setSelectedPayment(payment);
    const paymentDateStr = (payment.paymentDate as any).toDate
      ? (payment.paymentDate as any).toDate().toISOString().split('T')[0]
      : new Date(payment.paymentDate).toISOString().split('T')[0];

    form.reset({
      amount: payment.amount.toString(),
      paymentDate: paymentDateStr,
      bankAccountId: payment.bankAccountId,
      proofUrl: payment.proofUrl || '',
      notes: payment.notes || '',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !liabilityRef) return;

    const paymentData = {
        ...values,
        amount: Number(values.amount),
        paymentDate: Timestamp.fromDate(new Date(values.paymentDate)),
        liabilityId: liabilityId,
        organizationId: userData.organizationId,
        userId: user.uid,
    };

    try {
        const batch = writeBatch(firestore);

        if (dialogMode === 'add') {
            const newPaymentRef = doc(collection(liabilityRef, 'payments'));
            batch.set(newPaymentRef, paymentData);

            if (values.bankAccountId !== 'cash') {
                const bankAccount = bankAccounts?.find(ba => ba.id === values.bankAccountId);
                if (bankAccount) {
                    batch.update(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, bankAccount.id), { currentBalance: bankAccount.currentBalance - paymentData.amount });
                }
            }
            await recordAuditLog(firestore, userData.organizationId, {
                userId: user.uid, userName: userData.name || user.email || 'Admin', action: 'Create', entityType: 'LiabilityPayment', entityId: newPaymentRef.id, 
                details: `Recorded payment for ${liability?.lenderName}: ${formatCurrency(paymentData.amount)}`
            });
            toast({ title: 'Payment added' });
        } else if (selectedPayment) {
            const paymentRef = doc(liabilityRef, 'payments', selectedPayment.id);
            const originalAmount = selectedPayment.amount;
            const originalBankAccountId = selectedPayment.bankAccountId;
            
            batch.update(paymentRef, paymentData);

            if (originalBankAccountId !== values.bankAccountId) {
                if (originalBankAccountId !== 'cash') {
                    const originalBankAccount = bankAccounts?.find(ba => ba.id === originalBankAccountId);
                    if (originalBankAccount) {
                        batch.update(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, originalBankAccount.id), { currentBalance: originalBankAccount.currentBalance + originalAmount });
                    }
                }
                if (values.bankAccountId !== 'cash') {
                    const newBankAccount = bankAccounts?.find(ba => ba.id === values.bankAccountId);
                    if (newBankAccount) {
                        batch.update(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, newBankAccount.id), { currentBalance: newBankAccount.currentBalance - paymentData.amount });
                    }
                }
            } else if (values.bankAccountId !== 'cash') {
                const bankAccount = bankAccounts?.find(ba => ba.id === values.bankAccountId);
                if (bankAccount) {
                    const balanceChange = originalAmount - paymentData.amount;
                    batch.update(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, bankAccount.id), { currentBalance: bankAccount.currentBalance + balanceChange });
                }
            }

            await recordAuditLog(firestore, userData.organizationId, {
                userId: user.uid, userName: userData.name || user.email || 'Admin', action: 'Update', entityType: 'LiabilityPayment', entityId: selectedPayment.id,
                details: `Updated payment for ${liability?.lenderName}: ${formatCurrency(paymentData.amount)}`
            });
            toast({ title: 'Payment updated' });
        }

        await batch.commit();
        setIsDialogOpen(false);
    } catch (error) {
        console.error(error);
        toast({ title: 'Error', description: 'An error occurred.', variant: 'destructive' });
    }
};


  const confirmDelete = (id: string) => { setDeleteId(id); setIsDeleteDialogOpen(true); };

  const handleDelete = async () => {
    if (!firestore || !deleteId || !liabilityRef || !user || !userData) return;
    const paymentToDelete = payments?.find(p => p.id === deleteId);
    if (!paymentToDelete) return;
    
    try {
      const batch = writeBatch(firestore);
      const paymentRef = doc(liabilityRef, 'payments', deleteId);
      batch.delete(paymentRef);
      
      if (paymentToDelete.bankAccountId !== 'cash') {
        const bankAccount = bankAccounts?.find(ba => ba.id === paymentToDelete.bankAccountId);
        if (bankAccount) {
          batch.update(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, bankAccount.id), { currentBalance: bankAccount.currentBalance + paymentToDelete.amount });
        }
      }
      
      await batch.commit();

      await recordAuditLog(firestore, userData.organizationId, {
        userId: user.uid,
        userName: userData.name || user.email || 'Admin',
        action: 'Delete',
        entityType: 'LiabilityPayment',
        entityId: deleteId,
        details: `Deleted liability payment of ${formatCurrency(paymentToDelete.amount)}`
      });

      toast({ title: 'Payment removed' });
      setIsDeleteDialogOpen(false);
    } catch (error) {
      console.error(error);
      toast({ title: 'Error', description: 'Failed to delete payment.', variant: 'destructive' });
    }
  };

  if (liabilityLoading) {
    return <div className="flex justify-center items-center h-64"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
  }

  return (
    <>
      <PageHeader 
        title={liability?.lenderName || 'Liability Payments'}
        description={`Track payments for the liability of ${formatCurrency(liability?.amount || 0)}`}
      >
        <div className="flex items-center gap-4">
            <Button variant="outline" asChild>
                <Link href="/liabilities"><ArrowLeft className="mr-2 h-4 w-4"/>Back to Liabilities</Link>
            </Button>
            <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Payment</Button>
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Amount</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(liability?.amount || 0)}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Paid</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalPaid)}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Remaining Balance</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(balance)}</div></CardContent></Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {paymentsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader>
                    <TableRow className="bg-muted/30">
                        <TableHead>Payment Date</TableHead>
                        <TableHead>Payment Method</TableHead>
                        <TableHead>Notes</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead className="text-center">Proof</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                  {payments?.map((payment) => {
                      const bank = bankAccounts?.find(b => b.id === payment.bankAccountId);
                      return (
                        <TableRow key={payment.id}>
                            <TableCell>{formatDate((payment.paymentDate as any).toDate ? (payment.paymentDate as any).toDate() : new Date(payment.paymentDate))}</TableCell>
                            <TableCell className="font-semibold">{payment.bankAccountId === 'cash' ? 'Cash' : (bank?.accountName || 'N/A')}</TableCell>
                            <TableCell className="text-muted-foreground">{payment.notes || '-'}</TableCell>
                            <TableCell className="text-right font-bold">{formatCurrency(payment.amount)}</TableCell>
                            <TableCell className="text-center">
                                {payment.proofUrl && 
                                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => { setSelectedPayment(payment); setIsProofViewOpen(true);}}>
                                        <Eye className="h-4 w-4" />
                                    </Button>
                                }
                            </TableCell>
                            <TableCell>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleOpenEdit(payment)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(payment.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                            </TableCell>
                        </TableRow>
                      );
                  })}
                  {payments?.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center py-20 text-muted-foreground">No payments recorded yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      <ProofViewerDialog isOpen={isProofViewOpen} onOpenChange={setIsProofViewOpen} url={selectedPayment?.proofUrl} />

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Payment</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add'
                ? 'Record a new payment towards this liability.'
                : 'Edit the details of an existing payment.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField control={form.control} name="amount" render={({ field }) => (<FormItem><FormLabel>Amount Paid</FormLabel><FormControl><Input type="number" placeholder="0.00" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="paymentDate" render={({ field }) => (<FormItem><FormLabel>Payment Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="bankAccountId" render={({ field }) => (
                    <FormItem>
                        <FormLabel>Payment Method</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger><SelectValue placeholder="Select a payment method" /></SelectTrigger></FormControl>
                            <SelectContent>
                                <SelectItem value="cash">Pay from Cash</SelectItem>
                                {bankAccountsLoading && <div className="p-4 text-center text-sm">Loading...</div>}
                                {bankAccounts?.map(ba => <SelectItem key={ba.id} value={ba.id}>{ba.accountName} ({ba.bankName}) - {formatCurrency(ba.currentBalance)}</SelectItem>)}
                            </SelectContent>
                        </Select>
                        <FormMessage />
                    </FormItem>
                )} />
                <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="e.g., Monthly installment" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="proofUrl" render={({ field }) => (<FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>)} />
              <DialogFooter><Button type="submit">{dialogMode === 'add' ? 'Add' : 'Save'} Payment</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently remove the payment record. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
