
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
import type { Transaction, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { suggestCategory } from '@/app/actions';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const liabilityFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Description must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category.'),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
});

type LiabilityFormValues = z.infer<typeof liabilityFormSchema>;

type ProofViewerHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
};

/**
 * Interactive Proof Viewer with Zoom and Pan
 */
const ProofViewer = forwardRef<ProofViewerHandle, { url: string }>(({ url }, ref) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const [touchDist, setTouchDist] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    zoomIn: () => setScale((s) => Math.min(s + 0.2, 5)),
    zoomOut: () => setScale((s) => Math.max(s - 0.2, 0.5)),
    reset: () => {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    },
  }));

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale((prev) => Math.min(Math.max(prev + delta, 0.5), 5));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setStartPos({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setOffset({ x: e.clientX - startPos.x, y: e.clientY - startPos.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsDragging(true);
      setStartPos({ x: e.touches[0].clientX - offset.x, y: e.touches[0].clientY - offset.y });
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      setTouchDist(dist);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && isDragging) {
      setOffset({ x: e.touches[0].clientX - startPos.x, y: e.touches[0].clientY - startPos.y });
    } else if (e.touches.length === 2) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      if (touchDist > 0) {
        const delta = (dist - touchDist) / 100;
        setScale((prev) => Math.min(Math.max(prev + delta, 0.5), 5));
      }
      setTouchDist(dist);
    }
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden flex items-center justify-center cursor-move select-none relative bg-muted"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={() => {
        setIsDragging(false);
        setTouchDist(0);
      }}
    >
      <div
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transition: isDragging ? 'none' : 'transform 0.1s ease-out',
        }}
        className="flex items-center justify-center"
      >
        <img
          src={url}
          alt="Proof"
          className="max-w-none pointer-events-none"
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

