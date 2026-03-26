'use client';

import { useState, useMemo, useRef } from 'react';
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
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowDownToLine,
  Eye,
  Filter,
  RotateCcw,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection,
  query,
  addDoc,
  updateDoc,
  doc,
  Timestamp,
  orderBy,
} from 'firebase/firestore';
import type { Donor, Income, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const numberRegex = /^-?\d+$/;
const monthYearRegex = /\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/;

const donorFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  fatherName: z.string().optional(),
  phone: z.string().optional(),
  monthlyAmount: z.string().refine((val) => !isNaN(Number(val)) && numberRegex.test(val), {
    message: 'Amount must be a whole number.',
  }),
  note: z.string().optional(),
  status: z.enum(['Active', 'Inactive']),
  isCommitteeMember: z.boolean().default(false),
  committeePosition: z.string().optional(),
});

type DonorFormValues = z.infer<typeof donorFormSchema>;

const paymentFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) &&  numberRegex.test(val) && Number(val) > 0, {
    message: 'Amount must be a positive whole number.',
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

export default function MonthlyDonationsPage() {
  const { userData, user, loading: isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isDonorDialogOpen, setIsDonorDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDonorDetailsOpen, setIsDonorDetailsOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [paymentDialogMode, setPaymentDialogMode] = useState<'add' | 'edit'>('add');

  const [selectedDonor, setSelectedDonor] = useState<Donor | null>(null);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Income | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'donor' | 'payment', id: string, amount?: number, description?: string } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [monthFilter, setMonthFilter] = useState('All');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('All');
  const [isCommitteeMemberFilter, setIsCommitteeMemberFilter] = useState(false);
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

  const userRole = userData?.role;
  const canManageDonors = userRole === 'Admin' || userRole === 'Global Admin';
  const canRecordPayment = userRole === 'Admin' || userRole === 'Contributor' || userRole === 'Global Admin';
  const canManagePayments = userRole === 'Admin' || userRole === 'Global Admin';

  const donorForm = useForm<DonorFormValues>({
    resolver: zodResolver(donorFormSchema),
    defaultValues: {
      name: '',
      fatherName: '',
      phone: '',
      monthlyAmount: '',
      note: '',
      status: 'Active',
      isCommitteeMember: false,
      committeePosition: '',
    },
  });

  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: '',
    },
  });

  const allDonorsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/donors`),
      orderBy('name', 'asc')
    );
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: allDonors, isLoading: allDonorsLoading } = useCollection<Donor>(allDonorsQuery);

  const activeDonors = useMemo(() => {
    if (!allDonors) return [];
    let filtered = allDonors.filter(d => !d.isTrashed && d.type === 'Donor' && d.activeYears?.includes(selectedYear));
    if (statusFilter !== 'All') {
      filtered = filtered.filter(d => (d.status || 'Active') === statusFilter);
    }
    if (isCommitteeMemberFilter) {
      filtered = filtered.filter(d => d.isCommitteeMember);
    }
    return filtered;
  }, [allDonors, selectedYear, statusFilter, isCommitteeMemberFilter]);
  
  const availableToImport = useMemo(() => {
    if (!allDonors) return [];

    const activeDonorKeys = new Set(
      activeDonors.map(d => `${d.name}|${d.fatherName || ''}`)
    );

    const latestDonorRecords = new Map<string, Donor>();
    allDonors
      .filter(d => d.type === 'Donor' && !d.isTrashed)
      .forEach(donor => {
        const key = `${donor.name}|${donor.fatherName || ''}`;
        const existing = latestDonorRecords.get(key);
        if (!existing || Math.max(...(donor.activeYears || [0])) > Math.max(...(existing.activeYears || [0]))) {
          latestDonorRecords.set(key, donor);
        }
      });

    const importable = [];
    for (const donor of latestDonorRecords.values()) {
        const key = `${donor.name}|${donor.fatherName || ''}`;
        if (!activeDonorKeys.has(key)) {
            importable.push(donor);
        }
    }
    return importable;
  }, [allDonors, activeDonors]);

  const donationsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: allIncome, isLoading: donationsLoading } = useCollection<Income>(donationsQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const donationMatrix = useMemo(() => {
    const donorRows = activeDonors
      .filter(d => 
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        d.phone?.includes(searchTerm)
      )
      .map((donor) => {
        const row: any = { donor, months: Array(12).fill(null), total: 0 };
        const donorDonations = allIncome?.filter((d) => !d.isTrashed && d.donorId === donor.id) || [];

        donorDonations.forEach((donation) => {
          const match = donation.description?.match(monthYearRegex);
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

    if (monthFilter !== 'All' && paymentStatusFilter !== 'All') {
      const monthIndex = parseInt(monthFilter, 10);
      return donorRows.filter(row => {
        const hasPayment = row.months[monthIndex] !== null;
        if (paymentStatusFilter === 'Paid') {
          return hasPayment;
        }
        if (paymentStatusFilter === 'Unpaid') {
          return !hasPayment;
        }
        return true; 
      });
    }

    return donorRows;

  }, [activeDonors, allIncome, searchTerm, selectedYear, monthFilter, paymentStatusFilter]);

  const handleOpenAddDonor = () => {
    setDialogMode('add');
    setSelectedDonor(null);
    donorForm.reset({ name: '', fatherName: '', phone: '', monthlyAmount: '', note: '', status: 'Active', isCommitteeMember: false, committeePosition: '' });
    setIsDonorDialogOpen(true);
  };

  const handleOpenEditDonor = (donor: Donor) => {
    setDialogMode('edit');
    setSelectedDonor(donor);
    donorForm.reset({
      name: donor.name,
      fatherName: donor.fatherName || '',
      phone: donor.phone || '',
      monthlyAmount: Math.floor(donor.monthlyAmount).toString(),
      note: donor.note || '',
      status: donor.status || 'Active',
      isCommitteeMember: donor.isCommitteeMember || false,
      committeePosition: donor.committeePosition || '',
    });
    setIsDonorDetailsOpen(false);
    setIsDonorDialogOpen(true);
  };

  const onDonorSubmit = (values: DonorFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;

    if (dialogMode === 'add') {
      const donorData = {
        ...values,
        monthlyAmount: Number(values.monthlyAmount) || 0,
        organizationId: userData.organizationId,
        type: 'Donor' as const,
        activeYears: [selectedYear],
      };
      addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), donorData)
        .then((docRef) => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Create',
            entityType: 'Monthly Donor',
            entityId: docRef.id,
            details: `Added monthly donor: ${values.name} (Pledge: ${formatCurrency(donorData.monthlyAmount)})`
          });
          toast({ title: 'Monthly donor added' });
          setIsDonorDialogOpen(false);
        });
    } else if (selectedDonor) {
      const donorData = {
        ...values,
        monthlyAmount: Number(values.monthlyAmount) || 0,
      };
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, selectedDonor.id);
      updateDoc(docRef, donorData)
        .then(() => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'Monthly Donor',
            entityId: selectedDonor.id,
            details: `Updated monthly donor info: ${values.name}`
          });
          toast({ title: 'Monthly donor updated' });
          setIsDonorDialogOpen(false);
        });
    }
  };

  const confirmDelete = (type: 'donor' | 'payment', id: string, amount?: number, description?: string) => {
    setDeleteTarget({ type, id, amount, description });
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!firestore || !userData?.organizationId || !deleteTarget || !user) return;

    const { type, id, amount, description } = deleteTarget;
    const orgId = userData.organizationId;
    const userName = userData.name || user.email || 'Admin';

    try {
        if (type === 'donor') {
            const donor = allDonors?.find(d => d.id === id);
            if (!donor) throw new Error('Donor not found');
            
            const path = `organizations/${orgId}/donors/${id}`;
            const data = { ...donor, category: 'Monthly Donor', description: `${donor.name} (Monthly Donor)` };

            await moveToTrash(firestore, path, 'Monthly Donation', data, user.uid, userName);

            await recordAuditLog(firestore, orgId, {
                userId: user.uid,
                userName,
                action: 'Delete',
                entityType: 'Monthly Donation',
                entityId: id,
                details: `Moved monthly donor to trash: ${donor.name}`
            });

            toast({ title: 'Monthly donor moved to trash' });
        } else {
            const payment = allIncome?.find(p => p.id === id);
            if (!payment) throw new Error('Payment not found');

            const donor = allDonors?.find(d => d.id === payment.donorId);
            const donorName = donor ? donor.name : 'Unknown Donor';

            const path = `organizations/${orgId}/income/${id}`;
            const data = { ...payment, category: 'Monthly Donation Payment', description: `${description} (${donorName})` };

            await moveToTrash(firestore, path, 'Monthly Donation', data, user.uid, userName);
            
            await recordAuditLog(firestore, orgId, {
                userId: user.uid,
                userName,
                action: 'Delete',
                entityType: 'Monthly Donation',
                entityId: id,
                details: `Moved monthly donation payment to trash: ${description} for ${donorName}`
            });

            toast({ title: 'Payment moved to trash' });
            setIsViewPaymentOpen(false);
        }
    } catch (error) {
        console.error("Error moving to trash:", error);
        toast({ title: "Error", description: "Could not move the item to trash.", variant: "destructive" });
    } finally {
        setIsDeleteDialogOpen(false);
    }
};

  const handleImport = () => {
    if (!firestore || !userData?.organizationId || !allDonors || selectedImportIds.length === 0 || !user) return;

    const donorsToImport = allDonors.filter(donor => selectedImportIds.includes(donor.id));

    const promises = donorsToImport.map(donor => {
      const {
        activeYears,
        id,
        ...rest
      } = donor;

      const newDonorData = {
        ...rest,
        activeYears: [selectedYear],
        type: 'Donor' as const,
        organizationId: userData.organizationId,
        status: 'Active',
      };

      return addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), newDonorData);
    });

    Promise.all(promises).then((results) => {
      recordAuditLog(firestore, userData.organizationId, {
        userId: user.uid,
        userName: userData.name || user.email || 'Admin',
        action: 'Create',
        entityType: 'Monthly Donor',
        entityId: 'Multiple',
        details: `Imported ${results.length} monthly donors into year ${selectedYear}`
      });
      toast({ title: 'Monthly donors imported' });
      setIsImportDialogOpen(false);
      setSelectedImportIds([]);
    });
  };

  const openRecordPayment = (donor: Donor, monthIndex: number) => {
    setPaymentDialogMode('add');
    setSelectedDonor(donor);
    setSelectedMonthIndex(monthIndex);
    paymentForm.reset({
      amount: Math.floor(donor.monthlyAmount || 0).toString(),
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: '',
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
      amount: Math.floor(viewingPayment.amount).toString(),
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
    const amountNum = Number(values.amount) || 0;

    const monthYearStr = `(${months[selectedMonthIndex]} ${selectedYear})`;
    let description = values.description.trim();
    if (description) {
      if (!description.includes(monthYearStr)) {
        description = `${description} ${monthYearStr}`;
      }
    } else {
      description = `Monthly donation ${monthYearStr}`;
    }

    const incomeData: any = {
      amount: amountNum,
      date: Timestamp.fromDate(new Date(values.date)),
      description,
      category: 'Monthly Donation',
      organizationId: userData.organizationId,
      userId: user.uid,
      donorId: selectedDonor.id,
      bankAccountId: cashAccount?.id || '',
      proofUrl: values.proofUrl || '',
    };

    if (paymentDialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/income`), incomeData)
        .then((docRef) => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Create',
            entityType: 'Monthly Donation',
            entityId: docRef.id,
            details: `Recorded monthly donation payment from ${selectedDonor.name}: ${description} (${formatCurrency(amountNum)})`
          });
          toast({ title: 'Monthly donation recorded' });
          setIsPaymentDialogOpen(false);
        })
        .catch((error) => {
            console.error('Error recording donation:', error);
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        });
    } else if (viewingPayment) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/income`, viewingPayment.id), incomeData)
        .then(() => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'Monthly Donation',
            entityId: viewingPayment.id,
            details: `Updated monthly donation payment for ${selectedDonor.name}: ${description}`
          });
          toast({ title: 'Monthly donation updated' });
          setIsPaymentDialogOpen(false);
        })
        .catch((error) => {
            console.error('Error updating donation:', error);
            toast({ variant: 'destructive', title: 'Error', description: error.message });
        });
    }
  };
  
  const handleSelectAllImport = (checked: boolean | 'indeterminate') => {
    if (checked) {
      setSelectedImportIds(availableToImport.map(d => d.id));
    } else {
      setSelectedImportIds([]);
    }
  };

  const handleResetFilters = () => {
    setStatusFilter('Active');
    setMonthFilter('All');
    setPaymentStatusFilter('All');
    setIsCommitteeMemberFilter(false);
    setSearchTerm('');
  };

  const areAllImportsSelected = availableToImport.length > 0 && selectedImportIds.length === availableToImport.length;

  const isCommitteeMember = donorForm.watch('isCommitteeMember');

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader title="Monthly Donations" description="Track recurring donations by year.">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 mr-2 bg-muted/50 p-1 rounded-lg border">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <div className="px-3 font-bold text-sm">{selectedYear}</div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          {canManageDonors && (
            <>
              <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}><ArrowDownToLine className="mr-2 h-4 w-4" /> Import</Button>
              <Button onClick={handleOpenAddDonor}><PlusCircle className="mr-2 h-4 w-4" /> Add Monthly Donor</Button>
            </>
          )}
        </div>
      </PageHeader>

      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-lg">Monthly Donation Matrix - {selectedYear}</CardTitle>
                <CardDescription>Visual tracker for monthly donations.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative w-full md:w-[300px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input placeholder="Search by name or phone..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                </div>
                <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                  <Filter className="mr-2 h-4 w-4" />
                  Filter
                </Button>
              </div>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
              <div className="flex items-center gap-4 pt-4 flex-wrap">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[120px] h-9">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Inactive">Inactive</SelectItem>
                    <SelectItem value="All">All</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={monthFilter} onValueChange={(value) => {
                  setMonthFilter(value);
                  if (value === 'All') {
                    setPaymentStatusFilter('All');
                  }
                }}>
                  <SelectTrigger className="w-[140px] h-9">
                    <SelectValue placeholder="Filter by Month" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Months</SelectItem>
                    {months.map((m, idx) => (
                      <SelectItem key={idx} value={idx.toString()}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={paymentStatusFilter} onValueChange={setPaymentStatusFilter} disabled={monthFilter === 'All'}>
                  <SelectTrigger className="w-[140px] h-9">
                    <SelectValue placeholder="Payment Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Statuses</SelectItem>
                    <SelectItem value="Paid">Paid</SelectItem>
                    <SelectItem value="Unpaid">Unpaid</SelectItem>
                  </SelectContent>
                </Select>
                <div className="flex items-center space-x-2">
                    <Checkbox id="committee-member-filter" checked={isCommitteeMemberFilter} onCheckedChange={(checked) => setIsCommitteeMemberFilter(checked as boolean)} />
                    <label
                        htmlFor="committee-member-filter"
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                    >
                        Committee Members Only
                    </label>
                </div>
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
            {allDonorsLoading || donationsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-auto whitespace-nowrap px-4 bg-background">Name</TableHead>
                    <TableHead className="max-w-[100px] bg-background">Status</TableHead>
                    <TableHead className="max-w-[150px] bg-background">Phone</TableHead>
                    <TableHead className="text-right max-w-[100px] bg-background">Pledge</TableHead>
                    {months.map((m) => (
                      <TableHead key={m} className="text-center w-auto px-4 bg-background">{m}</TableHead>
                    ))}
                    <TableHead className="text-right font-bold w-[110px] pr-4 bg-background">Total</TableHead>
                    <TableHead className="w-[50px] bg-background"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donationMatrix.map((row) => (
                    <TableRow key={row.donor.id} className={`hover:bg-muted/5 transition-colors group ${row.donor.status === 'Inactive' ? 'opacity-50' : ''}`}>
                      <TableCell className="font-semibold py-3 whitespace-nowrap">
                        <button onClick={() => {setSelectedDonor(row.donor); setIsDonorDetailsOpen(true);}} className="hover:underline text-left">
                          {row.donor.name}
                          {row.donor.isCommitteeMember && (
                            <span className="ml-1 text-xs text-muted-foreground">
                              ({row.donor.committeePosition})
                            </span>
                          )}
                        </button>
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${row.donor.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                          {row.donor.status}
                        </span>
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
                              disabled={row.donor.status === 'Inactive' || !canRecordPayment}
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
                        {canManageDonors && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => handleOpenEditDonor(row.donor)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                              <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete('donor', row.donor.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {donationMatrix.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-20 text-muted-foreground">
                        No {statusFilter.toLowerCase()} monthly donors found for {selectedYear}.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
          <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>

      {/* Popups & Dialogs */}
      <Dialog open={isViewPaymentOpen} onOpenChange={setIsViewPaymentOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Payment Details</DialogTitle>
            <DialogDescription>View the details of a monthly donation payment.</DialogDescription>
          </DialogHeader>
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
              {canManagePayments && (
                <div className="grid grid-cols-2 gap-2 pt-4">
                  <Button variant="outline" onClick={openEditPayment}><Pencil className="mr-2 h-4 w-4" /> Edit</Button>
                  <Button variant="destructive" onClick={() => confirmDelete('payment', viewingPayment.id, viewingPayment.amount, viewingPayment.description)}><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isDonorDetailsOpen} onOpenChange={setIsDonorDetailsOpen}>
        <DialogContent className="max-w-lg">
            <DialogHeader>
                <DialogTitle>{selectedDonor?.name}</DialogTitle>
                <DialogDescription>View the details of a monthly donor.</DialogDescription>
            </DialogHeader>
            {selectedDonor && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                    <div><strong>Status:</strong> <span className={`px-2 py-1 rounded-full text-xs font-semibold ${selectedDonor.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>{selectedDonor.status}</span></div>
                    <div><strong>Father's Name:</strong> {selectedDonor.fatherName || '-'}</div>
                    <div><strong>Phone:</strong> {selectedDonor.phone || '-'}</div>
                    <div><strong>Monthly Pledge:</strong> {formatCurrency(selectedDonor.monthlyAmount)}</div>
                    {selectedDonor.isCommitteeMember && (
                        <div><strong>Position:</strong> {selectedDonor.committeePosition || '-'}</div>
                    )}
                    <div className="md:col-span-2"><strong>Note:</strong> {selectedDonor.note || '-'}</div>
                </div>
            )}
            <DialogFooter>
              {canManageDonors && (
                <Button onClick={() => handleOpenEditDonor(selectedDonor!)}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit
                </Button>
              )}
            </DialogFooter>
        </DialogContent>
    </Dialog>

      <ProofViewerDialog
        isOpen={isProofViewOpen}
        onOpenChange={setIsProofViewOpen}
        url={viewingPayment?.proofUrl}
      />

      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{paymentDialogMode === 'add' ? 'Record' : 'Edit'} Monthly Donation</DialogTitle>
            <DialogDescription>{selectedDonor?.name} - {months[selectedMonthIndex ?? 0]} {selectedYear}</DialogDescription>
          </DialogHeader>
          <Form {...paymentForm}>
            <form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4">
                <FormField control={paymentForm.control} name="amount" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Amount</FormLabel>
                    <FormControl><Input type="number" step="1" readOnly className="bg-muted/50" placeholder="0" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              <FormField control={paymentForm.control} name="date" render={({ field }) => (
                  <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              <FormField control={paymentForm.control} name="description" render={({ field }) => (
                <FormItem><FormLabel>Memo</FormLabel><FormControl><Input placeholder="e.g., Monthly donation" {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={paymentForm.control} name="proofUrl" render={({ field }) => (
                <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><Button type="submit">Save Monthly Donation</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isDonorDialogOpen} onOpenChange={setIsDonorDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Monthly Donor</DialogTitle>
            <DialogDescription>Add a new monthly donor or edit an existing one.</DialogDescription>
          </DialogHeader>
          <Form {...donorForm}>
            <form onSubmit={donorForm.handleSubmit(onDonorSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={donorForm.control} name="name" render={({ field }) => (
                  <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input placeholder="e.g. John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                 <FormField control={donorForm.control} name="fatherName" render={({ field }) => (
                  <FormItem><FormLabel>Father's Name</FormLabel><FormControl><Input placeholder="e.g. Richard Roe" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField control={donorForm.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Phone Number</FormLabel><FormControl><Input placeholder="+1234567890" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={donorForm.control} name="monthlyAmount" render={({ field }) => (
                  <FormItem><FormLabel>Monthly Pledge</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <FormField control={donorForm.control} name="isCommitteeMember" render={({ field }) => (
                <FormItem className="flex flex-row items-center space-x-3 space-y-0 rounded-md border p-4 shadow">
                  <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} /></FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel>Committee Member</FormLabel>
                  </div>
                </FormItem>
              )} />
              {isCommitteeMember && (
                <FormField control={donorForm.control} name="committeePosition" render={({ field }) => (
                  <FormItem><FormLabel>Position</FormLabel><FormControl><Input placeholder="e.g. President" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              )}
               <FormField
                control={donorForm.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Active">Active</SelectItem>
                        <SelectItem value="Inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField control={donorForm.control} name="note" render={({ field }) => (
                <FormItem><FormLabel>Note</FormLabel><FormControl><Textarea placeholder="Enter any relevant notes for this donor." {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><Button type="submit">Save Monthly Donor</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Import Monthly Donors to {selectedYear}</DialogTitle>
            <DialogDescription>Import monthly donors from previous years.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto space-y-2 py-4 text-sm">
            <div className="flex items-center space-x-3 p-2 rounded-md border text-sm bg-muted/50">
                <Checkbox id="select-all-import" checked={areAllImportsSelected} onCheckedChange={handleSelectAllImport} />
                <label htmlFor="select-all-import" className="flex-1 cursor-pointer font-semibold">Select All</label>
            </div>
            {availableToImport.map(donor => (
              <div key={donor.id} className="flex items-center space-x-3 p-2 rounded-md border text-sm">
                <Checkbox id={donor.id} checked={selectedImportIds.includes(donor.id)} onCheckedChange={(checked) => setSelectedImportIds(prev => checked ? [...prev, donor.id] : prev.filter(id => id !== donor.id))} />
                <label htmlFor={donor.id} className="flex-1 cursor-pointer"><strong>{donor.name}</strong><span className="text-muted-foreground text-xs ml-2">({donor.fatherName || 'N/A'})</span></label>
              </div>
            ))}
            {availableToImport.length === 0 && (
              <p className="text-center py-4 text-muted-foreground italic">No monthly donors available to import.</p>
            )}
          </div>
          <DialogFooter><Button onClick={handleImport} disabled={selectedImportIds.length === 0}>Import ({selectedImportIds.length})</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will move the {deleteTarget?.type === 'donor' ? 'monthly donor' : 'payment record'} to the trash. It can be restored within 30 days.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Move to Trash</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
