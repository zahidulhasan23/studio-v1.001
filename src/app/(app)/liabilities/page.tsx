
'use client';

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlusCircle, MoreHorizontal, Pencil, Trash2, Loader2, Eye, CreditCard, CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, Timestamp, getDocs, query } from 'firebase/firestore';
import type { Liability, LiabilityPayment } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import Link from 'next/link';
import { recordAuditLog } from '@/lib/audit-utils';
import { useCollection } from '@/firebase/firestore/use-collection';

const liabilityFormSchema = z.object({
  lenderName: z.string().min(2, 'Lender name must be at least 2 characters.'),
  amount: z.string().refine((val) => !isNaN(Number(val)) && /^-?\d+$/.test(val), {
    message: 'Amount must be a whole number.',
  }),
  takenDate: z.string().min(1, { message: 'Taken date is required.' }),
  dueDate: z.string().optional(),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')), 
  description: z.string().optional(),
});

type LiabilityFormValues = z.infer<typeof liabilityFormSchema>;

interface LiabilityWithDetails extends Liability {
  paidAmount: number;
  remainingAmount: number;
  isPaid: boolean;
  lastPaidDate?: Timestamp | Date;
}

export default function LiabilitiesPage() {
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [liabilitiesWithPayments, setLiabilitiesWithPayments] = useState<LiabilityWithDetails[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedLiability, setSelectedLiability] = useState<LiabilityWithDetails | null>(null);

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, `organizations/${userData.organizationId}/liabilities`);
  }, [firestore, userData?.organizationId]);

  const { data: rawLiabilities, isLoading: liabilitiesLoading } = useCollection<Liability>(liabilitiesQuery);

  useEffect(() => {
    if (!firestore || !rawLiabilities) return;

    const fetchPayments = async () => {
      const detailed = await Promise.all(rawLiabilities.map(async (liability) => {
        const paymentsQuery = collection(firestore, `organizations/${liability.organizationId}/liabilities/${liability.id}/payments`);
        const paymentsSnapshot = await getDocs(paymentsQuery);
        
        const payments = paymentsSnapshot.docs.map(doc => doc.data() as LiabilityPayment);
        payments.sort((a, b) => {
            const dateA = (a.paymentDate as any).toDate ? (a.paymentDate as any).toDate() : new Date(a.paymentDate as any);
            const dateB = (b.paymentDate as any).toDate ? (b.paymentDate as any).toDate() : new Date(b.paymentDate as any);
            return dateB.getTime() - dateA.getTime();
        });

        const totalPaid = payments.reduce((acc, p) => acc + p.amount, 0);
        const lastPaidDate = payments[0]?.paymentDate;
        const remainingAmount = (liability.amount || 0) - totalPaid;

        return {
          ...liability,
          paidAmount: totalPaid,
          remainingAmount: remainingAmount,
          isPaid: remainingAmount <= 0,
          lastPaidDate
        };
      }));

      detailed.sort((a, b) => {
        if (a.isPaid && !b.isPaid) return 1;
        if (!a.isPaid && b.isPaid) return -1;
        const dateA = a.dueDate ? ((a.dueDate as any).toDate ? (a.dueDate as any).toDate() : new Date(a.dueDate as any)) : null;
        const dateB = b.dueDate ? ((b.dueDate as any).toDate ? (b.dueDate as any).toDate() : new Date(b.dueDate as any)) : null;
        if (!dateA && !dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;
        return dateA.getTime() - dateB.getTime();
      });

      setLiabilitiesWithPayments(detailed);
    };

    fetchPayments();
  }, [firestore, rawLiabilities]);

  const form = useForm<LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: { lenderName: '', amount: '', takenDate: '', dueDate: '', proofUrl: '', description: '' },
  });

  const netLiabilities = useMemo(() => {
    return liabilitiesWithPayments.reduce((acc, liability) => acc + liability.remainingAmount, 0);
  }, [liabilitiesWithPayments]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedLiability(null);
    form.reset({ lenderName: '', amount: '', takenDate: '', dueDate: '', proofUrl: '', description: '' });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (liability: Liability) => {
    setDialogMode('edit');
    setSelectedLiability(liability as LiabilityWithDetails);
    const takenDateStr = (liability.takenDate as any).toDate ? (liability.takenDate as any).toDate().toISOString().split('T')[0] : new Date(liability.takenDate as string).toISOString().split('T')[0];
    const dueDateStr = liability.dueDate ? ((liability.dueDate as any).toDate ? (liability.dueDate as any).toDate().toISOString().split('T')[0] : new Date(liability.dueDate as string).toISOString().split('T')[0]) : '';
    form.reset({
      lenderName: liability.lenderName,
      amount: Math.floor(liability.amount).toString(),
      takenDate: takenDateStr,
      dueDate: dueDateStr,
      proofUrl: liability.proofUrl || '',
      description: liability.description || '',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (values: LiabilityFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const orgId = dialogMode === 'edit' && selectedLiability ? selectedLiability.organizationId : userData.organizationId;
    if (!orgId) return;

    const liabilityData: any = {
      lenderName: values.lenderName,
      amount: Number(values.amount) || 0,
      takenDate: Timestamp.fromDate(new Date(values.takenDate)),
      description: values.description || '',
      proofUrl: values.proofUrl || '',
      organizationId: orgId,
      userId: user.uid,
    };

    if (values.dueDate) {
      liabilityData.dueDate = Timestamp.fromDate(new Date(values.dueDate));
    } else {
      liabilityData.dueDate = null;
    }

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${orgId}/liabilities`), liabilityData).then((docRef) => {
        recordAuditLog(firestore, orgId, {
          userId: user.uid,
          userName: userData.name || user.email || 'Admin',
          action: 'Create',
          entityType: 'Liability',
          entityId: docRef.id,
          details: `Added liability from ${values.lenderName}: ${formatCurrency(liabilityData.amount)}`
        });
        toast({ title: 'Liability added' });
        setIsDialogOpen(false);
      });
    } else if (selectedLiability) {
      const docRef = doc(firestore, `organizations/${orgId}/liabilities`, selectedLiability.id);
      updateDoc(docRef, liabilityData).then(() => {
        recordAuditLog(firestore, orgId, {
          userId: user.uid,
          userName: userData.name || user.email || 'Admin',
          action: 'Update',
          entityType: 'Liability',
          entityId: selectedLiability.id,
          details: `Updated liability info for ${values.lenderName}`
        });
        toast({ title: 'Liability updated' });
        setIsDialogOpen(false);
      });
    }
  };

  const confirmDelete = (liability: Liability) => {
    setSelectedLiability(liability as LiabilityWithDetails);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (!firestore || !selectedLiability || !user) return;
    const { organizationId, id, lenderName } = selectedLiability;
    const docRef = doc(firestore, `organizations/${organizationId}/liabilities`, id);
    deleteDoc(docRef).then(() => {
      recordAuditLog(firestore, organizationId, {
        userId: user.uid,
        userName: userData.name || user.email || 'Admin',
        action: 'Delete',
        entityType: 'Liability',
        entityId: id,
        details: `Removed liability: ${lenderName}`
      });
      toast({ title: 'Liability removed' });
      setIsDeleteDialogOpen(false);
    });
  };

  return (
    <>
      <PageHeader title="Liabilities" description="Track your outstanding debts and liabilities across all organizations.">
        <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Liability</Button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Liabilities</CardTitle>
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(netLiabilities)}</div></CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {liabilitiesLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[200px]">Lender</TableHead>
                    <TableHead>Taken Date</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Last Paid Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="text-right">Paid Amount</TableHead>
                    <TableHead className="text-right">Remaining Amount</TableHead>
                    <TableHead className="w-[100px] text-center">Payment</TableHead>
                    <TableHead className="w-[50px] text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {liabilitiesWithPayments.map((liability) => (
                    <TableRow key={liability.id} className={liability.isPaid ? 'bg-green-50/50' : ''}>
                      <TableCell className="font-semibold">
                        {liability.lenderName}
                        {liability.isPaid && <span className="ml-2 text-green-600 font-normal"> (Paid)</span>}
                      </TableCell>
                      <TableCell>{formatDate((liability.takenDate as any).toDate ? (liability.takenDate as any).toDate() : new Date(liability.takenDate as any))}</TableCell>
                      <TableCell>{liability.dueDate ? formatDate((liability.dueDate as any).toDate ? (liability.dueDate as any).toDate() : new Date(liability.dueDate as any)) : 'N/A'}</TableCell>
                      <TableCell>{liability.lastPaidDate ? formatDate((liability.lastPaidDate as any).toDate ? (liability.lastPaidDate as any).toDate() : new Date(liability.lastPaidDate as any)) : '-'}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.amount)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.paidAmount)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.remainingAmount)}</TableCell>
                      <TableCell className="text-center"><Button asChild variant="outline" size="sm" disabled={liability.isPaid}><Link href={`/liabilities/${liability.id}/payments`}><CreditCard className="mr-2 h-4 w-4" /> Payment</Link></Button></TableCell>
                      <TableCell className="text-center">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {liability.proofUrl && <DropdownMenuItem onClick={() => { setSelectedLiability(liability); setIsProofViewOpen(true);}}><Eye className="mr-2 h-4 w-4" /> View Proof</DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => handleOpenEdit(liability)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(liability)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {liabilitiesWithPayments.length === 0 && (
                    <TableRow><TableCell colSpan={9} className="text-center py-20 text-muted-foreground">No liabilities recorded yet.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      <ProofViewerDialog isOpen={isProofViewOpen} onOpenChange={setIsProofViewOpen} url={selectedLiability?.proofUrl} />

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Liability</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add'
                ? 'Add a new liability to your records.'
                : 'Edit the details of an existing liability.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="lenderName" render={({ field }) => (<FormItem><FormLabel>Lender Name</FormLabel><FormControl><Input placeholder="e.g. John Doe" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="amount" render={({ field }) => (<FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="1" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="takenDate" render={({ field }) => (<FormItem><FormLabel>Taken Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="dueDate" render={({ field }) => (<FormItem><FormLabel>Due Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="e.g., Loan for office supplies" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (<FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>)} />
              <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null} {dialogMode === 'add' ? 'Add' : 'Save'} Liability</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Are you sure?</AlertDialogTitle><AlertDialogDescription>This will permanently remove the liability record. This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
