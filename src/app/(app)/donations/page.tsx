'use client';

import { useState, useMemo, useEffect } from 'react';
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
  Users,
  Calendar,
  Download,
  MoreHorizontal,
  Pencil,
  Trash2,
  Loader2,
  CheckCircle2,
  XCircle,
  CircleDashed,
  DollarSign,
  Search,
  ChevronLeft,
  ChevronRight,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedDonor, setSelectedDonor] = useState<Donor | null>(null);
  const [activeTab, setActiveTab] = useState('matrix');
  const [searchTerm, setSearchTerm] = useState('');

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
  const donorsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donors`), orderBy('name', 'asc'));
  }, [firestore, userData?.organizationId]);

  const { data: donors, loading: donorsLoading } = useCollection<Donor>(donorsQuery);

  const donationsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    // We fetch all income for the selected year to build the matrix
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
    if (!donors) return [];

    return donors
      .filter(d => d.name.toLowerCase().includes(searchTerm.toLowerCase()))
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
  }, [donors, donations, searchTerm]);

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

    const donorData = {
      ...values,
      monthlyAmount: Number(values.monthlyAmount),
      organizationId: userData.organizationId,
      status: 'Active',
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), donorData)
        .then(() => {
          toast({ title: 'Donor added' });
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

  const handleDeleteDonor = (donorId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, donorId);
    deleteDoc(docRef)
      .then(() => toast({ title: 'Donor deleted' }))
      .catch((err) => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        }));
      });
  };

  const handleRecordPayment = (donor: Donor, monthIndex: number) => {
    if (!firestore || !userData?.organizationId || !user) return;

    const paymentDate = new Date(selectedYear, monthIndex, 15); // Default to middle of month
    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));

    const incomeData = {
      amount: donor.monthlyAmount,
      date: Timestamp.fromDate(paymentDate),
      description: `Monthly donation for ${months[monthIndex]} ${selectedYear}`,
      category: 'Monthly Donation',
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
        description="Track and manage recurring monthly contributions from your donors."
      >
        <div className="flex items-center gap-2 mr-4">
          <Button variant="outline" size="icon" onClick={() => handleYearChange('prev')}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <div className="px-4 font-bold text-lg">{selectedYear}</div>
          <Button variant="outline" size="icon" onClick={() => handleYearChange('next')}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Button onClick={handleOpenAddDonor}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Donor
        </Button>
      </PageHeader>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <div className="flex justify-between items-center">
          <TabsList>
            <TabsTrigger value="matrix">Donation Matrix</TabsTrigger>
            <TabsTrigger value="donors">Manage Donors</TabsTrigger>
          </TabsList>
          <div className="relative w-[300px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search donor..."
              className="pl-9"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        <TabsContent value="matrix" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg">Yearly Donation Tracker - {selectedYear}</CardTitle>
              <CardDescription>Click on a month to record a donation based on the donor's monthly pledge.</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              {donorsLoading || donationsLoading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
              ) : (
                <Table className="min-w-[1200px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-[180px] sticky left-0 bg-background z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Donor Name</TableHead>
                      <TableHead className="text-right">Monthly</TableHead>
                      {months.map((m) => (
                        <TableHead key={m} className="text-center w-[80px]">{m}</TableHead>
                      ))}
                      <TableHead className="text-right font-bold w-[100px]">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {donationMatrix.map((row) => (
                      <TableRow key={row.donor.id}>
                        <TableCell className="font-medium sticky left-0 bg-background z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                          {row.donor.name}
                          <div className="text-[10px] text-muted-foreground font-normal">{row.donor.phone}</div>
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">{formatCurrency(row.donor.monthlyAmount)}</TableCell>
                        {row.months.map((payment: Income | null, idx: number) => (
                          <TableCell key={idx} className="text-center p-0">
                            {payment ? (
                              <div className="flex flex-col items-center justify-center h-full py-2 bg-primary/5">
                                <CheckCircle2 className="h-5 w-5 text-primary mb-1" />
                                <span className="text-[9px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                              </div>
                            ) : (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="w-full h-12 rounded-none hover:bg-muted"
                                onClick={() => handleRecordPayment(row.donor, idx)}
                                disabled={row.donor.monthlyAmount <= 0}
                              >
                                <CircleDashed className="h-4 w-4 text-muted-foreground opacity-20" />
                              </Button>
                            )}
                          </TableCell>
                        ))}
                        <TableCell className="text-right font-bold text-primary">
                          {formatCurrency(row.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                    {donationMatrix.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={months.length + 3} className="text-center py-10 text-muted-foreground">
                          No donors found. Add a donor to start tracking.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="donors">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Donor Directory</CardTitle>
              <CardDescription>Manage your list of active donors and their committed monthly amounts.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead className="text-right">Monthly Commitment</TableHead>
                    <TableHead className="text-center">Status</TableHead>
                    <TableHead className="w-[80px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {donors?.filter(d => d.name.toLowerCase().includes(searchTerm.toLowerCase())).map((donor) => (
                    <TableRow key={donor.id}>
                      <TableCell className="font-semibold">{donor.name}</TableCell>
                      <TableCell>
                        <div className="text-sm">{donor.phone || '-'}</div>
                        <div className="text-xs text-muted-foreground">{donor.email || '-'}</div>
                      </TableCell>
                      <TableCell className="text-right font-bold">{formatCurrency(donor.monthlyAmount)}</TableCell>
                      <TableCell className="text-center">
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-[10px] font-bold uppercase bg-primary/10 text-primary">
                          {donor.status}
                        </span>
                      </TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => handleOpenEditDonor(donor)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteDonor(donor.id)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {!donors?.length && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">No donors listed.</TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Donor Dialog */}
      <Dialog open={isDonorDialogOpen} onOpenChange={setIsDonorDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add Donor' : 'Edit Donor'}</DialogTitle>
            <DialogDescription>Enter donor details and their monthly commitment amount.</DialogDescription>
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
