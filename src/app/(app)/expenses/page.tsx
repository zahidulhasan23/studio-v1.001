
'use client';

import { useState, useMemo, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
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
  PlusCircle,
  MoreHorizontal,
  Loader2,
  Trash2,
  Pencil,
  Eye,
  Search,
  Filter,
  RotateCcw,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection,
  query,
  where,
  orderBy,
  addDoc,
  updateDoc,
  doc,
  Timestamp,
} from 'firebase/firestore';
import type { Expense, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import { moveToTrash } from '@/lib/trash-utils';
import { recordAuditLog } from '@/lib/audit-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const expenseFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Description must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category.'),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')), 
});

type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export default function ExpensesPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'category'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [showFilters, setShowFilters] = useState(false);

  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const userRole = userData?.role;
  const canAdd = userRole === 'Admin' || userRole === 'Contributor' || userRole === 'Global Admin';
  const canEdit = userRole === 'Admin' || userRole === 'Global Admin';
  const canDelete = userRole === 'Admin' || userRole === 'Global Admin';

  const getDate = (date: any): Date => {
    if (!date) return new Date(NaN); 
    if (typeof date.toDate === 'function') {
        return date.toDate();
    }
    if (typeof date === 'object' && date !== null && 'seconds' in date) {
        return new Date(date.seconds * 1000);
    }
    return new Date(date);
  };

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
    },
  });

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/expenses`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: expenses, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/categories`),
      where('type', '==', 'Expense')
    );
  }, [firestore, userData?.organizationId]);

  const { data: categories } = useCollection<Category>(categoriesQuery);

  const filteredAndSortedExpenses = useMemo(() => {
    if (!expenses) return [];
    const salaryRegex = /^(monthly\s)?salary$/i;
    let result = expenses.filter(expense => !salaryRegex.test(expense.category.trim()));
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(t => t.description.toLowerCase().includes(lowerSearch) || t.category.toLowerCase().includes(lowerSearch));
    }
    result.sort((a, b) => {
      if (sortBy === 'date') {
        const dateA = getDate(a.date).getTime();
        const dateB = getDate(b.date).getTime();
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
      } else {
        const valA = a.category.toLowerCase();
        const valB = b.category.toLowerCase();
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      }
    });
    return result;
  }, [expenses, searchTerm, sortBy, sortOrder]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedExpense(null);
    form.reset({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (expense: Expense) => {
    setDialogMode('edit');
    setSelectedExpense(expense);
    const dateStr = getDate(expense.date).toISOString().split('T')[0];
    form.reset({
      amount: expense.amount.toString(),
      date: dateStr,
      description: expense.description,
      category: expense.category,
      proofUrl: expense.proofUrl || '',
    });
    setIsDialogOpen(true);
  };

  const confirmDelete = (expense: Expense) => {
    setDeleteTarget(expense);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!firestore || !userData?.organizationId || !deleteTarget || !user) return;
    
    const path = `organizations/${userData.organizationId}/expenses/${deleteTarget.id}`;
    
    try {
      await moveToTrash(
        firestore, 
        path, 
        'Expense', 
        deleteTarget, 
        user.uid, 
        userData.name || user.email || 'Admin'
      );

      recordAuditLog(firestore, userData.organizationId, {
        userId: user.uid,
        userName: userData.name || user.email || 'Admin',
        action: 'Delete',
        entityType: 'Expense',
        entityId: deleteTarget.id,
        details: `Deleted expense: ${deleteTarget.description} (${formatCurrency(deleteTarget.amount)})`
      });

      toast({ title: 'Moved to Trash' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Could not move item to trash.' });
    } finally {
      setIsDeleteDialogOpen(false);
      setDeleteTarget(null);
    }
  };

  const handleResetFilters = () => {
    setSearchTerm('');
    setSortBy('date');
    setSortOrder('desc');
  };

  const onSubmit = (values: ExpenseFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    const expenseData = {
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: values.category,
      proofUrl: values.proofUrl || '',
      organizationId: userData.organizationId,
      userId: user.uid,
    };
    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/expenses`), expenseData).then((docRef) => {
        recordAuditLog(firestore, userData.organizationId, {
          userId: user.uid,
          userName: userData.name || user.email || 'Admin',
          action: 'Create',
          entityType: 'Expense',
          entityId: docRef.id,
          details: `Added expense: ${values.description} (${formatCurrency(expenseData.amount)})`
        });
        toast({ title: 'Expense added' }); 
        setIsDialogOpen(false); 
      })
      .catch((error) => {
        console.error('Error adding expense:', error);
        toast({ variant: 'destructive', title: 'Error adding expense', description: error.message });
      });
    } else if (selectedExpense) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/expenses`, selectedExpense.id), expenseData).then(() => {
        recordAuditLog(firestore, userData.organizationId, {
          userId: user.uid,
          userName: userData.name || user.email || 'Admin',
          action: 'Update',
          entityType: 'Expense',
          entityId: selectedExpense.id,
          details: `Updated expense: ${values.description} (${formatCurrency(expenseData.amount)})`
        });
        toast({ title: 'Expense updated' }); 
        setIsDialogOpen(false); 
      })
      .catch((error) => {
        console.error('Error updating expense:', error);
        toast({ variant: 'destructive', title: 'Error updating expense', description: error.message });
      });
    }
  };

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader title="Expenses" description="Manage your organization's expenses.">
        {canAdd && <Button onClick={handleOpenAdd}><PlusCircle className="mr-2 h-4 w-4" /> Add Expense</Button>}
      </PageHeader>

      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <CardTitle>Expense Log</CardTitle>
              <div className="flex items-center gap-2">
                 <div className="relative w-full md:w-[300px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
                <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                  <Filter className="mr-2 h-4 w-4" />
                  Filter
                </Button>
              </div>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
              <div className="flex flex-wrap items-end gap-4 pt-4">
                <div className="flex gap-2">
                  <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                    <SelectTrigger className="h-9 w-[130px] text-sm"><SelectValue placeholder="Sort By" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date">Date</SelectItem>
                      <SelectItem value="category">Category</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={sortOrder} onValueChange={(v: any) => setSortOrder(v)}>
                    <SelectTrigger className="h-9 w-[130px] text-sm"><SelectValue placeholder="Order" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">Desc</SelectItem>
                      <SelectItem value="asc">Asc</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button variant="ghost" onClick={handleResetFilters} className="h-9">
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Reset
                </Button>
              </div>
            </div>
          </CardHeader>
        </div>
        <CardContent className="flex-1 p-0 overflow-hidden relative text-sm">
          <div ref={scrollableRef} className="overflow-auto w-full h-full border-t">
            {expenseLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-primary h-8 w-8" /></div> : (
              <Table>
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow>
                    <TableHead className="w-[120px] bg-background">Date</TableHead>
                    <TableHead className="w-[130px] bg-background">Category</TableHead>
                    <TableHead className="bg-background">Description</TableHead>
                    <TableHead className="text-right w-[120px] bg-background">Amount</TableHead>
                    <TableHead className="text-center w-[80px] bg-background">Proof</TableHead>
                    <TableHead className="w-[60px] bg-background"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAndSortedExpenses.map((t) => {
                    const dateObj = getDate(t.date);
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="whitespace-nowrap">{dateObj ? formatDate(dateObj) : 'Invalid Date'}</TableCell>
                        <TableCell className="text-muted-foreground">{t.category}</TableCell>
                        <TableCell className="font-medium">{t.description}</TableCell>
                        <TableCell className="text-right text-destructive font-semibold">{formatCurrency(t.amount)}</TableCell>
                        <TableCell className="text-center">{t.proofUrl && <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => { setViewingExpense(t); setIsProofViewOpen(true); }}><Eye className="h-4 w-4" /></Button>}</TableCell>
                        <TableCell>
                          {(canEdit || canDelete) && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {canEdit && <DropdownMenuItem onClick={() => handleOpenEdit(t)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                                {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(t)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </div>
          <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Expense</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add'
                ? 'Add a new expense to your records.'
                : 'Edit the details of the existing expense.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="amount" render={({ field }) => (
                  <FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="date" render={({ field }) => (
                  <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Description</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="category" render={({ field }) => (
                <FormItem><FormLabel>Category</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl><SelectContent>{categories?.filter(c => (c.status || 'Active') === 'Active' && c.name.trim().toLowerCase() !== 'monthly salary' && c.name.trim().toLowerCase() !== 'salary').map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent></Select></FormItem>
              )} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (
                <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl></FormItem>
              )} />
              <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ProofViewerDialog
        isOpen={isProofViewOpen}
        onOpenChange={setIsProofViewOpen}
        url={viewingExpense?.proofUrl}
      />

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Move to Trash?</AlertDialogTitle>
            <AlertDialogDescription>
              This expense will be moved to the trash bin for 30 days. You can restore it from the System Trash page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Move to Trash</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
