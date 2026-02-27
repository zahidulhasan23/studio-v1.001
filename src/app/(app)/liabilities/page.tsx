'use client';

import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PlusCircle,
  MoreHorizontal,
  Pencil,
  Trash2,
  Loader2,
  Eye,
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  orderBy,
} from 'firebase/firestore';
import type { Liability } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';

const liabilityFormSchema = z.object({
  lenderName: z.string().min(2, 'Lender name must be at least 2 characters.'),
  amount: z.string().refine((val) => !isNaN(Number(val)) && /^-?\d+$/.test(val), {
    message: 'Amount must be a whole number.',
  }),
  dueDate: z.string(),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
  description: z.string().optional(),
});

type LiabilityFormValues = z.infer<typeof liabilityFormSchema>;

export default function LiabilitiesPage() {
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);

  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedLiability, setSelectedLiability] = useState<Liability | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const form = useForm<LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: {
      lenderName: '',
      amount: '',
      dueDate: '',
      proofUrl: '',
      description: '',
    },
  });

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/liabilities`),
      orderBy('dueDate', 'asc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: liabilities, loading } = useCollection<Liability>(liabilitiesQuery);

  const totalLiability = useMemo(() => {
    return liabilities?.reduce((acc, liability) => acc + liability.amount, 0) || 0;
  }, [liabilities]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedLiability(null);
    form.reset({ lenderName: '', amount: '', dueDate: '', proofUrl: '', description: '' });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (liability: Liability) => {
    setDialogMode('edit');
    setSelectedLiability(liability);
    const dueDateStr = (liability.dueDate as any).toDate
      ? (liability.dueDate as any).toDate().toISOString().split('T')[0]
      : new Date(liability.dueDate).toISOString().split('T')[0];

    form.reset({
      lenderName: liability.lenderName,
      amount: Math.floor(liability.amount).toString(),
      dueDate: dueDateStr,
      proofUrl: liability.proofUrl || '',
      description: liability.description || '',
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (values: LiabilityFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const liabilityData = {
      ...values,
      amount: Number(values.amount) || 0,
      dueDate: Timestamp.fromDate(new Date(values.dueDate)),
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/liabilities`), liabilityData)
        .then(() => {
          toast({ title: 'Liability added' });
          setIsDialogOpen(false);
        });
    } else if (selectedLiability) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, selectedLiability.id);
      updateDoc(docRef, liabilityData)
        .then(() => {
          toast({ title: 'Liability updated' });
          setIsDialogOpen(false);
        });
    }
  };

  const confirmDelete = (id: string) => {
    setDeleteId(id);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, deleteId);
    deleteDoc(docRef).then(() => {
      toast({ title: 'Liability removed' });
      setIsDeleteDialogOpen(false);
    });
  };

  return (
    <>
      <PageHeader title="Liabilities" description="Track your outstanding debts and liabilities.">
        <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Liability</Button>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 mb-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Liabilities</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(totalLiability)}</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {loading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="text-sm">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[250px]">Lender</TableHead>
                    <TableHead className="w-[350px]">Description</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {liabilities?.map((liability) => (
                    <TableRow key={liability.id}>
                      <TableCell className="font-semibold">{liability.lenderName}</TableCell>
                      <TableCell className="text-muted-foreground">{liability.description || '-'}</TableCell>
                      <TableCell>{formatDate((liability.dueDate as any).toDate ? (liability.dueDate as any).toDate() : new Date(liability.dueDate))}</TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(liability.amount)}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {liability.proofUrl && <DropdownMenuItem onClick={() => { setSelectedLiability(liability); setIsProofViewOpen(true);}}><Eye className="mr-2 h-4 w-4" /> View Proof</DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => handleOpenEdit(liability)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(liability.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {liabilities?.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-20 text-muted-foreground">
                        No liabilities recorded yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      <ProofViewerDialog
        isOpen={isProofViewOpen}
        onOpenChange={setIsProofViewOpen}
        url={selectedLiability?.proofUrl}
      />

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Liability</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="lenderName" render={({ field }) => (
                <FormItem><FormLabel>Lender Name</FormLabel><FormControl><Input placeholder="e.g. John Doe" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="amount" render={({ field }) => (
                <FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="1" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="dueDate" render={({ field }) => (
                  <FormItem><FormLabel>Due Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl><Textarea placeholder="e.g., Loan for office supplies" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (
                <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter>
                <Button type="submit">{dialogMode === 'add' ? 'Add' : 'Save'} Liability</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the liability record. This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
