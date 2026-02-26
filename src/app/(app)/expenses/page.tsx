'use client';

import { useState, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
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
  Eye,
  Link as LinkIcon,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  ExternalLink,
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
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Label } from '@/components/ui/label';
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
import type { Expense, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { suggestCategory } from '@/app/actions';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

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

type ProofViewerHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
};

const ProofViewer = forwardRef<ProofViewerHandle, { url: string }>(({ url }, ref) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const isPdf = url.toLowerCase().includes('.pdf');

  useImperativeHandle(ref, () => ({
    zoomIn: () => setScale((s) => Math.min(s + 0.2, 5)),
    zoomOut: () => setScale((s) => Math.max(s - 0.2, 0.5)),
    reset: () => {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    },
  }));

  const handleWheel = (e: React.WheelEvent) => {
    if (isPdf) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale((prev) => Math.min(Math.max(prev + delta, 0.5), 5));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isPdf) return;
    setIsDragging(true);
    setStartPos({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || isPdf) return;
    setOffset({ x: e.clientX - startPos.x, y: e.clientY - startPos.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  if (isPdf) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-muted">
        <embed
          src={url}
          type="application/pdf"
          className="w-full h-full"
        />
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-background/80 px-4 py-2 rounded-full border shadow-sm text-xs text-muted-foreground pointer-events-none">
          If the preview is blocked, use the "New Tab" button below.
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden flex items-center justify-center cursor-move select-none relative bg-muted"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transition: isDragging ? 'none' : 'transform 0.1s ease-out',
        }}
        className="flex items-center justify-center w-full h-full"
      >
        <img
          src={url}
          alt="Proof"
          className="max-w-full max-h-full object-contain pointer-events-none"
          draggable={false}
          onError={(e) => {
            e.currentTarget.src = 'https://placehold.co/600x400?text=Invalid+Image+URL';
          }}
        />
      </div>
    </div>
  );
});

ProofViewer.displayName = 'ProofViewer';

