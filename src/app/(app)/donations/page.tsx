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
  Download,
  UserPlus,
  ArrowDownToLine,
  MinusCircle,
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
import { formatCurrency } from '@/lib/utils';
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
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedDonor, setSelectedDonor] = useState<Donor | null>(null);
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

  // Queries
  // Fetch ALL donors for the import list
  const allDonorsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donors`), orderBy('name', 'asc'));
  }, [firestore, userData?.organizationId]);

  const { data: allDonors, loading: allDonorsLoading } = useCollection<Donor>(allDonorsQuery);

  // Filter donors enrolled in the selected year
  const activeDonors = useMemo(() => {
    if (!allDonors) return [];
    return allDonors.filter(d => d.activeYears?.includes(selectedYear));
  }, [allDonors, selectedYear]);

  const donationsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    const startOfYear = new Date(selectedYear, 0, 1);
    const endOfYear = new Date(selectedYear, 11, 31, 23, 59, 59);
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      where('date', '>=', Timestamp.fromDate(startOfYear)),
      where('date', '<=', Timestamp.fromDate(endOfYear))
    );
  }, [firestore, userData?.organizationId, selectedYear]);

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
        const donorDonations = donations?.filter((d) => d.donorId === donor.id) || [];

        donorDonations.forEach((donation) => {
          const date = (donation.date as any).toDate ? (donation.date as any).toDate() : new Date(donation.date);
          const monthIndex = date.getMonth();
          row.months[monthIndex] = donation;
          row.total += donation.amount;
        });

        return row;
      });
  }, [activeDonors, donations, searchTerm]);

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

  const handleRecordPayment = (donor: Donor, monthIndex: number) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const paymentDate = new Date(selectedYear, monthIndex, 15);
    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));

    const incomeData = {
      amount: donor.monthlyAmount,
      date: Timestamp.fromDate(paymentDate),
      description: `Monthly donation: ${donor.name} (${months[monthIndex]} ${selectedYear})`,
      category: 'Donations',
      organizationId: userData.organizationId,
      userId: user.uid,
      donorId: donor.id,
      bankAccountId: cashAccount?.id || '',
    };

    addDoc(collection(firestore, `organizations/${userData.organizationId}/income`), incomeData)
      .then(() => {
        if (cashAccount) {
          updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id), {
            currentBalance: increment(donor.monthlyAmount)
          });
        }
        toast({ title: 'Payment recorded', description: `${donor.name} - ${months[monthIndex]}` });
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
        description="Track recurring contributions. Add donors to this specific year to manage their tracker."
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

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle className="text-lg">Donation Tracker - {selectedYear}</CardTitle>
              <CardDescription>Click a cell to record a committed monthly payment.</CardDescription>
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
        <CardContent className="p-0 overflow-x-auto">
          {allDonorsLoading || donationsLoading ? (
            <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
          ) : (
            <Table className="min-w-[1300px] text-xs">
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead className="w-[180px] sticky left-0 bg-background z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Name</TableHead>
                  <TableHead className="w-[120px]">Phone</TableHead>
                  <TableHead className="text-right w-[100px]">Commitment</TableHead>
                  {months.map((m) => (
                    <TableHead key={m} className="text-center w-[75px] px-1">{m}</TableHead>
                  ))}
                  <TableHead className="text-right font-bold w-[100px] pr-4">Yearly Total</TableHead>
                  <TableHead className="w-[50px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {donationMatrix.map((row) => (
                  <TableRow key={row.donor.id} className="hover:bg-muted/20 transition-colors">
                    <TableCell className="font-semibold sticky left-0 bg-background z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] py-3">
                      {row.donor.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-nowrap">{row.donor.phone || '-'}</TableCell>
                    <TableCell className="text-right text-muted-foreground font-medium">{formatCurrency(row.donor.monthlyAmount)}</TableCell>
                    {row.months.map((payment: Income | null, idx: number) => (
                      <TableCell key={idx} className="text-center p-0 border-x border-muted/20">
                        {payment ? (
                          <div className="flex flex-col items-center justify-center h-12 bg-primary/5">
                            <CheckCircle2 className="h-4 w-4 text-primary mb-0.5" />
                            <span className="text-[8px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                          </div>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="w-full h-12 rounded-none hover:bg-muted group"
                            onClick={() => handleRecordPayment(row.donor, idx)}
                            disabled={row.donor.monthlyAmount <= 0}
                          >
                            <CircleDashed className="h-4 w-4 text-muted-foreground opacity-10 group-hover:opacity-100" />
                          </Button>
                        )}
                      </TableCell>
                    ))}
                    <TableCell className="text-right font-bold text-primary pr-4">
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
                    <TableCell colSpan={months.length + 5} className="text-center py-20 text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <UserPlus className="h-8 w-8 opacity-20" />
                        <p>No donors enrolled for {selectedYear}.</p>
                        <div className="flex gap-2 mt-2">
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
        </CardContent>
      </Card>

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
