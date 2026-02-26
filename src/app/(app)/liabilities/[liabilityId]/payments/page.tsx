'use client';

import { useState, useMemo, use } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  ArrowLeft,
  PlusCircle,
  Loader2,
  Trash2,
  History,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import { useCollection, useDoc, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  orderBy,
  addDoc,
  deleteDoc,
  doc,
  Timestamp,
  increment,
  updateDoc,
} from 'firebase/firestore';
import type { Liability, LiabilityPayment, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const paymentFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be positive.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Required.'),
});

type PaymentFormValues = z.infer<typeof paymentFormSchema>;

export default function LiabilityPaymentsPage({ params }: { params: Promise<{ liabilityId: string }> }) {
  const { liabilityId } = use(params);
  const router = useRouter();
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const liabilityRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return doc(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId);
  }, [firestore, userData?.organizationId, liabilityId]);

  const { data: liability, loading: liabilityLoading } = useDoc<Liability>(liabilityRef);

  const paymentsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId, 'payments'),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId, liabilityId]);

  const { data: payments, loading: paymentsLoading } = useCollection<LiabilityPayment>(paymentsQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: 'Payment towards liability',
    },
  });

  const onSubmit = (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !liabilityRef) return;

    const paymentData = {
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      organizationId: userData.organizationId,
      userId: user.uid,
      liabilityId,
    };

    const paymentsColl = collection(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId, 'payments');
    
    addDoc(paymentsColl, paymentData)
      .then(() => {
        // Update liability balance
        updateDoc(liabilityRef, {
          currentBalance: increment(-Number(values.amount))
        });

        // Decrease cash balance when a payment is made
        const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
        if (cashAccount) {
          updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
            currentBalance: increment(-Number(values.amount))
          });
        }

        toast({ title: 'Payment recorded' });
        setIsDialogOpen(false);
        form.reset();
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: paymentsColl.path,
          operation: 'create',
          requestResourceData: paymentData,
        }));
      });
  };

  const handleDelete = (payment: LiabilityPayment) => {
    if (!firestore || !userData?.organizationId || !liabilityRef) return;
    const paymentDoc = doc(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId, 'payments', payment.id);
    
    deleteDoc(paymentDoc)
      .then(() => {
        updateDoc(liabilityRef, {
          currentBalance: increment(payment.amount)
        });

        // Optionally reverse the cash balance change (if deleting a payment implies restoring cash)
        const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
        if (cashAccount) {
          updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
            currentBalance: increment(payment.amount)
          });
        }

        toast({ title: 'Payment removed' });
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: paymentDoc.path,
          operation: 'delete',
        }));
      });
  };

  return (
    <>
      <PageHeader
        title={`Payments: ${liability?.personOrOrganizationName || '...'}`}
        description={`Manage payments for this debt. Balance: ${liability ? formatCurrency(liability.currentBalance) : '...'}`}
      >
        <Button variant="outline" onClick={() => router.push('/liabilities')}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Liabilities
        </Button>
        <Button onClick={() => setIsDialogOpen(true)}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Payment
        </Button>
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-muted-foreground" />
            <CardTitle>Payment History</CardTitle>
          </div>
          <CardDescription>Track all repayments made against this specific liability.</CardDescription>
        </CardHeader>
        <CardContent>
          {paymentsLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin" /></div>
          ) : !payments || payments.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right w-[150px]">Amount</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => {
                  const dateObj = (p.date as any).toDate ? (p.date as any).toDate() : new Date(p.date);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="whitespace-nowrap text-sm">{formatDate(dateObj)}</TableCell>
                      <TableCell className="text-sm">{p.description}</TableCell>
                      <TableCell className="text-right font-medium text-primary text-sm">
                        {formatCurrency(p.amount)}
                      </TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(p)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="amount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Payment Amount</FormLabel>
                    <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="date"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Date</FormLabel>
                    <FormControl><Input type="date" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                <Button type="submit">Record Payment</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