export default function ExpensesPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'category'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [isAddProofOpen, setIsAddProofOpen] = useState(false);
  const [targetTxForProof, setTargetTxForProof] = useState<Expense | null>(null);
  const [proofUrlInput, setProofUrlInput] = useState('');

  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);

  const viewerRef = useRef<ProofViewerHandle>(null);

  const canEdit = userData?.role === 'Admin' || userData?.role === 'Contributor';
  const canDelete = userData?.role === 'Admin';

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

  const { data: expenses, loading: expenseLoading } = useCollection<Expense>(expenseQuery);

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

    let result = [...expenses];

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(t =>
        t.description.toLowerCase().includes(lowerSearch) ||
        t.category.toLowerCase().includes(lowerSearch)
      );
    }

    result.sort((a, b) => {
      if (sortBy === 'date') {
        const dateA = (a.date as any).toDate ? (a.date as any).toDate().getTime() : new Date(a.date).getTime();
        const dateB = (b.date as any).toDate ? (b.date as any).toDate().getTime() : new Date(b.date).getTime();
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
    const dateStr = (expense.date as any).toDate 
      ? (expense.date as any).toDate().toISOString().split('T')[0]
      : new Date(expense.date).toISOString().split('T')[0];
    
    form.reset({
      amount: expense.amount.toString(),
      date: dateStr,
      description: expense.description,
      category: expense.category,
      proofUrl: expense.proofUrl || '',
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (expenseId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/expenses`, expenseId);
    
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Expense deleted' });
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        }));
      });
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
      addDoc(collection(firestore, `organizations/${userData.organizationId}/expenses`), expenseData)
        .then(() => {
          toast({ title: 'Expense added' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: `organizations/${userData.organizationId}/expenses`,
            operation: 'create',
            requestResourceData: expenseData,
          }));
        });
    } else if (selectedExpense) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/expenses`, selectedExpense.id);
      updateDoc(docRef, expenseData)
        .then(() => {
          toast({ title: 'Expense updated' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: expenseData,
          }));
        });
    }
  };

  const handleAiSuggest = async () => {
    const description = form.getValues('description');
    if (!description || !categories || categories.length === 0) return;
    setIsAiLoading(true);
    const result = await suggestCategory({
      description,
      transactionType: 'expense',
      availableCategories: categories.map(c => c.name),
    });
    setIsAiLoading(false);
    if (result.success && result.data) {
      form.setValue('category', result.data.suggestedCategory);
    }
  };

  const openAddProof = (tx: Expense) => {
    setTargetTxForProof(tx);
    setProofUrlInput(tx.proofUrl || '');
    setIsAddProofOpen(true);
  };

  const saveProofUrl = () => {
    if (!firestore || !userData?.organizationId || !targetTxForProof) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/expenses`, targetTxForProof.id);
    updateDoc(docRef, { proofUrl: proofUrlInput })
      .then(() => {
        toast({ title: 'Proof saved' });
        setIsAddProofOpen(false);
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'update',
          requestResourceData: { proofUrl: proofUrlInput },
        }));
      });
  };

  const viewProof = (tx: Expense) => {
    setViewingExpense(tx);
    setIsProofViewOpen(true);
  };

  const handleDeleteProof = () => {
    if (!firestore || !userData?.organizationId || !viewingExpense) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/expenses`, viewingExpense.id);
    updateDoc(docRef, { proofUrl: '' })
      .then(() => {
        toast({ title: 'Proof deleted' });
        setIsProofViewOpen(false);
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'update',
          requestResourceData: { proofUrl: '' },
        }));
      });
  };

  return (
    <>
      <PageHeader title="Expenses" description="Manage your organization's expenses.">
        {canEdit && (
          <Button onClick={handleOpenAdd}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Expense
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4 items-end justify-between">
            <CardTitle>Expense Log</CardTitle>
            <div className="flex flex-col md:flex-row gap-4 items-end w-full md:w-auto">
              <div className="relative w-full md:w-[250px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
              </div>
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
            </div>
          </div>
        </CardHeader>
        <CardContent className="text-sm">
          {expenseLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[120px]">Date</TableHead>
                  <TableHead className="w-[130px]">Category</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right w-[120px]">Amount</TableHead>
                  <TableHead className="text-center w-[80px]">Proof</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAndSortedExpenses.map((t) => {
                  const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-sm">{formatDate(dateObj)}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{t.category}</TableCell>
                      <TableCell className="text-sm font-medium">{t.description}</TableCell>
                      <TableCell className="text-right text-sm text-destructive font-semibold">{formatCurrency(t.amount)}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          {t.proofUrl ? (
                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => viewProof(t)}><Eye className="h-4 w-4" /></Button>
                          ) : (
                            canEdit && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openAddProof(t)}><LinkIcon className="h-4 w-4" /></Button>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {(canEdit || canDelete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEdit && <DropdownMenuItem onClick={() => handleOpenEdit(t)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                              {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(t.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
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
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add Expense' : 'Edit Expense'}</DialogTitle></DialogHeader>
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
                <FormItem>
                  <FormLabel className="flex justify-between items-center">Category <Button type="button" variant="ghost" size="sm" onClick={handleAiSuggest} disabled={isAiLoading}><Sparkles className="h-3 w-3 mr-1" /> AI Suggest</Button></FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl>
                    <SelectContent>{categories?.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
                  </Select>
                </FormItem>
              )} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (
                <FormItem>
                  <FormLabel>Proof URL (Optional)</FormLabel>
                  <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                  <FormDescription>Link to an image or PDF of the transaction proof.</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter><Button type="submit">{dialogMode === 'add' ? 'Add' : 'Save'}</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddProofOpen} onOpenChange={setIsAddProofOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Proof Link</DialogTitle></DialogHeader>
          <div className="py-4"><Label className="text-sm">URL</Label><Input className="text-sm" value={proofUrlInput} onChange={(e) => setProofUrlInput(e.target.value)} /></div>
          <DialogFooter><Button onClick={saveProofUrl}>Save</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[90vw] max-h-[90vh] w-full h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
            <DialogTitle className="text-lg font-semibold">View Proof</DialogTitle>
          </DialogHeader>
          <div className="flex-1 relative overflow-hidden bg-muted">
            {viewingExpense?.proofUrl && <ProofViewer ref={viewerRef} url={viewingExpense.proofUrl} />}
          </div>
          <div className="p-4 border-t flex justify-between bg-background">
            <div className="flex gap-2">
              {!viewingExpense?.proofUrl?.toLowerCase().includes('.pdf') && (
                <>
                  <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.zoomIn()}><ZoomIn className="h-4 w-4" /></Button>
                  <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.zoomOut()}><ZoomOut className="h-4 w-4" /></Button>
                  <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.reset()}><RotateCcw className="h-4 w-4" /></Button>
                </>
              )}
              {canEdit && (
                <Button variant="destructive" size="icon" onClick={handleDeleteProof}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              {viewingExpense?.proofUrl && (
                <Button variant="outline" onClick={() => window.open(viewingExpense.proofUrl, '_blank')}>
                  <ExternalLink className="mr-2 h-4 w-4" /> New Tab
                </Button>
              )}
              <Button onClick={() => setIsProofViewOpen(false)}>Close</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
