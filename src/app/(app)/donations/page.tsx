'use client';

import { useState, useMemo } from 'react';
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
  Calendar as CalendarIcon,
  Link as LinkIcon,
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

export default function DonationsPage() {
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isDonorDialogOpen, setIsDonorDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
  
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedDonor, setSelectedDonor] = useState<Donor | null>(null);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Income | null>(null);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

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

  const donationsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    // We fetch all income for donors to build the matrix, but we only care about those belonging to donors in this system.
    // However, income dates might span multiple years if a donation for Dec 2023 was paid in Jan 2024.
    // To keep the matrix accurate, we usually want to fetch all income linked to donors.
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      where('donorId', '!=', '')
    );
  }, [firestore, userData?.organizationId]);

  const { data: donations, loading: donationsLoading } = useCollection<Income>(donationsQuery);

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
        
        // Find donations for this donor that belong to the "selectedYear" logic
        // Typically we'd need a field 'belongingMonth' and 'belongingYear' in Income
        // For now, we'll use the description or a new field.
        // Let's assume we store belonging information in the Income document.
        const donorDonations = donations?.filter((d) => 
          d.donorId === donor.id && d.description?.includes(`(${selectedYear})`)
        ) || [];

        donorDonations.forEach((donation) => {
          // Parse month from description: "Monthly donation: ... (Jan 2024)"
          const match = donation.description.match(/\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s\d{4}\)/);
          if (match) {
            const mStr = match[1];
            const mIdx = months.indexOf(mStr);
            if (mIdx !== -1) {
              row.months[mIdx] = donation;
              row.total += donation.amount;
            }
          }
        });

        return row;
      });
  }, [activeDonors, donations, searchTerm, selectedYear]);

  const handleOpenAddDonor = () => {
    setDialogMode('add');
    setSelectedDonor(null);
    donorForm.reset({
      name: '',
      phone: '',
      email: '',
      monthlyAmount: '0',
    });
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
          toast({ title: 'Donor added and enrolled for ' + selectedYear });
          setIsDonorDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: `organizations/${userData.organizationId}/donors`,
            operation: 'create',
            requestResourceData: donorData,
          }));
        });
    } else if (selectedDonor) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, selectedDonor.id);
      updateDoc(docRef, donorData)
        .then(() => {
          toast({ title: 'Donor updated' });
          setIsDonorDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: donorData,
          }));
        });
    }
  };

  const handleImport = () => {
    if (!firestore || !userData?.organizationId || selectedImportIds.length === 0) return;

    const promises = selectedImportIds.map(id => {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, id);
      return updateDoc(docRef, {
        activeYears: arrayUnion(selectedYear)
      });
    });

    Promise.all(promises)
      .then(() => {
        toast({ title: 'Donors imported', description: `Added ${selectedImportIds.length} donors to year ${selectedYear}.` });
        setIsImportDialogOpen(false);
        setSelectedImportIds([]);
      })
      .catch(err => {
        toast({ variant: 'destructive', title: 'Import failed' });
      });
  };

  const handleRemoveFromYear = (donorId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, donorId);
    updateDoc(docRef, {
      activeYears: arrayRemove(selectedYear)
    })
      .then(() => toast({ title: 'Donor removed from ' + selectedYear }))
      .catch(err => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'update',
          requestResourceData: { activeYears: 'removed ' + selectedYear },
        }));
      });
  };

  const handleDeleteDonor = (donorId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, donorId);
    deleteDoc(docRef)
      .then(() => toast({ title: 'Donor deleted from system' }))
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        }));
      });
  };

  const openRecordPayment = (donor: Donor, monthIndex: number) => {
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

  const onPaymentSubmit = (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !selectedDonor || selectedMonthIndex === null) return;

    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));

    const incomeData = {
      amount: Number(values.amount),
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: 'Donations',
      organizationId: userData.organizationId,
      userId: user.uid,
      donorId: selectedDonor.id,
      bankAccountId: cashAccount?.id || '',
      proofUrl: values.proofUrl || '',
    };

    addDoc(collection(firestore, `organizations/${userData.organizationId}/income`), incomeData)
      .then(() => {
        if (cashAccount) {
          updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
            currentBalance: increment(Number(values.amount))
          });
        }
        toast({ title: 'Payment recorded', description: `${selectedDonor.name} - ${months[selectedMonthIndex]}` });
        setIsPaymentDialogOpen(false);
      })
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: `organizations/${userData.organizationId}/income`,
          operation: 'create',
          requestResourceData: incomeData,
        }));
      });
  };

  const handleYearChange = (direction: 'prev' | 'next') => {
    setSelectedYear(prev => direction === 'prev' ? prev - 1 : prev + 1);
  };

  return (
    <>
      <PageHeader
        title="Monthly Donations"
        description="Track recurring contributions. Payments appear in the month they were received."
      >
        <div className="flex items-center gap-2 mr-4 bg-muted/50 p-1 rounded-lg border">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleYearChange('prev')}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="px-3 font-bold text-sm">{selectedYear}</div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleYearChange('next')}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}>
          <ArrowDownToLine className="mr-2 h-4 w-4" />
          Import
        </Button>
        <Button onClick={handleOpenAddDonor}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Donor
        </Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle className="text-lg">Donation Tracker - {selectedYear}</CardTitle>
              <CardDescription>Click a cell to record a payment or view details.</CardDescription>
            </div>
            <div className="relative w-full md:w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name or phone..."
                className="pl-9 h-9 text-sm"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {allDonorsLoading || donationsLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-[1400px] text-xs">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[200px] sticky left-0 bg-background z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Name</TableHead>
                    <TableHead className="w-[120px]">Phone</TableHead>
                    <TableHead className="text-right w-[100px]">Goal</TableHead>
                    {months.map((m) => (
                      <TableHead key={m} className="text-center w-[85px] px-1">{m}</TableHead>
                    ))}
                    <TableHead className="text-right font-bold w-[110px] pr-4">Yearly Total</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donationMatrix.map((row) => (
                    <TableRow key={row.donor.id} className="hover:bg-muted/10 transition-colors group">
                      <TableCell className="font-semibold sticky left-0 bg-background z-20 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] py-3">
                        {row.donor.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{row.donor.phone || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground font-medium">{formatCurrency(row.donor.monthlyAmount)}</TableCell>
                      {row.months.map((payment: Income | null, idx: number) => (
                        <TableCell key={idx} className="text-center p-0 border-x border-muted/10">
                          {payment ? (
                            <button
                              onClick={() => {
                                setViewingPayment(payment);
                                setIsViewPaymentOpen(true);
                              }}
                              className="flex flex-col items-center justify-center w-full h-14 bg-primary/5 hover:bg-primary/10 transition-colors"
                            >
                              <CheckCircle2 className="h-4 w-4 text-primary mb-0.5" />
                              <span className="text-[9px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                              {payment.proofUrl && <LinkIcon className="h-2 w-2 text-primary opacity-50" />}
                            </button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="w-full h-14 rounded-none hover:bg-muted/50 group/cell"
                              onClick={() => openRecordPayment(row.donor, idx)}
                              disabled={row.donor.monthlyAmount <= 0}
                            >
                              <CircleDashed className="h-4 w-4 text-muted-foreground opacity-10 group-hover/cell:opacity-100 transition-opacity" />
                            </Button>
                          )}
                        </TableCell>
                      ))}
                      <TableCell className="text-right font-bold text-primary pr-4 bg-muted/5">
                        {formatCurrency(row.total)}
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Donor Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => handleOpenEditDonor(row.donor)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit Details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleRemoveFromYear(row.donor.id)} className="text-orange-600">
                              <MinusCircle className="mr-2 h-4 w-4" /> Stop tracking for {selectedYear}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteDonor(row.donor.id)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete from System
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {donationMatrix.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={months.length + 5} className="text-center py-24 text-muted-foreground">
                        <div className="flex flex-col items-center gap-2">
                          <UserPlus className="h-10 w-10 opacity-20" />
                          <p className="text-sm">No donors enrolled for {selectedYear}.</p>
                          <div className="flex gap-2 mt-4">
                            <Button variant="outline" size="sm" onClick={() => setIsImportDialogOpen(true)}>Import Existing</Button>
                            <Button size="sm" onClick={handleOpenAddDonor}>Add New Donor</Button>
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Record Payment Dialog */}
      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record Donation</DialogTitle>
            <DialogDescription>
              Recording payment for <strong>{selectedDonor?.name}</strong> ({months[selectedMonthIndex ?? 0]} {selectedYear}).
            </DialogDescription>
          </DialogHeader>
          <Form {...paymentForm}>
            <form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={paymentForm.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount Received</FormLabel>
                      <FormControl><Input type="number" step="0.01" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={paymentForm.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Receipt Date</FormLabel>
                      <FormControl><Input type="date" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={paymentForm.control}
                name="proofUrl"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Proof URL (Optional)</FormLabel>
                    <FormControl><Input placeholder="https://..." {...field} /></FormControl>
                    <FormDescription>Link to an image or document proof.</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={paymentForm.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Memo</FormLabel>
                    <FormControl><Input {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsPaymentDialogOpen(false)}>Cancel</Button>
                <Button type="submit">Confirm Payment</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* View Payment Dialog */}
      <Dialog open={isViewPaymentOpen} onOpenChange={setIsViewPaymentOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Payment Details</DialogTitle>
          </DialogHeader>
          {viewingPayment && (
            <div className="space-y-4 py-4">
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Amount</span>
                <span className="font-bold text-primary">{formatCurrency(viewingPayment.amount)}</span>
              </div>
              <div className="flex justify-between border-b pb-2">
                <span className="text-muted-foreground">Date Received</span>
                <span className="font-medium">
                  {formatDate((viewingPayment.date as any).toDate ? (viewingPayment.date as any).toDate() : new Date(viewingPayment.date))}
                </span>
              </div>
              <div className="space-y-1">
                <span className="text-muted-foreground text-xs block uppercase tracking-wider font-semibold">Memo</span>
                <p className="text-sm bg-muted/50 p-2 rounded-md">{viewingPayment.description}</p>
              </div>
              {viewingPayment.proofUrl && (
                <Button variant="outline" className="w-full" asChild>
                  <a href={viewingPayment.proofUrl} target="_blank" rel="noopener noreferrer">
                    <Eye className="mr-2 h-4 w-4" /> View Proof
                  </a>
                </Button>
              )}
            </div>
          )}
          <DialogFooter>
            <Button className="w-full" onClick={() => setIsViewPaymentOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Import Donors to {selectedYear}</DialogTitle>
            <DialogDescription>Select donors from your system directory to add to this year's tracker.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto space-y-2 py-4">
            {allDonors?.filter(d => !d.activeYears?.includes(selectedYear)).map(donor => (
              <div key={donor.id} className="flex items-center space-x-3 p-2 rounded-md hover:bg-muted/50 border">
                <Checkbox 
                  id={donor.id} 
                  checked={selectedImportIds.includes(donor.id)}
                  onCheckedChange={(checked) => {
                    setSelectedImportIds(prev => 
                      checked ? [...prev, donor.id] : prev.filter(id => id !== donor.id)
                    );
                  }}
                />
                <label htmlFor={donor.id} className="flex-1 cursor-pointer">
                  <div className="text-sm font-medium">{donor.name}</div>
                  <div className="text-[10px] text-muted-foreground">{donor.phone || 'No phone'} • {formatCurrency(donor.monthlyAmount)}/mo</div>
                </label>
              </div>
            ))}
            {allDonors?.filter(d => !d.activeYears?.includes(selectedYear)).length === 0 && (
              <p className="text-center text-xs text-muted-foreground py-10">All existing donors are already enrolled for {selectedYear}.</p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsImportDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleImport} disabled={selectedImportIds.length === 0}>
              Import Selected ({selectedImportIds.length})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Donor Add/Edit Dialog */}
      <Dialog open={isDonorDialogOpen} onOpenChange={setIsDonorDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add Donor' : 'Edit Donor'}</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add' ? `This donor will be automatically enrolled for ${selectedYear}.` : 'Update donor contact and commitment information.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...donorForm}>
            <form onSubmit={donorForm.handleSubmit(onDonorSubmit)} className="space-y-4">
              <FormField
                control={donorForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl><Input placeholder="Jane Doe" {...field} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={donorForm.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl><Input placeholder="+880..." {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={donorForm.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email (Optional)</FormLabel>
                      <FormControl><Input placeholder="jane@example.com" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={donorForm.control}
                name="monthlyAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monthly Commitment (BDT)</FormLabel>
                    <FormControl>
                      <div className="relative">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input type="number" step="0.01" className="pl-9" {...field} />
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsDonorDialogOpen(false)}>Cancel</Button>
                <Button type="submit">{dialogMode === 'add' ? 'Create Donor' : 'Save Changes'}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
