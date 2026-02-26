
'use client';

import { useState } from 'react';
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
  Sparkles,
  Loader2,
  Trash2,
  Pencil,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  where,
  orderBy,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
} from 'firebase/firestore';
import type { Transaction, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { suggestCategory } from '@/app/actions';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const incomeFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Description must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category.'),
});

type IncomeFormValues = z.infer<typeof incomeFormSchema>;

export default function IncomePage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
  const canAddEdit = isGlobalAdmin || (userData?.role === 'Admin' || userData?.role === 'Contributor');
  const canDelete = isGlobalAdmin || (userData?.role === 'Admin');

  const form = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
    },
  });

  // Fetch Income Transactions
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/transactions`),
      where('type', '==', 'Income'),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: transactions, loading: transactionsLoading } = useCollection<Transaction>(transactionsQuery);

  // Fetch Income Categories
  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/categories`),
      where('type', '==', 'Income')
    );
  }, [firestore, userData?.organizationId]);

  const { data: categories } = useCollection<Category>(categoriesQuery);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedTransaction(null);
    form.reset({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (transaction: Transaction) => {
    setDialogMode('edit');
    setSelectedTransaction(transaction);
    const dateStr = (transaction.date as any).toDate 
      ? (transaction.date as any).toDate().toISOString().split('T')[0]
      : new Date(transaction.date).toISOString().split('T')[0];
    
    form.reset({
      amount: transaction.amount.toString(),
      date: dateStr,
      description: transaction.description,
      category: transaction.category,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (transactionId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/transactions`, transactionId);
    
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Income deleted', description: 'The entry has been removed.' });
      })
      .catch((err) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const onSubmit = (values: IncomeFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const transactionData = {
      type: 'Income' as const,
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: values.category,
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/transactions`), transactionData)
        .then(() => {
          toast({ title: 'Income added', description: 'Successfully recorded your income.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: `organizations/${userData.organizationId}/transactions`,
            operation: 'create',
            requestResourceData: transactionData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    } else if (selectedTransaction) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/transactions`, selectedTransaction.id);
      updateDoc(docRef, transactionData)
        .then(() => {
          toast({ title: 'Income updated', description: 'Changes have been saved.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: transactionData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    }
  };

  const handleAiSuggest = async () => {
    const description = form.getValues('description');
    if (!description || !categories || categories.length === 0) {
      toast({
        variant: 'destructive',
        title: 'Need more info',
        description: 'Please enter a description and ensure you have income categories defined.',
      });
      return;
    }

    setIsAiLoading(true);
    const categoryNames = categories.map((c) => c.name);
    
    const result = await suggestCategory({
      description,
      transactionType: 'income',
      availableCategories: categoryNames,
    });

    setIsAiLoading(false);

    if (result.success && result.data) {
      form.setValue('category', result.data.suggestedCategory);
      toast({
        title: 'AI Suggestion Applied',
        description: `Suggested category: ${result.data.suggestedCategory}`,
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'AI Suggestion Failed',
        description: 'Could not get a suggestion at this time.',
      });
    }
  };

  return (
    <>
      <PageHeader
        title="Income"
        description="Manage and track your organization's income sources."
      >
        {canAddEdit && (
          <Button onClick={handleOpenAdd}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Add Income
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>Income Log</CardTitle>
        </CardHeader>
        <CardContent>
          {transactionsLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !transactions || transactions.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">
              No income recorded yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((t) => {
                  const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                  return (
                    <TableRow key={t.id}>
                      <TableCell>{formatDate(dateObj)}</TableCell>
                      <TableCell className="font-medium">{t.description}</TableCell>
                      <TableCell>{t.category}</TableCell>
                      <TableCell className="text-right text-primary font-semibold">
                        {formatCurrency(t.amount)}
                      </TableCell>
                      <TableCell>
                        {(canAddEdit || canDelete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuLabel>Actions</DropdownMenuLabel>
                              {canAddEdit && (
                                <DropdownMenuItem onClick={() => handleOpenEdit(t)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
                              )}
                              {canDelete && (
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => handleDelete(t.id)}
                                >
                                  <Trash2 className="mr-2 h-4 w-4" /> Delete
                                </DropdownMenuItem>
                              )}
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
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'add' ? 'Add Income' : 'Edit Income Entry'}
            </DialogTitle>
            <DialogDescription>
              Record the details of the income transaction.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount (৳)</FormLabel>
                      <FormControl>
                        <Input placeholder="0.00" type="number" step="0.01" {...field} />
                      </FormControl>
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
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Monthly donation from donor X" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center justify-between">
                      Category
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 text-[10px] text-primary hover:text-primary"
                        onClick={handleAiSuggest}
                        disabled={isAiLoading}
                      >
                        {isAiLoading ? (
                          <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        ) : (
                          <Sparkles className="mr-1 h-3 w-3" />
                        )}
                        AI Suggest
                      </Button>
                    </FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a category" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories?.map((cat) => (
                          <SelectItem key={cat.id} value={cat.name}>
                            {cat.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  {dialogMode === 'add' ? 'Add Income' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
