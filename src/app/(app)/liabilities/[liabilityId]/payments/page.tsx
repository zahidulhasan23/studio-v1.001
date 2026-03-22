'use client';

import { useState, useMemo, use, useRef } from 'react';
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
import { collection, query, addDoc, updateDoc, doc, Timestamp, orderBy, writeBatch, getDoc, deleteDoc } from 'firebase/firestore';
import type { Liability, LiabilityPayment } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import Link from 'next/link';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const paymentFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && parseFloat(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  paymentDate: z.string(),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')), 
  notes: z.string().optional(),
});

type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export default function LiabilityPaymentsPage({ params }: { params: { liabilityId: string } }) {
  const { liabilityId } = use(params);
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);

  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedPayment, setSelectedPayment] = useState<LiabilityPayment | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const userRole = userData?.role;
  const canManagePayments = userRole === 'Admin' || userRole === 'Global Admin';
  const canAddPayments = userRole === 'Admin' || userRole === 'Global Admin' || userRole === 'Contributor';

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

  const activePayments = useMemo(() => {
    return payments?.filter(p => !p.isTrashed) || [];
  }, [payments]);

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: { amount: '', paymentDate: '', proofUrl: '', notes: '' },
  });

  const totalPaid = useMemo(() => {
    return activePayments.reduce((acc, p) => acc + p.amount, 0);
  }, [activePayments]);
  const balance = liability ? liability.amount - totalPaid : 0;

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedPayment(null);
    form.reset({ amount: '', paymentDate: new Date().toISOString().split('T')[0], proofUrl: '', notes: '' });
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
      proofUrl: payment.proofUrl || '',
      notes: payment.notes || '',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = async (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !liabilityRef || !liability) return;

    if (dialogMode === 'edit' && !canManagePayments) {
        toast({ title: 'Permission Denied', description: 'You do not have permission to edit payments.', variant: 'destructive' });
        return;
    }
    if (dialogMode === 'add' && !canAddPayments) {
        toast({ title: 'Permission Denied', description: 'You do not have permission to add payments.', variant: 'destructive' });
        return;
    }

    const paymentTimestamp = Timestamp.fromDate(new Date(values.paymentDate));
    const paymentAmount = Number(values.amount);
    
    const description = values.notes 
      ? `${values.notes} (Lender: ${liability.lenderName})` 
      : `Payment for ${liability.lenderName}`;

    const paymentData: Omit<LiabilityPayment, 'id' | 'isTrashed'> = {
        amount: paymentAmount,
        date: paymentTimestamp,
        paymentDate: paymentTimestamp,
        description: description,
        notes: values.notes || '',
        organizationId: userData.organizationId,
        liabilityId: liabilityId,
        paymentMethod: 'Cash',
        userId: user.uid,
        proofUrl: values.proofUrl || '',
    };

    try {
        const batch = writeBatch(firestore);
        const liabilityPaymentsCollectionRef = collection(firestore, `organizations/${userData.organizationId}/liabilityPayments`);

        if (dialogMode === 'add') {
            const newPaymentRef = doc(collection(liabilityRef, 'payments'));
            batch.set(newPaymentRef, { ...paymentData, id: newPaymentRef.id });
            batch.set(doc(liabilityPaymentsCollectionRef, newPaymentRef.id), { ...paymentData, id: newPaymentRef.id });

            await recordAuditLog(firestore, userData.organizationId, {
                userId: user.uid, userName: userData.name || user.email || 'Admin', action: 'Create', entityType: 'LiabilityPayment', entityId: newPaymentRef.id, 
                details: `Recorded payment for ${liability?.lenderName}: ${formatCurrency(paymentAmount)}`
            });
            toast({ title: 'Payment added' });
        } else if (selectedPayment) {
            const paymentRef = doc(liabilityRef, 'payments', selectedPayment.id);
            const liabilityPaymentDocRef = doc(liabilityPaymentsCollectionRef, selectedPayment.id);
            
            batch.update(paymentRef, paymentData as any);
            batch.update(liabilityPaymentDocRef, paymentData as any);

            await recordAuditLog(firestore, userData.organizationId, {
                userId: user.uid, userName: userData.name || user.email || 'Admin', action: 'Update', entityType: 'LiabilityPayment', entityId: selectedPayment.id,
                details: `Updated payment for ${liability?.lenderName}: ${formatCurrency(paymentAmount)}`
            });
            toast({ title: 'Payment updated' });
        }

        await batch.commit();
        setIsDialogOpen(false);
    } catch (error) {
        console.error('Error submitting payment:', error);
        toast({ title: 'Error', description: 'An error occurred while submitting the payment.', variant: 'destructive' });
    }
  };

  const confirmDelete = (id: string) => { setDeleteId(id); setIsDeleteDialogOpen(true); };

  const handleDelete = async () => {
    if (!firestore || !deleteId || !liabilityRef || !user || !userData || !liability) return;

    if(!canManagePayments) {
        toast({ title: 'Permission Denied', description: 'You do not have permission to delete payments.', variant: 'destructive' });
        return;
    }
    
    const paymentToDelete = payments?.find(p => p.id === deleteId);
    if (!paymentToDelete) return;
    
    const enrichedPayment = {
        ...paymentToDelete,
        description: paymentToDelete.notes 
            ? `${paymentToDelete.notes} (Lender: ${liability.lenderName})` 
            : `Payment for ${liability.lenderName}`
    };

    try {
        const subCollectionDocRef = doc(liabilityRef, 'payments', deleteId);
        await moveToTrash(
            firestore,
            subCollectionDocRef.path,
            'Liability Payment',
            enrichedPayment,
            user.uid,
            userData.name || user.email || 'Admin'
        );

        const topLevelDocRef = doc(firestore, `organizations/${userData.organizationId}/liabilityPayments`, deleteId);
        if ((await getDoc(topLevelDocRef)).exists()) {
            await deleteDoc(topLevelDocRef);
        }

        await recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Delete',
            entityType: 'LiabilityPayment',
            entityId: deleteId,
            details: `Moved liability payment of ${formatCurrency(paymentToDelete.amount)} to trash (Lender: ${liability?.lenderName}).`,
        });

        toast({ title: 'Payment moved to trash' });
    } catch (error) {
        console.error(error);
        toast({
            title: 'Error',
            description: 'Failed to move payment to trash.',
            variant: 'destructive',
        });
    } finally {
        setIsDeleteDialogOpen(false);
        setDeleteId(null);
    }
  };

  if (liabilityLoading || !userData) {
    return <div className="flex justify-center items-center h-64"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>;
  }

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader 
        title={liability?.lenderName || 'Liability Payments'}
        description={`Track payments for the liability of ${formatCurrency(liability?.amount || 0)}`}
      >
        <div className="flex items-center gap-4">
            <Button variant="outline" asChild>
                <Link href="/liabilities"><ArrowLeft className="mr-2 h-4 w-4"/>Back to Liabilities</Link>
            </Button>
            {canAddPayments && <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Payment</Button>}
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Amount</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(liability?.amount || 0)}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Total Paid</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(totalPaid)}</div></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">Remaining Balance</CardTitle></CardHeader><CardContent><div className="text-2xl font-bold">{formatCurrency(balance)}</div></CardContent></Card>
      </div>

      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <CardContent className="flex-1 p-0 overflow-hidden relative">
          <div ref={scrollableRef} className="overflow-auto w-full h-full">
            {paymentsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                    <TableRow className="bg-muted/30">
                        <TableHead className="bg-background">Payment Date</TableHead>
                        <TableHead className="bg-background">Notes</TableHead>
                        <TableHead className="text-right bg-background">Amount</TableHead>
                        <TableHead className="text-center bg-background">Proof</TableHead>
                        <TableHead className="w-[50px] bg-background"></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                  {activePayments.map((payment) => {
                      return (
                        <TableRow key={payment.id}>
                            <TableCell>{formatDate((payment.paymentDate as any).toDate ? (payment.paymentDate as any).toDate() : new Date(payment.paymentDate))}</TableCell>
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
                            {canManagePayments && <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleOpenEdit(payment)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(payment.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>}
                            </TableCell>
                        </TableRow>
                      );
                  })}
                  {activePayments.length === 0 && (
                    <TableRow><TableCell colSpan={5} className="text-center py-20 text-muted-foreground">No payments recorded yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
           <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>

      <ProofViewerDialog isOpen={isProofViewOpen} onOpenChange={setIsProofViewOpen} url={selectedPayment?.proofUrl} />

      {canAddPayments && <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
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
                <FormField control={form.control} name="notes" render={({ field }) => (<FormItem><FormLabel>Notes</FormLabel><FormControl><Textarea placeholder="e.g., Monthly installment" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="proofUrl" render={({ field }) => (<FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>)} />
              <DialogFooter><Button type="submit">{dialogMode === 'add' ? 'Add' : 'Save'} Payment</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>}

      {canManagePayments && <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                    This action will move the payment to the trash. It can be restored within 30 days.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Move to Trash</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>}

    </div>
  );
}
