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
  Search,
  ChevronLeft,
  ChevronRight,
  ArrowDownToLine,
  Eye,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  Timestamp,
  orderBy,
  increment,
  arrayUnion,
  where,
} from 'firebase/firestore';
import type { Donor, Income, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';

const studentFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  phone: z.string().optional(),
  email: z.string().email('Invalid email.').optional().or(z.literal('')),
  monthlyAmount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
    message: 'Amount must be a positive number.',
  }),
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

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

export default function StudentFeesPage() {
  const { userData, user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isStudentDialogOpen, setIsStudentDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [paymentDialogMode, setPaymentDialogMode] = useState<'add' | 'edit'>('add');
  
  const [selectedStudent, setSelectedStudent] = useState<Donor | null>(null);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Income | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'student' | 'payment', id: string, amount?: number } | null>(null);
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

  const studentForm = useForm<StudentFormValues>({
    resolver: zodResolver(studentFormSchema),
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

  const allStudentsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/donors`), 
      where('type', '==', 'Student'),
      orderBy('name', 'asc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: allStudents, loading: allStudentsLoading } = useCollection<Donor>(allStudentsQuery);

  const activeStudents = useMemo(() => {
    if (!allStudents) return [];
    return allStudents.filter(d => d.activeYears?.includes(selectedYear));
  }, [allStudents, selectedYear]);

  const feesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/income`),
      where('category', '==', 'Student Fees'),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: allIncome, loading: feesLoading } = useCollection<Income>(feesQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const matrix = useMemo(() => {
    return activeStudents
      .filter(d => 
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        d.phone?.includes(searchTerm)
      )
      .map((student) => {
        const row: any = { student, months: Array(12).fill(null), total: 0 };
        const studentPayments = allIncome?.filter((d) => d.donorId === student.id) || [];

        studentPayments.forEach((payment) => {
          const match = payment.description?.match(/\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/);
          if (match) {
            const mStr = match[1];
            const yStr = match[2];
            const mIdx = months.indexOf(mStr);
            if (mIdx !== -1 && Number(yStr) === selectedYear) {
              row.months[mIdx] = payment;
              row.total += payment.amount;
            }
          }
        });

        return row;
      });
  }, [activeStudents, allIncome, searchTerm, selectedYear]);

  const handleOpenAddStudent = () => {
    setDialogMode('add');
    setSelectedStudent(null);
    studentForm.reset({ name: '', phone: '', email: '', monthlyAmount: '0' });
    setIsStudentDialogOpen(true);
  };

  const handleOpenEditStudent = (student: Donor) => {
    setDialogMode('edit');
    setSelectedStudent(student);
    studentForm.reset({
      name: student.name,
      phone: student.phone || '',
      email: student.email || '',
      monthlyAmount: student.monthlyAmount.toString(),
    });
    setIsStudentDialogOpen(true);
  };

  const onStudentSubmit = (values: StudentFormValues) => {
    if (!firestore || !userData?.organizationId) return;

    const studentData: any = {
      ...values,
      monthlyAmount: Number(values.monthlyAmount),
      organizationId: userData.organizationId,
      status: 'Active',
      type: 'Student',
    };

    if (dialogMode === 'add') {
      studentData.activeYears = [selectedYear];
      addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), studentData)
        .then(() => {
          toast({ title: 'Student added' });
          setIsStudentDialogOpen(false);
        });
    } else if (selectedStudent) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, selectedStudent.id);
      updateDoc(docRef, studentData)
        .then(() => {
          toast({ title: 'Student updated' });
          setIsStudentDialogOpen(false);
        });
    }
  };

  const confirmDelete = (type: 'student' | 'payment', id: string, amount?: number) => {
    setDeleteTarget({ type, id, amount });
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteTarget) return;

    if (deleteTarget.type === 'student') {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, deleteTarget.id);
      deleteDoc(docRef).then(() => toast({ title: 'Student removed' }));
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
      toast({ title: 'Students imported' });
      setIsImportDialogOpen(false);
      setSelectedImportIds([]);
    });
  };

  const openRecordPayment = (student: Donor, monthIndex: number) => {
    setPaymentDialogMode('add');
    setSelectedStudent(student);
    setSelectedMonthIndex(monthIndex);
    paymentForm.reset({
      amount: student.monthlyAmount.toString(),
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: `Monthly Fee: ${student.name} (${months[monthIndex]} ${selectedYear})`,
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
    if (!firestore || !userData?.organizationId || !user || !selectedStudent || selectedMonthIndex === null) return;

    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
    const amountNum = Number(values.amount);

    const incomeData: any = {
      amount: amountNum,
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      category: 'Student Fees',
      organizationId: userData.organizationId,
      userId: user.uid,
      donorId: selectedStudent.id,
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
          toast({ title: 'Fee recorded' });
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
          toast({ title: 'Fee updated' });
          setIsPaymentDialogOpen(false);
        });
    }
  };

  return (
    <>
      <PageHeader title="Student Fees" description="Track monthly student fee collections by year.">
        <div className="flex items-center gap-2 mr-4 bg-muted/50 p-1 rounded-lg border">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="px-3 font-bold text-sm">{selectedYear}</div>
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}><ArrowDownToLine className="mr-2 h-4 w-4" /> Import</Button>
        <Button onClick={handleOpenAddStudent}><PlusCircle className="mr-2 h-4 w-4" /> Add Student</Button>
      </PageHeader>

      <Card className="overflow-hidden">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <CardTitle className="text-lg">Fee Matrix - {selectedYear}</CardTitle>
              <CardDescription>Visual tracker for monthly student fees.</CardDescription>
            </div>
            <div className="relative w-full md:w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search students..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto w-full border-t">
            {allStudentsLoading || feesLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-[1400px] text-sm">
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[200px]">Student Name</TableHead>
                    <TableHead className="w-[120px]">Phone</TableHead>
                    <TableHead className="text-right w-[100px]">Monthly Fee</TableHead>
                    {months.map((m) => (
                      <TableHead key={m} className="text-center w-[85px] px-1">{m}</TableHead>
                    ))}
                    <TableHead className="text-right font-bold w-[110px] pr-4">Total</TableHead>
                    <TableHead className="w-[50px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matrix.map((row) => (
                    <TableRow key={row.student.id} className="hover:bg-muted/5 transition-colors group">
                      <TableCell className="font-semibold py-3">
                        {row.student.name}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{row.student.phone || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{formatCurrency(row.student.monthlyAmount)}</TableCell>
                      {row.months.map((payment: Income | null, idx: number) => (
                        <TableCell key={idx} className="text-center p-0 border-x border-muted/10">
                          {payment ? (
                            <button
                              onClick={() => { setViewingPayment(payment); setSelectedStudent(row.student); setSelectedMonthIndex(idx); setIsViewPaymentOpen(true); }}
                              className="flex flex-col items-center justify-center w-full h-14 bg-primary/10 hover:bg-primary/20 transition-colors"
                            >
                              <CheckCircle2 className="h-4 w-4 text-primary mb-0.5" />
                              <span className="text-[10px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                            </button>
                          ) : (
                            <Button
                              variant="ghost"
                              className="w-full h-14 rounded-none hover:bg-muted/50 group/cell"
                              onClick={() => openRecordPayment(row.student, idx)}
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
                            <DropdownMenuItem onClick={() => handleOpenEditStudent(row.student)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete('student', row.student.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                  {matrix.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={17} className="text-center py-20 text-muted-foreground">
                        No students tracked for {selectedYear}. Use "Import" or "Add Student" to get started.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={isViewPaymentOpen} onOpenChange={setIsViewPaymentOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Fee Details</DialogTitle></DialogHeader>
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

      <ProofViewerDialog
        isOpen={isProofViewOpen}
        onOpenChange={setIsProofViewOpen}
        url={viewingPayment?.proofUrl}
      />

      <Dialog open={isPaymentDialogOpen} onOpenChange={setIsPaymentDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{paymentDialogMode === 'add' ? 'Record' : 'Edit'} Payment</DialogTitle>
            <DialogDescription>{selectedStudent?.name} - {months[selectedMonthIndex ?? 0]} {selectedYear}</DialogDescription>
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
              <DialogFooter><Button type="submit">Save Fee</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isStudentDialogOpen} onOpenChange={setIsStudentDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Student</DialogTitle></DialogHeader>
          <Form {...studentForm}>
            <form onSubmit={studentForm.handleSubmit(onStudentSubmit)} className="space-y-4">
              <FormField control={studentForm.control} name="name" render={({ field }) => (
                <FormItem><FormLabel>Student Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={studentForm.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Guardian Phone</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={studentForm.control} name="monthlyAmount" render={({ field }) => (
                  <FormItem><FormLabel>Monthly Fee</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <DialogFooter><Button type="submit">Save Student</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Import Students to {selectedYear}</DialogTitle></DialogHeader>
          <div className="max-h-[400px] overflow-y-auto space-y-2 py-4 text-sm">
            {allStudents?.filter(d => !d.activeYears?.includes(selectedYear)).map(student => (
              <div key={student.id} className="flex items-center space-x-3 p-2 rounded-md border text-sm">
                <Checkbox id={student.id} checked={selectedImportIds.includes(student.id)} onCheckedChange={(checked) => setSelectedImportIds(prev => checked ? [...prev, student.id] : prev.filter(id => id !== student.id))} />
                <label htmlFor={student.id} className="flex-1 cursor-pointer"><strong>{student.name}</strong> • {formatCurrency(student.monthlyAmount)}/mo</label>
              </div>
            ))}
            {allStudents?.filter(d => !d.activeYears?.includes(selectedYear)).length === 0 && (
              <p className="text-center py-4 text-muted-foreground italic">No students available to import.</p>
            )}
          </div>
          <DialogFooter><Button onClick={handleImport} disabled={selectedImportIds.length === 0}>Import ({selectedImportIds.length})</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the {deleteTarget?.type === 'student' ? 'student and all their history' : 'payment record'}. This action cannot be undone.</AlertDialogDescription>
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
