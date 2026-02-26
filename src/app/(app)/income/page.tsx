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
import type { Income, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { suggestCategory } from '@/app/actions';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const incomeFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Description must be at least 2 characters.'),
  category: z.string().min(1, 'Please select a category.'),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
});

type IncomeFormValues = z.infer<typeof incomeFormSchema>;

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
    const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
    return (
      <div className="w-full h-full bg-muted">
        <iframe src={viewerUrl} className="w-full h-full border-none" title="Income Proof PDF" />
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
        <img src={url} alt="Proof" className="max-w-full max-h-full object-contain pointer-events-none" draggable={false} />
      </div>
    </div>
  );
});

ProofViewer.displayName = 'ProofViewer';

export default function IncomePage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedIncome, setSelectedIncome] = useState<Income | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'category'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingIncome, setViewingIncome] = useState<Income | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const viewerRef = useRef<ProofViewerHandle>(null);

  const canEdit = userData?.role === 'Admin' || userData?.role === 'Contributor';
  const canDelete = userData?.role === 'Admin';

  const form = useForm<IncomeFormValues>({
    resolver: zodResolver(incomeFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
    },
  });

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: incomeList, loading: incomeLoading } = useCollection<Income>(incomeQuery);

  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/categories`),
      where('type', '==', 'Income')
    );
  }, [firestore, userData?.organizationId]);

  const { data: categories } = useCollection<Category>(categoriesQuery);

  const filteredAndSortedIncome = useMemo(() => {
    if (!incomeList) return [];

    // Filter out monthly donations (those with donorId)
    let result = incomeList.filter(t => !t.donorId);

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
  }, [incomeList, searchTerm, sortBy, sortOrder]);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedIncome(null);
    form.reset({
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      category: '',
      proofUrl: '',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (income: Income) => {
    setDialogMode('edit');
    setSelectedIncome(income);
    const dateStr = (income.date as any).toDate 
      ? (income.date as any).toDate().toISOString().split('T')[0]
      : new Date(income.date).toISOString().split('T')[0];
    
    form.reset({
      amount: income.amount.toString(),
      date: dateStr,
      description: income.description,
      category: income.category,
      proofUrl: income.proofUrl || '',
    });
    setIsDialogOpen(true);
  };

  const confirmDelete = (id: string) => {
    setDeleteTargetId(id);
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteTargetId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/income`, deleteTargetId);
    deleteDoc(docRef)
      .then(() => toast({ title: 'Income deleted' }))
      .catch((err) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: docRef.path, operation: 'delete' })));
    setIsDeleteDialogOpen(false);
  };

  const onSubmit = (values: IncomeFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const incomeData = {
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: values.category,
      proofUrl: values.proofUrl || '',
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/income`), incomeData)
        .then(() => {
          toast({ title: 'Income added' });
          setIsDialogOpen(false);
        });
    } else if (selectedIncome) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/income`, selectedIncome.id), incomeData)
        .then(() => {
          toast({ title: 'Income updated' });
          setIsDialogOpen(false);
        });
    }
  };

  return (
    <>
      <PageHeader title="Income" description="Manage your organization's income. Monthly donations are managed in the Donations page.">
        {canEdit && (
          <Button onClick={handleOpenAdd}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Income
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4 items-end justify-between">
            <CardTitle>Income Log</CardTitle>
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
          {incomeLoading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader><TableRow><TableHead className="w-[120px]">Date</TableHead><TableHead className="w-[130px]">Category</TableHead><TableHead>Description</TableHead><TableHead className="text-right w-[120px]">Amount</TableHead><TableHead className="text-center w-[80px]">Proof</TableHead><TableHead className="w-[60px]"></TableHead></TableRow></TableHeader>
              <TableBody>
                {filteredAndSortedIncome.map((t) => {
                  const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                  return (
                    <TableRow key={t.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(dateObj)}</TableCell>
                      <TableCell className="text-muted-foreground">{t.category}</TableCell>
                      <TableCell className="font-medium">{t.description}</TableCell>
                      <TableCell className="text-right text-primary font-semibold">{formatCurrency(t.amount)}</TableCell>
                      <TableCell className="text-center">
                        {t.proofUrl && <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => { setViewingIncome(t); setIsProofViewOpen(true); }}><Eye className="h-4 w-4" /></Button>}
                      </TableCell>
                      <TableCell>
                        {(canEdit || canDelete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEdit && <DropdownMenuItem onClick={() => handleOpenEdit(t)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                              {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(t.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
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
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Income</DialogTitle></DialogHeader>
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
                  <FormLabel>Category</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}>
                    <FormControl><SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger></FormControl>
                    <SelectContent>{categories?.map(c => <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>)}</SelectContent>
                  </Select>
                </FormItem>
              )} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => (
                <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-[95vh] p-0 flex flex-col">
          <DialogHeader className="p-4 border-b"><DialogTitle>View Proof</DialogTitle></DialogHeader>
          <div className="flex-1 overflow-hidden bg-muted">
            {viewingIncome?.proofUrl && <ProofViewer ref={viewerRef} url={viewingIncome.proofUrl} />}
          </div>
          <div className="p-4 border-t flex justify-between bg-background">
            <Button variant="outline" onClick={() => window.open(viewingIncome?.proofUrl, '_blank')}><ExternalLink className="mr-2 h-4 w-4" /> New Tab</Button>
            <Button onClick={() => setIsProofViewOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Confirm Deletion</AlertDialogTitle><AlertDialogDescription>This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
