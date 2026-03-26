'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { PlusCircle, MoreHorizontal, Pencil, Trash2, Loader2, Eye, CreditCard, Filter, Search, RotateCcw } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, addDoc, updateDoc, doc, Timestamp, getDocs } from 'firebase/firestore';
import type { Liability, LiabilityPayment } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import Link from 'next/link';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { useCollection } from '@/firebase/firestore/use-collection';
import { ScrollButtons } from '@/components/ScrollButtons';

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
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [liabilitiesWithPayments, setLiabilitiesWithPayments] = useState<LiabilityWithDetails[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedLiability, setSelectedLiability] = useState<LiabilityWithDetails | null>(null);
  
  const [filter, setFilter] = useState('all'); // 'all', 'paid', 'unpaid'
  const [sortBy, setSortBy] = useState('takenDate'); // 'takenDate', 'dueDate'
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc', 'desc'
  const [searchTerm, setSearchTerm] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const userRole = userData?.role;
  const canManageLiabilities = userRole === 'Admin' || userRole === 'Global Admin';
  const canAddPayments = userRole === 'Admin' || userRole === 'Global Admin' || userRole === 'Contributor';

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, `organizations/${userData.organizationId}/liabilities`);
  }, [firestore, userData?.organizationId]);

  const { data: rawLiabilities, isLoading: liabilitiesLoading, error } = useCollection<Liability>(liabilitiesQuery);

  useEffect(() => {
    if (error) {
      console.error("Error fetching liabilities:", error);
      toast({ title: "Error", description: "Could not fetch liabilities.", variant: "destructive" });
    }
  }, [error, toast]);

  useEffect(() => {
    if (!firestore || !rawLiabilities) return;

    const fetchPayments = async () => {
      const detailed = await Promise.all(rawLiabilities.map(async (liability) => {
        if (liability.isTrashed) return null;
        
        const paymentsQuery = collection(firestore, `organizations/${liability.organizationId}/liabilities/${liability.id}/payments`);
        const paymentsSnapshot = await getDocs(paymentsQuery);
        
        const payments = paymentsSnapshot.docs
          .map(doc => doc.data() as LiabilityPayment)
          .filter(p => !p.isTrashed);
          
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

      setLiabilitiesWithPayments(detailed.filter(Boolean) as LiabilityWithDetails[]);
    };

    fetchPayments();
  }, [firestore, rawLiabilities]);

  const form = useForm<LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: { lenderName: '', amount: '', takenDate: new Date().toISOString().split('T')[0], dueDate: '', proofUrl: '', description: '' },
  });

  const filteredAndSortedLiabilities = useMemo(() => {
    let processed = liabilitiesWithPayments.filter(l => !l.isTrashed);

    if (filter !== 'all') {
      processed = processed.filter(l => (filter === 'paid' ? l.isPaid : !l.isPaid));
    }

    if (searchTerm) {
        processed = processed.filter(l => 
            l.lenderName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (l.description && l.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
            l.amount.toString().includes(searchTerm)
        );
    }

    processed.sort((a, b) => {
        if (filter === 'all') {
            if (a.isPaid && !b.isPaid) return 1;
            if (!a.isPaid && b.isPaid) return -1;
        }

        const getDate = (date: any) => date ? (date.toDate ? date.toDate() : new Date(date)) : null;
        const dateA = sortBy === 'takenDate' ? getDate(a.takenDate) : getDate(a.dueDate);
        const dateB = sortBy === 'takenDate' ? getDate(b.takenDate) : getDate(b.dueDate);

        if (!dateA && !dateB) return 0;
        if (!dateA) return 1;
        if (!dateB) return -1;

        return sortOrder === 'asc' ? dateA.getTime() - dateB.getTime() : dateB.getTime() - dateA.getTime();
    });

    return processed;
  }, [liabilitiesWithPayments, filter, sortBy, sortOrder, searchTerm]);

  const netLiabilities = useMemo(() => {
    return liabilitiesWithPayments.reduce((acc, liability) => acc + liability.remainingAmount, 0);
  }, [liabilitiesWithPayments]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedLiability(null);
    form.reset({ lenderName: '', amount: '', takenDate: new Date().toISOString().split('T')[0], dueDate: '', proofUrl: '', description: '' });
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

  const handleDelete = async () => {
    if (!firestore || !selectedLiability || !user) return;

    const { organizationId, id, lenderName, amount, paidAmount, remainingAmount, isPaid, lastPaidDate, ...rest } = selectedLiability;

    try {
      await moveToTrash(
        firestore,
        `organizations/${organizationId}/liabilities/${id}`,
        'Liability',
        rest,
        user.uid,
        userData?.name || user.email || 'Admin'
      );
      
      await recordAuditLog(firestore, organizationId, {
        userId: user.uid,
        userName: userData?.name || user.email || 'Admin',
        action: 'Delete',
        entityType: 'Liability',
        entityId: id,
        details: `Moved liability to trash: ${lenderName} (${formatCurrency(amount)})`
      });

      toast({ title: 'Liability moved to trash' });
    } catch (error) {
      console.error("Error moving liability to trash:", error);
      toast({ title: "Error", description: "Could not move liability to trash.", variant: "destructive" });
    } finally {
      setIsDeleteDialogOpen(false);
    }
  };

  const handleResetFilters = () => {
    setFilter('all');
    setSortBy('takenDate');
    setSortOrder('asc');
    setSearchTerm('');
  };

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader title="Liabilities" description="Track your outstanding debts and liabilities.">
        {canManageLiabilities && <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Liability</Button>}
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Net Liabilities</CardTitle>
          </CardHeader>
          <CardContent><div className="text-2xl font-bold">{formatCurrency(netLiabilities)}</div></CardContent>
        </Card>
      </div>
      
      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
            <CardHeader className="pb-4">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                        <CardTitle>All Liabilities</CardTitle>
                        <CardDescription>Track and manage your outstanding debts and liabilities.</CardDescription>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="relative w-full md:w-[300px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search by lender, description, amount..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                        </div>
                        <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                            <Filter className="mr-2 h-4 w-4" />
                            Filter
                        </Button>
                    </div>
                </div>
                <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
                    <div className="flex flex-col md:flex-row gap-2 w-full pt-4">
                        <Select value={filter} onValueChange={setFilter}>
                            <SelectTrigger className="h-9 w-full md:w-[150px] text-sm"><SelectValue placeholder="Filter" /></SelectTrigger>
                            <SelectContent>
                            <SelectItem value="all">All</SelectItem>
                            <SelectItem value="paid">Paid</SelectItem>
                            <SelectItem value="unpaid">Unpaid</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={sortBy} onValueChange={(v:any) => setSortBy(v)}>
                            <SelectTrigger className="h-9 w-full md:w-[150px] text-sm"><SelectValue placeholder="Sort By" /></SelectTrigger>
                            <SelectContent>
                            <SelectItem value="dueDate">Due Date</SelectItem>
                            <SelectItem value="takenDate">Taken Date</SelectItem>
                            </SelectContent>
                        </Select>
                        <Select value={sortOrder} onValueChange={(v:any) => setSortOrder(v)}>
                            <SelectTrigger className="h-9 w-full md:w-[130px] text-sm"><SelectValue placeholder="Order" /></SelectTrigger>
                            <SelectContent>
                            <SelectItem value="asc">Ascending</SelectItem>
                            <SelectItem value="desc">Descending</SelectItem>
                            </SelectContent>
                        </Select>
                        <Button variant="ghost" onClick={handleResetFilters} className="h-9">
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Reset
                        </Button>
                    </div>
                </div>
            </CardHeader>
        </div>
        <CardContent className="flex-1 p-0 overflow-hidden relative">
          <div ref={scrollableRef} className="overflow-auto w-full h-full border-t">
            {liabilitiesLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow className="bg-muted/30">
                    <TableHead className="max-w-[200px] bg-background">Lender</TableHead>
                    <TableHead className="max-w-[200px] bg-background">Description</TableHead>
                    <TableHead className="max-w-[200px] bg-background">Taken Date</TableHead>
                    <TableHead className="max-w-[200px] bg-background">Due Date</TableHead>
                    <TableHead className="max-w-[200px] bg-background">Last Paid Date</TableHead>
                    <TableHead className="text-right bg-background">Amount</TableHead>
                    <TableHead className="text-right bg-background">Paid Amount</TableHead>
                    <TableHead className="text-right bg-background">Remaining Amount</TableHead>
                    <TableHead className="text-center bg-background">Proof</TableHead>
                    <TableHead className="max-w-[100px] text-center bg-background">Payment</TableHead>
                    <TableHead className="max-w-[50px] text-center bg-background">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAndSortedLiabilities.map((liability) => (
                    <TableRow key={liability.id} className={liability.isPaid ? 'bg-green-50/50' : ''}>
                      <TableCell className="font-semibold">
                        {liability.lenderName}
                        {liability.isPaid && <span className="ml-2 text-green-600 font-normal"> (Paid)</span>}
                      </TableCell>
                      <TableCell>{liability.description || 'N/A'}</TableCell>
                      <TableCell>{formatDate((liability.takenDate as any).toDate ? (liability.takenDate as any).toDate() : new Date(liability.takenDate as any))}</TableCell>
                      <TableCell>{liability.dueDate ? formatDate((liability.dueDate as any).toDate ? (liability.dueDate as any).toDate() : new Date(liability.dueDate as any)) : 'N/A'}</TableCell>
                      <TableCell>{liability.lastPaidDate ? formatDate((liability.lastPaidDate as any).toDate ? (liability.lastPaidDate as any).toDate() : new Date(liability.lastPaidDate as any)) : '-'}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.amount)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.paidAmount)}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.remainingAmount)}</TableCell>
                      <TableCell className="text-center">
                        {liability.proofUrl && 
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => { setSelectedLiability(liability); setIsProofViewOpen(true);}}>
                                <Eye className="h-4 w-4" />
                            </Button>
                        }
                      </TableCell>
                      <TableCell className="text-center">
                        {canAddPayments && <Button asChild variant="outline" size="sm" disabled={liability.isPaid}><Link href={`/liabilities/${liability.id}/payments`}><CreditCard className="mr-2 h-4 w-4" /> Payment</Link></Button>}
                      </TableCell>
                      <TableCell className="text-center">
                        {canManageLiabilities && <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleOpenEdit(liability)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(liability)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredAndSortedLiabilities.length === 0 && (
                    <TableRow><TableCell colSpan={11} className="text-center py-20 text-muted-foreground">No liabilities match your criteria.</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
          <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>

      <ProofViewerDialog isOpen={isProofViewOpen} onOpenChange={setIsProofViewOpen} url={selectedLiability?.proofUrl} />

      {canManageLiabilities && <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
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
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="amount" render={({ field }) => (<FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="1" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>)} />
                <FormField control={form.control} name="takenDate" render={({ field }) => (<FormItem><FormLabel>Taken Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
              </div>
              <FormField control={form.control} name="dueDate" render={({ field }) => (<FormItem><FormLabel>Due Date (Optional)</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="description" render={({ field }) => (<FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="e.g., Loan for office supplies" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (<FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>)} />
              <DialogFooter><Button type="submit" disabled={form.formState.isSubmitting}>{form.formState.isSubmitting ? <Loader2 className="animate-spin h-4 w-4 mr-2" /> : null} {dialogMode === 'add' ? 'Add' : 'Save'} Liability</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>}

      {canManageLiabilities && <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will move the liability record to the trash. It can be restored within 30 days.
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