export default function LiabilitiesPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Filter and Search States
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'category'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // States for Proof handling
  const [isAddProofOpen, setIsAddProofOpen] = useState(false);
  const [targetTxForProof, setTargetTxForProof] = useState<Transaction | null>(null);
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingProofUrl, setViewingProofUrl] = useState('');

  const viewerRef = useRef<ProofViewerHandle>(null);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
  const canAddEdit = isGlobalAdmin || (userData?.role === 'Admin' || userData?.role === 'Contributor');
  const canDelete = isGlobalAdmin || (userData?.role === 'Admin');

  const form = useForm<LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
    },
  });

  // Fetch Liability Transactions
  const transactionsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/transactions`),
      where('type', '==', 'Liability'),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: transactions, loading: transactionsLoading } = useCollection<Transaction>(transactionsQuery);

  // Fetch Liability Categories
  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/categories`),
      where('type', '==', 'Liability')
    );
  }, [firestore, userData?.organizationId]);

  const { data: categories } = useCollection<Category>(categoriesQuery);

  // Client-side filtering and sorting
  const filteredAndSortedTransactions = useMemo(() => {
    if (!transactions) return [];

    let result = [...transactions];

    // Search filter
    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(t =>
        t.description.toLowerCase().includes(lowerSearch) ||
        t.category.toLowerCase().includes(lowerSearch)
      );
    }

    // Sort logic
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
  }, [transactions, searchTerm, sortBy, sortOrder]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedTransaction(null);
    form.reset({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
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
      proofUrl: transaction.proofUrl || '',
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (transactionId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/transactions`, transactionId);
    
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Liability deleted', description: 'The entry has been removed.' });
      })
      .catch((err) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const onSubmit = (values: LiabilityFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const transactionData = {
      type: 'Liability' as const,
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: values.category,
      proofUrl: values.proofUrl || '',
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/transactions`), transactionData)
        .then(() => {
          toast({ title: 'Liability added', description: 'Successfully recorded your liability.' });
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
          toast({ title: 'Liability updated', description: 'Changes have been saved.' });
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
        description: 'Please enter a description and ensure you have liability categories defined.',
      });
      return;
    }

    setIsAiLoading(true);
    const categoryNames = categories.map((c) => c.name);
    
    const result = await suggestCategory({
      description,
      transactionType: 'liability',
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

  // Proof Handlers
  const openAddProof = (tx: Transaction) => {
    setTargetTxForProof(tx);
    setProofUrlInput(tx.proofUrl || '');
    setIsAddProofOpen(true);
  };

  const saveProofUrl = () => {
    if (!firestore || !userData?.organizationId || !targetTxForProof) return;
    
    const docRef = doc(firestore, `organizations/${userData.organizationId}/transactions`, targetTxForProof.id);
    updateDoc(docRef, { proofUrl: proofUrlInput })
      .then(() => {
        toast({ title: 'Proof updated', description: 'The proof link has been saved.' });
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

  const viewProof = (url: string) => {
    setViewingProofUrl(url);
    setIsProofViewOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Liabilities"
        description="Manage and track your organization's liabilities and debts."
      >
        {canAddEdit && (
          <Button onClick={handleOpenAdd}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Add Liability
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4 items-end justify-between">
            <CardTitle>Liability Log</CardTitle>
            <div className="flex flex-col md:flex-row gap-4 items-end w-full md:w-auto">
              <div className="relative w-full md:w-[250px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search liabilities..." 
                  className="pl-9 h-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex gap-2 w-full md:w-auto">
                <div className="w-full md:w-[130px]">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Sort By</Label>
                  <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Sort By" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date">Date</SelectItem>
                      <SelectItem value="category">Category</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-full md:w-[130px]">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Order</Label>
                  <Select value={sortOrder} onValueChange={(v: any) => setSortOrder(v)}>
                    <SelectTrigger className="h-9">
                      <SelectValue placeholder="Order" />
                    </SelectTrigger>
                    <SelectContent>
                      {sortBy === 'date' ? (
                        <>
                          <SelectItem value="desc">Latest First</SelectItem>
                          <SelectItem value="asc">Oldest First</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="asc">A to Z</SelectItem>
                          <SelectItem value="desc">Z to A</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {transactionsLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !transactions || transactions.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">
              No liabilities recorded yet.
            </p>
          ) : filteredAndSortedTransactions.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">
              No results found for your search.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">Date</TableHead>
                  <TableHead className="w-[120px]">Category</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right w-[120px]">Amount</TableHead>
                  <TableHead className="text-center w-[80px]">Proof</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAndSortedTransactions.map((t) => {
                  const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap text-xs">{formatDate(dateObj)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{t.category}</TableCell>
                      <TableCell className="font-medium">{t.description}</TableCell>
                      <TableCell className="text-right text-destructive font-semibold">
                        {formatCurrency(t.amount)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          {t.proofUrl ? (
                            <Button 
                              variant="outline" 
                              size="icon" 
                              className="h-8 w-8"
                              onClick={() => viewProof(t.proofUrl!)}
                              title="View Proof"
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          ) : (
                            canAddEdit && (
                              <Button 
                                variant="ghost" 
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => openAddProof(t)}
                                title="Add Proof"
                              >
                                <LinkIcon className="h-4 w-4" />
                              </Button>
                            )
                          )}
                        </div>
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

      {/* Add/Edit Liability Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'add' ? 'Add Liability' : 'Edit Liability Entry'}
            </DialogTitle>
            <DialogDescription>
              Record the details of the liability or debt.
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
                      <Input placeholder="e.g. Loan from bank" {...field} />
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
              <FormField
                control={form.control}
                name="proofUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Proof URL (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="https://..." {...field} />
                    </FormControl>
                    <FormDescription>Link to a document or image.</FormDescription>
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
                  {dialogMode === 'add' ? 'Add Liability' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Add Proof Dialog */}
      <Dialog open={isAddProofOpen} onOpenChange={setIsAddProofOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Proof Link</DialogTitle>
            <DialogDescription>
              Enter the URL for the proof document or image.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Proof URL</Label>
              <Input
                placeholder="https://example.com/proof.jpg"
                value={proofUrlInput}
                onChange={(e) => setProofUrlInput(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddProofOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveProofUrl}>
              Save Proof
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Proof Dialog */}
      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-full flex flex-col p-0 overflow-hidden sm:max-w-5xl">
          <DialogHeader className="p-4 border-b">
            <DialogTitle>View Proof</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden relative">
            <ProofViewer ref={viewerRef} url={viewingProofUrl} />
          </div>
          <DialogFooter className="p-4 border-t flex flex-row justify-between items-center bg-background sm:justify-between">
            <div className="flex gap-2">
              <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.zoomIn()} title="Zoom In">
                <ZoomIn className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.zoomOut()} title="Zoom Out">
                <ZoomOut className="h-4 w-4" />
              </Button>
              <Button size="icon" variant="secondary" onClick={() => viewerRef.current?.reset()} title="Reset View">
                <RotateCcw className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-row justify-end gap-2">
              <Button variant="outline" asChild>
                <a href={viewingProofUrl} target="_blank" rel="noopener noreferrer">
                  <LinkIcon className="mr-2 h-4 w-4" />
                  Open Original
                </a>
              </Button>
              <Button onClick={() => setIsProofViewOpen(false)}>Close</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
