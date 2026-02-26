'use client';

import { useState, useMemo, useRef, forwardRef, useImperativeHandle } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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
  CheckCircle2,
  CircleDashed,
  DollarSign,
  Search,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  ArrowDownToLine,
  MinusCircle,
  Eye,
  Link as LinkIcon,
  ExternalLink,
} from 'lucide-react';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  where,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  orderBy,
  increment,
  arrayUnion,
  arrayRemove,
} from 'firebase/firestore';
import type { Donor, Income, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const donorFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  phone: z.string().optional(),
  email: z.string().email('Invalid email.').optional().or(z.literal('')),
  monthlyAmount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
    message: 'Amount must be a positive number.',
  }),
});

type DonorFormValues = z.infer<typeof donorFormSchema>;

const paymentFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be positive.',
  }),
  date: z.string(),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
  description: z.string(),
});

type PaymentFormValues = z.infer<typeof paymentFormSchema>;

const months = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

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
        <iframe src={viewerUrl} className="w-full h-full border-none" title="Payment Proof PDF" />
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

export default function DonationsPage() {
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isDonorDialogOpen, setIsDonorDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [paymentDialogMode, setPaymentDialogMode] = useState<'add' | 'edit'>('add');
  
  const [selectedDonor, setSelectedDonor] = useState<Donor | null>(null);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Income | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'donor' | 'payment', id: string, amount?: number } | null>(null);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

  const viewerRef = useRef<ProofViewerHandle>(null);

  const donorForm = useForm<DonorFormValues>({
    resolver: zodResolver(donorFormSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      monthlyAmount: '0',
    },
  });

  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      amount: '0',
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: '',
    },
  });

  // Queries
  const allDonorsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donors`), orderBy('name', 'asc'));
  }, [firestore, userData?.organizationId]);

  const { data: allDonors, loading: allDonorsLoading } = useCollection<Donor>(allDonorsQuery);

  const activeDonors = useMemo(() => {
    if (!allDonors) return [];
    return allDonors.filter(d => d.activeYears?.includes(selectedYear));
  }, [allDonors, selectedYear]);

  // Fetch all income to match donor payments client-side
  const donationsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: allIncome, loading: donationsLoading } = useCollection<Income>(donationsQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  // Matrix calculation
  const donationMatrix = useMemo(() => {
    return activeDonors
      .filter(d => 
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        d.phone?.includes(searchTerm)
      )
      .map((donor) => {
        const row: any = { donor, months: Array(12).fill(null), total: 0 };
        
        // Filter income records for this donor
        const donorDonations = allIncome?.filter((d) => d.donorId === donor.id) || [];

        donorDonations.forEach((donation) => {
          // Robust matching for (Month Year) pattern in description
          const match = donation.description?.match(/\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/);
          if (match) {
            const mStr = match[1];
            const yStr = match[2];
            const mIdx = months.indexOf(mStr);
            if (mIdx !== -1 && Number(yStr) === selectedYear) {
              row.months[mIdx] = donation;
              row.total += donation.amount;
            }
          }
        });

        return row;
      });
  }, [activeDonors, allIncome, searchTerm, selectedYear]);

  const handleOpenAddDonor = () => {
    setDialogMode('add');
    setSelectedDonor(null);
    donorForm.reset({ name: '', phone: '', email: '', monthlyAmount: '0' });
    setIsDonorDialogOpen(true);
  };

  const handleOpenEditDonor = (donor: Donor) => {
    setDialogMode('edit');
    setSelectedDonor(donor);
    donorForm.reset({
      name: donor.name,
      phone: donor.phone || '',
      email: donor.email || '',
      monthlyAmount: donor.monthlyAmount.toString(),
    });
    setIsDonorDialogOpen(true);
  };

  const onDonorSubmit = (values: DonorFormValues) => {
    if (!firestore || !userData?.organizationId) return;

    const donorData: any = {
      ...values,
      monthlyAmount: Number(values.monthlyAmount),
      organizationId: userData.organizationId,
      status: 'Active',
    };

    if (dialogMode === 'add') {
      donorData.activeYears = [selectedYear];
      addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), donorData)
        .then(() => {
          toast({ title: 'Donor added' });
          setIsDonorDialogOpen(false);
        });
    } else if (selectedDonor) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, selectedDonor.id);
      updateDoc(docRef, donorData)
        .then(() => {
          toast({ title: 'Donor updated' });
          setIsDonorDialogOpen(false);
        });
    }
  };

  const confirmDelete = (type: 'donor' | 'payment', id: string, amount?: number) => {
    setDeleteTarget({ type, id, amount });
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteTarget) return;

    if (deleteTarget.type === 'donor') {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, deleteTarget.id);
      deleteDoc(docRef).then(() => toast({ title: 'Donor deleted' }));
    } else {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/income`, deleteTarget.id);
      deleteDoc(docRef)
        .then(() => {
          const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
          if (cashAccount && deleteTarget.amount) {
            updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
              currentBalance: increment(-deleteTarget.amount)
            });
          }
          toast({ title: 'Payment removed' });
          setIsViewPaymentOpen(false);
        });
    }
    setIsDeleteDialogOpen(false);
  };

  const handleImport = () => {
    if (!firestore || !userData?.organizationId || selectedImportIds.length === 0) return;
    const promises = selectedImportIds.map(id => {
      return updateDoc(doc(firestore, `organizations/${userData.organizationId}/donors`, id), {
        activeYears: arrayUnion(selectedYear)
      });
    });
    Promise.all(promises).then(() => {
      toast({ title: 'Donors imported' });
      setIsImportDialogOpen(false);
      setSelectedImportIds([]);
    });
  };

  const openRecordPayment = (donor: Donor, monthIndex: number) => {
    setPaymentDialogMode('add');
    setSelectedDonor(donor);
    setSelectedMonthIndex(monthIndex);
    paymentForm.reset({
      amount: donor.monthlyAmount.toString(),
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: `Monthly donation: ${donor.name} (${months[monthIndex]} ${selectedYear})`,
    });
    setIsPaymentDialogOpen(true);
  };

  const openEditPayment = () => {
    if (!viewingPayment) return;
    setPaymentDialogMode('edit');
    const dateStr = (viewingPayment.date as any).toDate 
      ? (viewingPayment.date as any).toDate().toISOString().split('T')[0]
      : new Date(viewingPayment.date).toISOString().split('T')[0];

    paymentForm.reset({
      amount: viewingPayment.amount.toString(),
      date: dateStr,
      proofUrl: viewingPayment.proofUrl || '',
      description: viewingPayment.description,
    });
    setIsViewPaymentOpen(false);
    setIsPaymentDialogOpen(true);
  };

  const onPaymentSubmit = (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !selectedDonor || selectedMonthIndex === null) return;

    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
    const amountNum = Number(values.amount);

    const incomeData: any = {
      amount: amountNum,
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: 'Donations',
      organizationId: userData.organizationId,
      userId: user.uid,
      donorId: selectedDonor.id,
      bankAccountId: cashAccount?.id || '',
      proofUrl: values.proofUrl || '',
    };

    if (paymentDialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/income`), incomeData)
        .then(() => {
          if (cashAccount) {
            updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
              currentBalance: increment(amountNum)
            });
          }
          toast({ title: 'Payment recorded' });
          setIsPaymentDialogOpen(false);
        });
    } else if (viewingPayment) {
      const diff = amountNum - viewingPayment.amount;
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/income`, viewingPayment.id), incomeData)
        .then(() => {
          if (cashAccount && diff !== 0) {
            updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
              currentBalance: increment(diff)
            });
          }
          toast({ title: 'Payment updated' });
          setIsPaymentDialogOpen(false);
        });
    }
  };

  return (
    <>
      <PageHeader title="Monthly Donations" description="Track recurring contributions by year.">
        <div className="flex items-center gap-2 mr-4 bg-muted/50 p-1 rounded-lg border">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="px-3 font-bold text-sm">{selectedYear}</div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}><ArrowDownToLine className="mr-2 h-4 w-4" /> Import</Button>
        <Button onClick={handleOpenAddDonor}><PlusCircle className="mr-2 h-4 w-4" /> Add Donor</Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle className="text-lg">Donation Matrix - {selectedYear}</CardTitle>
              <CardDescription>Blue checkmarks indicate paid months. Font: 0.875rem.</CardDescription>
            </div>
            <div className="relative w-full md:w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {allDonorsLoading || donationsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-[1400px] text-sm">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[200px] sticky left-0 bg-background z-[10] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Name</TableHead>
                    <TableHead className="w-[120px]">Phone</TableHead>
                    <TableHead className="text-right w-[100px]">Commitment</TableHead>
                    {months.map((m) => (
                      <TableHead key={m} className="text-center w-[85px] px-1">{m}</TableHead>
                    ))}
                    <TableHead className="text-right font-bold w-[110px] pr-4">Total</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donationMatrix.map((row) => (
                    <TableRow key={row.donor.id} className="hover:bg-muted/5 transition-colors group">
                      <TableCell className="font-semibold sticky left-0 bg-background z-[10] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] py-3">
                        {row.donor.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{row.donor.phone || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{formatCurrency(row.donor.monthlyAmount)}</TableCell>
                      {row.months.map((payment: Income | null, idx: number) => (
                        <TableCell key={idx} className="text-center p-0 border-x border-muted/10">
                          {payment ? (
                            <button
                              onClick={() => { setViewingPayment(payment); setSelectedDonor(row.donor); setSelectedMonthIndex(idx); setIsViewPaymentOpen(true); }}
                              className="flex flex-col items-center justify-center w-full h-14 bg-primary/10 hover:bg-primary/20 transition-colors"
                            >
                              <CheckCircle2 className="h-4 w-4 text-primary mb-0.5" />
                              <span className="text-[10px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                            </button>
                          ) : (
                            <Button
                              variant="ghost"
                              className="w-full h-14 rounded-none hover:bg-muted/50 group/cell"
                              onClick={() => openRecordPayment(row.donor, idx)}
                            >
                              <CircleDashed className="h-4 w-4 text-muted-foreground opacity-10 group-hover/cell:opacity-100" />
                            </Button>
                          )}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-bold text-primary pr-4 bg-muted/5">
                        {formatCurrency(row.total)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleOpenEditDonor(row.donor)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete('donor', row.donor.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {donationMatrix.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-20 text-muted-foreground">
                        No donors tracked for {selectedYear}. Use "Import" or "Add Donor" to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Payment Details Dialog */}
      <Dialog open={isViewPaymentOpen} onOpenChange={setIsViewPaymentOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Payment Details</DialogTitle></DialogHeader>
          {viewingPayment && (
            <div className="space-y-4 py-4 text-sm">
              <div className="flex justify-between border-b pb-2"><span className="text-muted-foreground">Amount</span><span className="font-bold text-primary">{formatCurrency(viewingPayment.amount)}</span></div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Paid On</span>
                <span className="font-medium">{formatDate((viewingPayment.date as any).toDate ? (viewingPayment.date as any).toDate() : new Date(viewingPayment.date))}</span>
              </div>
              <div className="space-y-1"><span className="text-muted-foreground text-xs uppercase font-semibold">Memo</span><p className="bg-muted/50 p-2 rounded-md">{viewingPayment.description}</p></div>
              {viewingPayment.proofUrl && (
                <Button variant="outline" className="w-full" onClick={() => { setIsViewPaymentOpen(false); setIsProofViewOpen(true); }}><Eye className="mr-2 h-4 w-4" /> View Proof</Button>
              )}
              <div className="grid grid-cols-2 gap-2 pt-4">
                <Button variant="outline" onClick={openEditPayment}><Pencil className="mr-2 h-4 w-4" /> Edit</Button>
                <Button variant="destructive" onClick={() => confirmDelete('payment', viewingPayment.id, viewingPayment.amount)}><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Proof Viewer Dialog */}
      <Dialog open={isProofViewOpen} onOpenChange={setIsProofViewOpen}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-[95vh] p-0 flex flex-col">
          <DialogHeader className="p-4 border-b"><DialogTitle>View Proof</DialogTitle></DialogHeader>
          <div className="flex-1 overflow-hidden bg-muted">
            {viewingPayment?.proofUrl && <ProofViewer ref={viewerRef} url={viewingPayment.proofUrl} />}
          </div>
          <div className="p-4 border-t flex justify-between bg-background">
            <Button variant="outline" onClick={() => window.open(viewingPayment?.proofUrl, '_blank')}><ExternalLink className="mr-2 h-4 w-4" /> New Tab</Button>
            <Button onClick={() => setIsProofViewOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Record/Edit Payment Dialog */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{paymentDialogMode === 'add' ? 'Record' : 'Edit'} Payment</DialogTitle>
            <DialogDescription>{selectedDonor?.name} - {months[selectedMonthIndex ?? 0]} {selectedYear}</DialogDescription>
          </DialogHeader>
          <Form {...paymentForm}>
            <form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={paymentForm.control} name="amount" render={({ field }) => (
                  <FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={paymentForm.control} name="date" render={({ field }) => (
                  <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={paymentForm.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Memo</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={paymentForm.control} name="proofUrl" render={({ field }) => (
                <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><Button type="submit">Save Payment</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Donor Add/Edit Dialog */}
      <Dialog open={isDonorDialogOpen} onOpenChange={setIsDonorDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Donor</DialogTitle></DialogHeader>
          <Form {...donorForm}>
            <form onSubmit={donorForm.handleSubmit(onDonorSubmit)} className="space-y-4">
              <FormField control={donorForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={donorForm.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={donorForm.control} name="monthlyAmount" render={({ field }) => (
                  <FormItem><FormLabel>Monthly Commitment</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <DialogFooter><Button type="submit">Save Donor</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Import Donors to {selectedYear}</DialogTitle></DialogHeader>
          <div className="max-h-[400px] overflow-y-auto space-y-2 py-4 text-sm">
            {allDonors?.filter(d => !d.activeYears?.includes(selectedYear)).map(donor => (
              <div key={donor.id} className="flex items-center space-x-3 p-2 rounded-md border text-sm">
                <Checkbox id={donor.id} checked={selectedImportIds.includes(donor.id)} onCheckedChange={(checked) => setSelectedImportIds(prev => checked ? [...prev, donor.id] : prev.filter(id => id !== donor.id))} />
                <label htmlFor={donor.id} className="flex-1 cursor-pointer"><strong>{donor.name}</strong> • {formatCurrency(donor.monthlyAmount)}/mo</label>
              </div>
            ))}
            {allDonors?.filter(d => !d.activeYears?.includes(selectedYear)).length === 0 && (
              <p className="text-center py-4 text-muted-foreground italic">No donors available to import.</p>
            )}
          </div>
          <DialogFooter><Button onClick={handleImport} disabled={selectedImportIds.length === 0}>Import ({selectedImportIds.length})</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the {deleteTarget?.type === 'donor' ? 'donor and all their history' : 'payment record'}. This action cannot be undone.</AlertDialogDescription>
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
