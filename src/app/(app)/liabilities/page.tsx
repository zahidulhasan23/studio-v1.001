'use client';

import { useState, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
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
  Loader2,
  Trash2,
  Pencil,
  Eye,
  Link as LinkIcon,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  CreditCard,
  Calendar as CalendarIcon,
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  orderBy,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  increment,
} from 'firebase/firestore';
import type { Liability, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const liabilityFormSchema = z.object({
  personOrOrganizationName: z.string().min(2, 'Name must be at least 2 characters.'),
  originalAmount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  dueDate: z.string().optional().or(z.literal('')),
  description: z.string().min(2, 'Description must be at least 2 characters.'),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
});

type LiabilityFormValues = z.infer<typeof liabilityFormSchema>;

type ProofViewerHandle = { zoomIn: () => void; zoomOut: () => void; reset: () => void; };

const ProofViewer = forwardRef<ProofViewerHandle, { url: string }>(({ url }, ref) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const isPdf = url.toLowerCase().includes('.pdf');

  useImperativeHandle(ref, () => ({ zoomIn: () => setScale(s => Math.min(s + 0.2, 5)), zoomOut: () => setScale(s => Math.max(s - 0.2, 0.5)), reset: () => { setScale(1); setOffset({ x: 0, y: 0 }); } }));

  const handleMouseDown = (e: React.MouseEvent) => { if (isPdf) return; setIsDragging(true); setStartPos({ x: e.clientX - offset.x, y: e.clientY - offset.y }); };
  const handleMouseMove = (e: React.MouseEvent) => { if (!isDragging || isPdf) return; setOffset({ x: e.clientX - startPos.x, y: e.clientY - startPos.y }); };
  const handleMouseUp = () => setIsDragging(false);

  if (isPdf) {
    const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
    return <div className="w-full h-full bg-muted"><iframe src={viewerUrl} className="w-full h-full border-none" title="Liability Proof PDF" /></div>;
  }

  return (
    <div ref={containerRef} className="w-full h-full overflow-hidden flex items-center justify-center cursor-move select-none relative bg-muted" onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp} onMouseLeave={handleMouseUp}>
      <div style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`, transition: isDragging ? 'none' : 'transform 0.1s ease-out' }} className="flex items-center justify-center w-full h-full">
        <img src={url} alt="Proof" className="max-w-full max-h-full object-contain pointer-events-none" draggable={false} />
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
  const [selectedLiability, setSelectedLiability] = useState<Liability | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'name'>('date');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingLiability, setViewingLiability] = useState<Liability | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const viewerRef = useRef<ProofViewerHandle>(null);
  const canEdit = userData?.role === 'Admin' || userData?.role === 'Contributor';
  const canDelete = userData?.role === 'Admin';

  const form = useForm<LiabilityFormValues>({ resolver: zodResolver(liabilityFormSchema), defaultValues: { personOrOrganizationName: '', originalAmount: '', date: new Date().toISOString().split('T')[0], dueDate: '', description: '', proofUrl: '' } });

  const liabilitiesQuery = useMemoFirebase(() => { if (!firestore || !userData?.organizationId) return null; return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`), orderBy('date', 'desc')); }, [firestore, userData?.organizationId]);
  const { data: liabilities, loading: liabilitiesLoading } = useCollection<Liability>(liabilitiesQuery);
  const bankAccountsQuery = useMemoFirebase(() => { if (!firestore || !userData?.organizationId) return null; return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`)); }, [firestore, userData?.organizationId]);
  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const filteredAndSortedLiabilities = useMemo(() => {
    if (!liabilities) return [];
    let result = [...liabilities];
    if (searchTerm) { const lowerSearch = searchTerm.toLowerCase(); result = result.filter(l => l.description.toLowerCase().includes(lowerSearch) || l.personOrOrganizationName.toLowerCase().includes(lowerSearch)); }
    result.sort((a, b) => {
      if (sortBy === 'date') {
        const dateA = (a.date as any).toDate ? (a.date as any).toDate().getTime() : new Date(a.date).getTime();
        const dateB = (b.date as any).toDate ? (b.date as any).toDate().getTime() : new Date(b.date).getTime();
        return sortOrder === 'desc' ? dateB - dateA : dateA - dateB;
      } else {
        const valA = a.personOrOrganizationName.toLowerCase();
        const valB = b.personOrOrganizationName.toLowerCase();
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      }
    });
    return result;
  }, [liabilities, searchTerm, sortBy, sortOrder]);

  const confirmDelete = (id: string) => { setDeleteTargetId(id); setIsDeleteDialogOpen(true); };
  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteTargetId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, deleteTargetId);
    deleteDoc(docRef).then(() => toast({ title: 'Liability deleted' }));
    setIsDeleteDialogOpen(false);
  };

  const onSubmit = (values: LiabilityFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    const liabilityData: any = { personOrOrganizationName: values.personOrOrganizationName, originalAmount: Number(values.originalAmount), currentBalance: dialogMode === 'add' ? Number(values.originalAmount) : (selectedLiability?.currentBalance || Number(values.originalAmount)), date: Timestamp.fromDate(new Date(values.date)), description: values.description, proofUrl: values.proofUrl || '', organizationId: userData.organizationId, userId: user.uid };
    if (values.dueDate) liabilityData.dueDate = Timestamp.fromDate(new Date(values.dueDate));
    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/liabilities`), liabilityData).then(() => {
        const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
        if (cashAccount) updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), { currentBalance: increment(Number(values.originalAmount)) });
        toast({ title: 'Liability recorded' }); setIsDialogOpen(false);
      });
    } else if (selectedLiability) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/liabilities`, selectedLiability.id), liabilityData).then(() => { toast({ title: 'Liability updated' }); setIsDialogOpen(false); });
    }
  };

  return (
    <>
      <PageHeader title="Liabilities" description="Manage your organization's debts.">{canEdit && <Button onClick={() => { setDialogMode('add'); setSelectedLiability(null); form.reset({ personOrOrganizationName: '', originalAmount: '', date: new Date().toISOString().split('T')[0], dueDate: '', description: '', proofUrl: '' }); setIsDialogOpen(true); }}><PlusCircle className="mr-2 h-4 w-4" /> Add Liability</Button>}</PageHeader>
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4 items-end justify-between">
            <CardTitle>Debt Log</CardTitle>
            <div className="flex flex-col md:flex-row gap-4 items-end w-full md:w-auto">
              <div className="relative w-full md:w-[250px]"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div>
              <div className="flex gap-2 w-full md:w-auto">
                <div className="w-full md:w-[130px]"><Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Sort By</Label><Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}><SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Sort" /></SelectTrigger><SelectContent><SelectItem value="date">Date</SelectItem><SelectItem value="name">Name</SelectItem></SelectContent></Select></div>
                <div className="w-full md:w-[130px]"><Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Order</Label><Select value={sortOrder} onValueChange={(v: any) => setSortOrder(v)}><SelectTrigger className="h-9 text-sm"><SelectValue placeholder="Order" /></SelectTrigger><SelectContent><SelectItem value="desc">Desc</SelectItem><SelectItem value="asc">Asc</SelectItem></SelectContent></Select></div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="text-sm">
          {liabilitiesLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div> : (
            <Table>
              <TableHeader><TableRow><TableHead className="w-[110px]">Date</TableHead><TableHead className="w-[150px]">Lender</TableHead><TableHead>Description</TableHead><TableHead className="w-[110px]">Due Date</TableHead><TableHead className="text-right w-[110px]">Original</TableHead><TableHead className="text-right w-[110px]">Balance</TableHead><TableHead className="text-center w-[60px]">Proof</TableHead><TableHead className="w-[100px]"></TableHead><TableHead className="w-[50px]"></TableHead></TableRow></TableHeader>
              <TableBody>
                {filteredAndSortedLiabilities.map((l) => {
                  const dateObj = (l.date as any).toDate ? (l.date as any).toDate() : new Date(l.date);
                  let dDate = '-'; if (l.dueDate) dDate = formatDate((l.dueDate as any).toDate ? (l.dueDate as any).toDate() : new Date(l.dueDate));
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(dateObj)}</TableCell>
                      <TableCell className="font-medium">{l.personOrOrganizationName}</TableCell>
                      <TableCell className="text-muted-foreground">{l.description}</TableCell>
                      <TableCell className="whitespace-nowrap">{dDate}</TableCell>
                      <TableCell className="text-right">{formatCurrency(l.originalAmount)}</TableCell>
                      <TableCell className="text-right font-semibold text-destructive">{formatCurrency(l.currentBalance)}</TableCell>
                      <TableCell className="text-center">{l.proofUrl && <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => { setViewingLiability(l); setIsProofViewOpen(true); }}><Eye className="h-3.5 w-3.5" /></Button>}</TableCell>
                      <TableCell><Button variant="outline" size="sm" asChild className="h-7 text-[10px]"><Link href={`/liabilities/${l.id}/payments`}><CreditCard className="mr-1 h-3 w-3" /> Payments</Link></Button></TableCell>
                      <TableCell>
                        {(canEdit || canDelete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEdit && <DropdownMenuItem onClick={() => { setDialogMode('edit'); setSelectedLiability(l); const dStr = (l.date as any).toDate ? (l.date as any).toDate().toISOString().split('T')[0] : new Date(l.date).toISOString().split('T')[0]; let duStr = ''; if (l.dueDate) duStr = (l.dueDate as any).toDate ? (l.dueDate as any).toDate().toISOString().split('T')[0] : new Date(l.dueDate).toISOString().split('T')[0]; form.reset({ personOrOrganizationName: l.personOrOrganizationName, originalAmount: l.originalAmount.toString(), date: dStr, dueDate: duStr, description: l.description, proofUrl: l.proofUrl || '' }); setIsDialogOpen(true); }}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                              {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(l.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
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
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Liability</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="personOrOrganizationName" render={({ field }) => ( <FormItem><FormLabel>Lender Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="originalAmount" render={({ field }) => ( <FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField control={form.control} name="date" render={({ field }) => ( <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
              </div>
              <FormField control={form.control} name="dueDate" render={({ field }) => ( <FormItem><FormLabel>Due Date (Opt)</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
              <FormField control={form.control} name="description" render={({ field }) => ( <FormItem><FormLabel>Description</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <FormField control={form.control} name="proofUrl" render={({ field }) => ( <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-[95vh] p-0 flex flex-col">
          <DialogHeader className="p-4 border-b"><DialogTitle>View Proof</DialogTitle></DialogHeader>
          <div className="flex-1 overflow-hidden bg-muted">{viewingLiability?.proofUrl && <ProofViewer ref={viewerRef} url={viewingLiability.proofUrl} />}</div>
          <div className="p-4 border-t flex justify-between bg-background">
            <Button variant="outline" onClick={() => window.open(viewingLiability?.proofUrl, '_blank')}><ExternalLink className="mr-2 h-4 w-4" /> New Tab</Button>
            <Button onClick={() => setIsProofViewOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Confirm Deletion</AlertDialogTitle><AlertDialogDescription>This will permanently delete this debt record.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
