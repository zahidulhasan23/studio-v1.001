'use client';

import { useState, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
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
        <iframe
          src={viewerUrl}
          className="w-full h-full border-none"
          title="Liability Proof PDF"
        />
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

  const [isAddProofOpen, setIsAddProofOpen] = useState(false);
  const [targetTxForProof, setTargetTxForProof] = useState<Liability | null>(null);
  const [proofUrlInput, setProofUrlInput] = useState('');

  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [viewingLiability, setViewingLiability] = useState<Liability | null>(null);

  const viewerRef = useRef<ProofViewerHandle>(null);

  const canEdit = userData?.role === 'Admin' || userData?.role === 'Contributor';
  const canDelete = userData?.role === 'Admin';

  const form = useForm<LiabilityFormValues>({
    resolver: zodResolver(liabilityFormSchema),
    defaultValues: {
      personOrOrganizationName: '',
      originalAmount: '',
      date: new Date().toISOString().split('T')[0],
      dueDate: '',
      description: '',
      proofUrl: '',
    },
  });

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/liabilities`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: liabilities, loading: liabilitiesLoading } = useCollection<Liability>(liabilitiesQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const filteredAndSortedLiabilities = useMemo(() => {
    if (!liabilities) return [];

    let result = [...liabilities];

    if (searchTerm) {
      const lowerSearch = searchTerm.toLowerCase();
      result = result.filter(l =>
        l.description.toLowerCase().includes(lowerSearch) ||
        l.personOrOrganizationName.toLowerCase().includes(lowerSearch)
      );
    }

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

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedLiability(null);
    form.reset({
      personOrOrganizationName: '',
      originalAmount: '',
      date: new Date().toISOString().split('T')[0],
      dueDate: '',
      description: '',
      proofUrl: '',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (liability: Liability) => {
    setDialogMode('edit');
    setSelectedLiability(liability);
    const dateStr = (liability.date as any).toDate 
      ? (liability.date as any).toDate().toISOString().split('T')[0]
      : new Date(liability.date).toISOString().split('T')[0];

    let dueDateStr = '';
    if (liability.dueDate) {
      dueDateStr = (liability.dueDate as any).toDate 
        ? (liability.dueDate as any).toDate().toISOString().split('T')[0]
        : new Date(liability.dueDate).toISOString().split('T')[0];
    }
    
    form.reset({
      personOrOrganizationName: liability.personOrOrganizationName,
      originalAmount: liability.originalAmount.toString(),
      date: dateStr,
      dueDate: dueDateStr,
      description: liability.description,
      proofUrl: liability.proofUrl || '',
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (liabilityId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, liabilityId);
    
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Liability deleted' });
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        }));
      });
  };

  const onSubmit = (values: LiabilityFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const liabilityData: any = {
      personOrOrganizationName: values.personOrOrganizationName,
      originalAmount: Number(values.originalAmount),
      currentBalance: dialogMode === 'add' ? Number(values.originalAmount) : (selectedLiability?.currentBalance || Number(values.originalAmount)),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      proofUrl: values.proofUrl || '',
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    if (values.dueDate) {
      liabilityData.dueDate = Timestamp.fromDate(new Date(values.dueDate));
    }

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/liabilities`), liabilityData)
        .then(() => {
          // Increase cash balance when a new liability is added
          const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
          if (cashAccount) {
            updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
              currentBalance: increment(Number(values.originalAmount))
            });
          }
          toast({ title: 'Liability recorded' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: `organizations/${userData.organizationId}/liabilities`,
            operation: 'create',
            requestResourceData: liabilityData,
          }));
        });
    } else if (selectedLiability) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, selectedLiability.id);
      updateDoc(docRef, liabilityData)
        .then(() => {
          toast({ title: 'Liability updated' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: liabilityData,
          }));
        });
    }
  };

  const openAddProof = (l: Liability) => {
    setTargetTxForProof(l);
    setProofUrlInput(l.proofUrl || '');
    setIsAddProofOpen(true);
  };

  const saveProofUrl = () => {
    if (!firestore || !userData?.organizationId || !targetTxForProof) return;
    
    const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, targetTxForProof.id);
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

  const viewProof = (l: Liability) => {
    setViewingLiability(l);
    setIsProofViewOpen(true);
  };

  const handleDeleteProof = () => {
    if (!firestore || !userData?.organizationId || !viewingLiability) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/liabilities`, viewingLiability.id);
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
      <PageHeader
        title="Liabilities"
        description="Manage your organization's debts and obligations."
      >
        {canEdit && (
          <Button onClick={handleOpenAdd}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Liability
          </Button>
        )}
      </PageHeader>

      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row gap-4 items-end justify-between">
            <CardTitle>Debt Log</CardTitle>
            <div className="flex flex-col md:flex-row gap-4 items-end w-full md:w-auto">
              <div className="relative w-full md:w-[250px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search name or description..." 
                  className="pl-9 h-9 text-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <div className="flex gap-2 w-full md:w-auto">
                <div className="w-full md:w-[130px]">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Sort By</Label>
                  <Select value={sortBy} onValueChange={(v: any) => setSortBy(v)}>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Sort By" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="date">Date</SelectItem>
                      <SelectItem value="name">Name</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-full md:w-[130px]">
                  <Label className="text-[10px] uppercase text-muted-foreground mb-1 block">Order</Label>
                  <Select value={sortOrder} onValueChange={(v: any) => setSortOrder(v)}>
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Order" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="desc">Desc</SelectItem>
                      <SelectItem value="asc">Asc</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="text-sm">
          {liabilitiesLoading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[110px]">Date</TableHead>
                  <TableHead className="w-[150px]">Lender</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-[110px]">Due Date</TableHead>
                  <TableHead className="text-right w-[110px]">Original</TableHead>
                  <TableHead className="text-right w-[110px]">Balance</TableHead>
                  <TableHead className="text-center w-[60px]">Proof</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredAndSortedLiabilities.map((l) => {
                  const dateObj = (l.date as any).toDate ? (l.date as any).toDate() : new Date(l.date);
                  let dueDateDisplay = '-';
                  if (l.dueDate) {
                    const dDateObj = (l.dueDate as any).toDate ? (l.dueDate as any).toDate() : new Date(l.dueDate);
                    dueDateDisplay = formatDate(dDateObj);
                  }

                  return (
                    <TableRow key={l.id}>
                      <TableCell className="whitespace-nowrap text-sm">{formatDate(dateObj)}</TableCell>
                      <TableCell className="font-medium text-sm">{l.personOrOrganizationName}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">{l.description}</TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {dueDateDisplay}
                      </TableCell>
                      <TableCell className="text-right text-sm">{formatCurrency(l.originalAmount)}</TableCell>
                      <TableCell className="text-right font-semibold text-destructive text-sm">
                        {formatCurrency(l.currentBalance)}
                      </TableCell>
                      <TableCell className="text-center">
                        <div className="flex justify-center">
                          {l.proofUrl ? (
                            <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => viewProof(l)}>
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          ) : (
                            canEdit && (
                              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openAddProof(l)}>
                                <LinkIcon className="h-3.5 w-3.5" />
                              </Button>
                            )
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Button variant="outline" size="sm" asChild className="h-7 text-[10px]">
                          <Link href={`/liabilities/${l.id}/payments`}>
                            <CreditCard className="mr-1 h-3 w-3" />
                            Payments
                          </Link>
                        </Button>
                      </TableCell>
                      <TableCell>
                        {(canEdit || canDelete) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-7 w-7">
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEdit && (
                                <DropdownMenuItem onClick={() => handleOpenEdit(l)}>
                                  <Pencil className="mr-2 h-4 w-4" /> Edit
                                </DropdownMenuItem>
                              )}
                              {canDelete && (
                                <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(l.id)}>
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
            <DialogTitle>{dialogMode === 'add' ? 'Add Liability' : 'Edit Liability'}</DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="personOrOrganizationName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Person / Organization Name</FormLabel>
                    <FormControl><Input placeholder="Bank, Individual, etc." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="originalAmount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Original Amount</FormLabel>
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
                      <FormLabel>Issue Date</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="flex items-center gap-1">
                      Due Date (Optional)
                      <CalendarIcon className="h-3 w-3 text-muted-foreground" />
                    </FormLabel>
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
                    <FormControl><Input placeholder="e.g. Loan for equipment" {...field} /></FormControl>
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
                    <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                <Button type="submit">{dialogMode === 'add' ? 'Add' : 'Save'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddProofOpen} onOpenChange={setIsAddProofOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Proof Link</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <Label className="text-sm">URL</Label>
            <Input className="text-sm" placeholder="https://..." value={proofUrlInput} onChange={(e) => setProofUrlInput(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddProofOpen(false)}>Cancel</Button>
            <Button onClick={saveProofUrl}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-[95vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
            <DialogTitle className="text-lg font-semibold">View Proof</DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-hidden relative bg-muted">
            {viewingLiability?.proofUrl && <ProofViewer ref={viewerRef} url={viewingLiability.proofUrl} />}
          </div>
          <div className="p-4 border-t flex flex-row justify-between items-center bg-background">
            <div className="flex gap-2">
              {!viewingLiability?.proofUrl?.toLowerCase().includes('.pdf') && (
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
              {viewingLiability?.proofUrl && (
                <Button variant="outline" onClick={() => window.open(viewingLiability.proofUrl, '_blank')}>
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
