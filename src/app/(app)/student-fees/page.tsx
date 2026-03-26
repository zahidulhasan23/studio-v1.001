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
import type { Student, Income, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const monthYearRegex = /\(Fee for (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\)/;

const studentFormSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters.'),
    fatherName: z.string().optional(),
    phone: z.string().optional(),
    monthlyAmount: z.string().refine((val) => !isNaN(Number(val)), {
        message: 'Fee must be a number.',
    }),
    note: z.string().optional(),
    status: z.enum(['Active', 'Inactive']),
    className: z.string().min(1, 'Class name is required'),
    studentId: z.string().optional(),
    classRoll: z.string().optional(),
    address: z.string().optional(),
});

type StudentFormValues = z.infer<typeof studentFormSchema>;

const paymentFormSchema = z.object({
    amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
        message: 'Amount must be a non-negative number.',
    }),
    otherFee: z.string().refine((val) => !isNaN(Number(val)) && Number(val) >= 0, {
      message: 'Other Fee must be a non-negative number.',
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
    const { userData, user, loading: isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const scrollableRef = useRef<HTMLDivElement>(null);

    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
    const [isStudentDialogOpen, setIsStudentDialogOpen] = useState(false);
    const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
    const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
    const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
    const [isProofViewOpen, setIsProofViewOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isStudentDetailsOpen, setIsStudentDetailsOpen] = useState(false);
    const [showFilters, setShowFilters] = useState(false);

    const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
    const [paymentDialogMode, setPaymentDialogMode] = useState<'add' | 'edit'>('add');

    const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
    const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
    const [viewingPayment, setViewingPayment] = useState<Income | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<{ type: 'student' | 'payment', id: string, amount?: number, description?: string } | null>(null);

    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('Active');
    const [classFilter, setClassFilter] = useState('All');
    const [monthFilter, setMonthFilter] = useState('All');
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('All');
    const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);

    const userRole = userData?.role;
    const canManageStudents = userRole === 'Admin' || userRole === 'Global Admin';
    const canRecordPayment = userRole === 'Admin' || userRole === 'Global Admin' || userRole === 'Contributor';
    const canManagePayments = userRole === 'Admin' || userRole === 'Global Admin';

    const studentForm = useForm<StudentFormValues>({
        resolver: zodResolver(studentFormSchema),
        defaultValues: {
            name: '',
            fatherName: '',
            phone: '',
            monthlyAmount: '',
            note: '',
            status: 'Active',
            className: '',
            studentId: '',
            classRoll: '',
            address: '',
        },
    });

    const paymentForm = useForm<PaymentFormValues>({
        resolver: zodResolver(paymentFormSchema),
        defaultValues: {
            amount: '0',
            otherFee: '',
            date: new Date().toISOString().split('T')[0],
            proofUrl: '',
            description: '',
        },
    });

    const allStudentsQuery = useMemoFirebase(() => {
        if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
        return query(
            collection(firestore, `organizations/${userData.organizationId}/donors`),
            orderBy('name', 'asc')
        );
    }, [firestore, userData?.organizationId, user, isUserLoading]);

    const { data: allStudents, isLoading: allStudentsLoading } = useCollection<Student>(allStudentsQuery);

    const activeStudents = useMemo(() => {
        if (!allStudents) return [];
        let filtered = allStudents.filter(s => !s.isTrashed && s.type === 'Student' && s.activeYears?.includes(selectedYear));
        if (statusFilter !== 'All') {
            filtered = filtered.filter(s => (s.status || 'Active') === statusFilter);
        }
        if (classFilter !== 'All') {
            filtered = filtered.filter(s => s.className === classFilter);
        }
        return filtered;
    }, [allStudents, selectedYear, statusFilter, classFilter]);

    const availableToImport = useMemo(() => {
      if (!allStudents) return [];
  
      const activeStudentKeys = new Set(
        activeStudents.map(s => `${s.name}|${s.fatherName || ''}`)
      );
  
      const latestStudentRecords = new Map<string, Student>();
      allStudents
        .filter(s => s.type === 'Student' && !s.isTrashed)
        .forEach(student => {
          const key = `${student.name}|${student.fatherName || ''}`;
          const existing = latestStudentRecords.get(key);
          if (!existing || Math.max(...(student.activeYears || [0])) > Math.max(...(existing.activeYears || [0]))) {
            latestStudentRecords.set(key, student);
          }
        });
  
      const importable = [];
      for (const student of latestStudentRecords.values()) {
          const key = `${student.name}|${student.fatherName || ''}`;
          if (!activeStudentKeys.has(key)) {
              importable.push(student);
          }
      }
      return importable;
    }, [allStudents, activeStudents]);

    const feesQuery = useMemoFirebase(() => {
        if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
        return query(
            collection(firestore, `organizations/${userData.organizationId}/income`),
            orderBy('date', 'desc')
        );
    }, [firestore, userData?.organizationId, user, isUserLoading]);

    const { data: allIncome, isLoading: feesLoading } = useCollection<Income>(feesQuery);

    const bankAccountsQuery = useMemoFirebase(() => {
        if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
        return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
    }, [firestore, userData?.organizationId, user, isUserLoading]);

    const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

    const classNames = useMemo(() => {
        if (!allStudents) return [];
        const classes = allStudents
            .filter(s => s.type === 'Student' && s.activeYears?.includes(selectedYear))
            .map(s => s.className || '');
        return ['All', ...Array.from(new Set(classes)).filter(c => c)];
    }, [allStudents, selectedYear]);

    const feeMatrix = useMemo(() => {
        const studentRows = activeStudents
            .filter(s =>
                s.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                s.studentId?.includes(searchTerm) ||
                s.classRoll?.includes(searchTerm)
            )
            .map((student) => {
                const row: any = { student, months: Array(12).fill(null), total: 0 };
                const studentFees = allIncome?.filter((d) => !d.isTrashed && d.donorId === student.id) || [];

                studentFees.forEach((fee) => {
                    const match = fee.description?.match(monthYearRegex);
                    if (match) {
                        const mStr = match[1];
                        const yStr = match[2];
                        const mIdx = months.indexOf(mStr);
                        if (mIdx !== -1 && Number(yStr) === selectedYear) {
                            row.months[mIdx] = fee;
                            row.total += fee.amount;
                        }
                    }
                });

                return row;
            });

        if (monthFilter !== 'All' && paymentStatusFilter !== 'All') {
            const monthIndex = parseInt(monthFilter, 10);
            return studentRows.filter(row => {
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

        return studentRows;

    }, [activeStudents, allIncome, searchTerm, selectedYear, monthFilter, paymentStatusFilter]);

    const handleOpenAddStudent = () => {
        setDialogMode('add');
        setSelectedStudent(null);
        studentForm.reset({ name: '', fatherName: '', phone: '', monthlyAmount: '', note: '', status: 'Active', className: '', studentId: '', classRoll: '', address: '' });
        setIsStudentDialogOpen(true);
    };

    const handleOpenEditStudent = (student: Student) => {
        setDialogMode('edit');
        setSelectedStudent(student);
        studentForm.reset({
            name: student.name,
            fatherName: student.fatherName || '',
            phone: student.phone || '',
            monthlyAmount: Math.floor(student.monthlyAmount).toString(),
            note: student.note || '',
            status: student.status || 'Active',
            className: student.className || '',
            studentId: student.studentId || '',
            classRoll: student.classRoll || '',
            address: student.address || '',
        });
        setIsStudentDetailsOpen(false);
        setIsStudentDialogOpen(true);
    };

    const onStudentSubmit = (values: StudentFormValues) => {
        if (!firestore || !userData?.organizationId || !user) return;

        if (dialogMode === 'add') {
            const studentData = {
                ...values,
                monthlyAmount: Number(values.monthlyAmount) || 0,
                organizationId: userData.organizationId,
                type: 'Student' as const,
                activeYears: [selectedYear],
            };
            addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), studentData)
                .then((docRef) => {
                    recordAuditLog(firestore, userData.organizationId, {
                        userId: user.uid,
                        userName: userData.name || user.email || 'Admin',
                        action: 'Create',
                        entityType: 'Student',
                        entityId: docRef.id,
                        details: `Added student: ${values.name} (Fee: ${formatCurrency(studentData.monthlyAmount)})`
                    });
                    toast({ title: 'Student added' });
                    setIsStudentDialogOpen(false);
                });
        } else if (selectedStudent) {
            const studentData = {
                ...values,
                monthlyAmount: Number(values.monthlyAmount) || 0,
            };
            const docRef = doc(firestore, `organizations/${userData.organizationId}/donors`, selectedStudent.id);
            updateDoc(docRef, studentData)
                .then(() => {
                    recordAuditLog(firestore, userData.organizationId, {
                        userId: user.uid,
                        userName: userData.name || user.email || 'Admin',
                        action: 'Update',
                        entityType: 'Student',
                        entityId: selectedStudent.id,
                        details: `Updated student info: ${values.name}`
                    });
                    toast({ title: 'Student updated' });
                    setIsStudentDialogOpen(false);
                });
        }
    };

    const confirmDelete = (type: 'student' | 'payment', id: string, amount?: number, description?: string) => {
        setDeleteTarget({ type, id, amount, description });
        setIsDeleteDialogOpen(true);
    };

    const handleDelete = async () => {
        if (!firestore || !userData?.organizationId || !deleteTarget || !user) return;
    
        const { type, id, description: initialDescription } = deleteTarget;
        const orgId = userData.organizationId;
        const userName = userData.name || user.email || 'System';
    
        try {
            if (type === 'student') {
                const student = allStudents?.find(d => d.id === id);
                if (!student) throw new Error('Student not found');
                
                const path = `organizations/${orgId}/donors/${id}`;
                const category = 'Student';
                const identifier = student.name;
                const data = { ...student, description: identifier };
    
                await moveToTrash(firestore, path, category, data, user.uid, userName);
    
                await recordAuditLog(firestore, orgId, {
                    userId: user.uid,
                    userName,
                    action: 'Delete',
                    entityType: 'Student',
                    entityId: id,
                    details: `Moved student to trash: ${identifier}`
                });
    
                toast({ title: 'Student moved to trash' });
            } else { // type === 'payment'
                const payment = allIncome?.find(p => p.id === id);
                if (!payment) throw new Error('Payment not found');
    
                const student = allStudents?.find(d => d.id === payment.donorId);
                const studentName = student ? student.name : 'Unknown Student';
    
                const path = `organizations/${orgId}/income/${id}`;
                const category = 'Student Fee';
                const identifier = initialDescription || payment.description || `Fee for ${studentName}`;
                const data = { ...payment, description: identifier };
    
                await moveToTrash(firestore, path, category, data, user.uid, userName);
                
                await recordAuditLog(firestore, orgId, {
                    userId: user.uid,
                    userName,
                    action: 'Delete',
                    entityType: 'Student Fee',
                    entityId: id,
                    details: `Moved student fee payment to trash: ${identifier}`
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
        if (!firestore || !userData?.organizationId || !allStudents || selectedImportIds.length === 0 || !user) return;

        const studentsToImport = allStudents.filter(student => selectedImportIds.includes(student.id));

        const promises = studentsToImport.map(student => {
            const {
                activeYears,
                id,
                ...rest
            } = student;

            const newStudentData = {
                ...rest,
                activeYears: [selectedYear],
                type: 'Student' as const,
                organizationId: userData.organizationId,
                status: 'Active',
            };

            return addDoc(collection(firestore, `organizations/${userData.organizationId}/donors`), newStudentData);
        });

        Promise.all(promises).then((results) => {
            recordAuditLog(firestore, userData.organizationId, {
                userId: user.uid,
                userName: userData.name || user.email || 'Admin',
                action: 'Create',
                entityType: 'Student',
                entityId: 'Multiple',
                details: `Imported ${results.length} students into year ${selectedYear}`
            });
            toast({ title: 'Students imported' });
            setIsImportDialogOpen(false);
            setSelectedImportIds([]);
        });
    };

    const openRecordPayment = (student: Student, monthIndex: number) => {
        setPaymentDialogMode('add');
        setSelectedStudent(student);
        setSelectedMonthIndex(monthIndex);
        paymentForm.reset({
            amount: Math.floor(student.monthlyAmount || 0).toString(),
            otherFee: '',
            date: new Date().toISOString().split('T')[0],
            proofUrl: '',
            description: '',
        });
        setIsPaymentDialogOpen(true);
    };

    const openEditPayment = () => {
        if (!viewingPayment || !selectedStudent) return;
        setPaymentDialogMode('edit');
        const dateStr = (viewingPayment.date as any).toDate
            ? (viewingPayment.date as any).toDate().toISOString().split('T')[0]
            : new Date(viewingPayment.date).toISOString().split('T')[0];

        const studentMonthlyAmount = selectedStudent.monthlyAmount || 0;
        const paymentAmount = viewingPayment.amount || 0;
        const otherFeeAmount = paymentAmount - studentMonthlyAmount;

        paymentForm.reset({
            amount: Math.floor(studentMonthlyAmount).toString(),
            otherFee: Math.floor(otherFeeAmount).toString(),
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
        const monthlyFee = Number(values.amount) || 0;
        const otherFee = Number(values.otherFee) || 0;
        const totalAmount = monthlyFee + otherFee;

        if (totalAmount <= 0) {
          toast({ title: 'Invalid Amount', description: 'Total payment must be greater than zero.', variant: 'destructive'});
          return;
        }

        const monthYearStr = `(Fee for ${months[selectedMonthIndex]} ${selectedYear})`;
        let description = values.description.trim();
        if (description) {
            if (!description.includes(monthYearStr)) {
                description = `${description} ${monthYearStr}`;
            }
        } else {
            description = `Student fee ${monthYearStr}`;
        }

        const incomeData: any = {
            amount: totalAmount,
            date: Timestamp.fromDate(new Date(values.date)),
            description,
            category: 'Student Fees',
            organizationId: userData.organizationId,
            userId: user.uid,
            donorId: selectedStudent.id,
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
                        entityType: 'Student Fee',
                        entityId: docRef.id,
                        details: `Recorded student fee from ${selectedStudent.name}: ${description} (${formatCurrency(totalAmount)})`
                    });
                    toast({ title: 'Student fee recorded' });
                    setIsPaymentDialogOpen(false);
                });
        } else if (viewingPayment) {
            updateDoc(doc(firestore, `organizations/${userData.organizationId}/income`, viewingPayment.id), incomeData)
                .then(() => {
                    recordAuditLog(firestore, userData.organizationId, {
                        userId: user.uid,
                        userName: userData.name || user.email || 'Admin',
                        action: 'Update',
                        entityType: 'Student Fee',
                        entityId: viewingPayment.id,
                        details: `Updated student fee for ${selectedStudent.name}: ${description}`
                    });
                    toast({ title: 'Student fee updated' });
                    setIsPaymentDialogOpen(false);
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
        setSearchTerm('');
        setStatusFilter('Active');
        setClassFilter('All');
        setMonthFilter('All');
        setPaymentStatusFilter('All');
    };

    const areAllImportsSelected = availableToImport.length > 0 && selectedImportIds.length === availableToImport.length;

    return (
        <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
            <PageHeader title="Student Fees" description="Track student fee payments by year.">
                <div className="flex items-center gap-2">
                    <div className="flex items-center gap-2 mr-2 bg-muted/50 p-1 rounded-lg border">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
                        <div className="px-3 font-bold text-sm">{selectedYear}</div>
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                    {canManageStudents && (
                        <>
                            <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}><ArrowDownToLine className="mr-2 h-4 w-4" /> Import</Button>
                            <Button onClick={handleOpenAddStudent}><PlusCircle className="mr-2 h-4 w-4" /> Add Student</Button>
                        </>
                    )}
                </div>
            </PageHeader>

            <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
                <div className="sticky top-0 z-20 bg-background">
                  <CardHeader className="pb-4">
                      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                          <div>
                              <CardTitle className="text-lg">Student Fee Matrix - {selectedYear}</CardTitle>
                              <CardDescription>Visual tracker for student fee payments.</CardDescription>
                          </div>
                          <div className="flex items-center gap-2">
                              <div className="relative w-full md:w-[300px]">
                                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                  <Input placeholder="Search by name, ID, or roll..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                              </div>
                              <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                                  <Filter className="mr-2 h-4 w-4" />
                                  Filter
                              </Button>
                          </div>
                      </div>
                      <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
                          <div className="flex flex-wrap items-center gap-2 pt-4">
                              <Select value={statusFilter} onValueChange={setStatusFilter}>
                                  <SelectTrigger className="w-[120px] h-9"><SelectValue placeholder="Status" /></SelectTrigger>
                                  <SelectContent>
                                      <SelectItem value="Active">Active</SelectItem>
                                      <SelectItem value="Inactive">Inactive</SelectItem>
                                      <SelectItem value="All">All</SelectItem>
                                  </SelectContent>
                              </Select>
                              <Select value={classFilter} onValueChange={setClassFilter}>
                                  <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Class" /></SelectTrigger>
                                  <SelectContent>
                                      {classNames.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                                  </SelectContent>
                              </Select>
                              <Select value={monthFilter} onValueChange={(value) => {
                                  setMonthFilter(value);
                                  if (value === 'All') {
                                      setPaymentStatusFilter('All');
                                  }
                              }}>
                                  <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Month" /></SelectTrigger>
                                  <SelectContent>
                                      <SelectItem value="All">All Months</SelectItem>
                                      {months.map((m, idx) => (
                                          <SelectItem key={idx} value={idx.toString()}>{m}</SelectItem>
                                      ))}
                                  </SelectContent>
                              </Select>
                              <Select value={paymentStatusFilter} onValueChange={setPaymentStatusFilter} disabled={monthFilter === 'All'}>
                                  <SelectTrigger className="w-[140px] h-9"><SelectValue placeholder="Payment Status" /></SelectTrigger>
                                  <SelectContent>
                                      <SelectItem value="All">All Statuses</SelectItem>
                                      <SelectItem value="Paid">Paid</SelectItem>
                                      <SelectItem value="Unpaid">Unpaid</SelectItem>
                                  </SelectContent>
                              </Select>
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
                        {allStudentsLoading || feesLoading ? (
                            <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
                        ) : (
                            <Table className="min-w-max text-sm">
                                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                                    <TableRow className="bg-muted/30">
                                        <TableHead className="max-w-[120px] px-4 bg-background">ID</TableHead>
                                        <TableHead className="w-auto whitespace-nowrap px-4 bg-background">Name</TableHead>
                                        <TableHead className="max-w-[100px] bg-background">Status</TableHead>
                                        <TableHead className="max-w-[120px] bg-background">Class</TableHead>
                                        <TableHead className="max-w-[80px] bg-background">Roll #</TableHead>
                                        <TableHead className="text-right max-w-[100px] bg-background">Monthly Fee</TableHead>
                                        {months.map((m) => (
                                            <TableHead key={m} className="text-center w-auto px-4 bg-background">{m}</TableHead>
                                        ))}
                                        <TableHead className="text-right font-bold w-[110px] pr-4 bg-background">Total Paid</TableHead>
                                        <TableHead className="max-w-[50px] bg-background"></TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {feeMatrix.map((row) => (
                                        <TableRow key={row.student.id} className={`hover:bg-muted/5 transition-colors group ${row.student.status === 'Inactive' ? 'opacity-50' : ''}`}>
                                            <TableCell className="text-muted-foreground whitespace-nowrap px-4">{row.student.studentId || '-'}</TableCell>
                                            <TableCell className="font-semibold py-3 whitespace-nowrap">
                                                <button onClick={() => {setSelectedStudent(row.student); setIsStudentDetailsOpen(true);}} className="hover:underline text-left">
                                                    {row.student.name}
                                                </button>
                                            </TableCell>
                                            <TableCell>
                                                <span className={`px-2 py-1 rounded-full text-xs font-semibold ${row.student.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                                    {row.student.status}
                                                </span>
                                            </TableCell>
                                            <TableCell className="text-muted-foreground whitespace-nowrap">{row.student.className}</TableCell>
                                            <TableCell className="text-muted-foreground whitespace-nowrap">{row.student.classRoll || '-'}</TableCell>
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
                                                            disabled={row.student.status === 'Inactive' || !canRecordPayment}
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
                                                {canManageStudents && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuItem onClick={() => handleOpenEditStudent(row.student)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                                            <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete('student', row.student.id, undefined, row.student.name)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                    {feeMatrix.length === 0 && (
                                        <TableRow>
                                            <TableCell colSpan={20} className="text-center py-20 text-muted-foreground">
                                                No {statusFilter.toLowerCase()} students found for {selectedYear}.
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
                        <DialogTitle>Fee Payment Details</DialogTitle>
                        <DialogDescription>Details of a student's fee payment.</DialogDescription>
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

            <Dialog open={isStudentDetailsOpen} onOpenChange={setIsStudentDetailsOpen}>
              <DialogContent className="max-w-lg">
                  <DialogHeader>
                      <DialogTitle>{selectedStudent?.name}</DialogTitle>
                      <DialogDescription>Details of this student.</DialogDescription>
                  </DialogHeader>
                  {selectedStudent && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                          <div><strong>Status:</strong> <span className={`px-2 py-1 rounded-full text-xs font-semibold ${selectedStudent.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>{selectedStudent.status}</span></div>
                          <div><strong>Father's Name:</strong> {selectedStudent.fatherName || '-'}</div>
                          <div><strong>Phone:</strong> {selectedStudent.phone || '-'}</div>
                          <div><strong>Monthly Fee:</strong> {formatCurrency(selectedStudent.monthlyAmount)}</div>
                          <div><strong>Class:</strong> {selectedStudent.className}</div>
                          <div><strong>Student ID:</strong> {selectedStudent.studentId || '-'}</div>
                          <div><strong>Class Roll:</strong> {selectedStudent.classRoll || '-'}</div>
                          <div className="md:col-span-2"><strong>Address:</strong> {selectedStudent.address || '-'}</div>
                          <div className="md:col-span-2"><strong>Note:</strong> {selectedStudent.note || '-'}</div>
                      </div>
                  )}
                  <DialogFooter>
                    {canManageStudents && (
                      <Button onClick={() => handleOpenEditStudent(selectedStudent!)}>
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
                        <DialogTitle>{paymentDialogMode === 'add' ? 'Record' : 'Edit'} Fee Payment</DialogTitle>
                        <DialogDescription>{selectedStudent?.name} - {months[selectedMonthIndex ?? 0]} {selectedYear}</DialogDescription>
                    </DialogHeader>
                    {canRecordPayment && (
                        <Form {...paymentForm}>
                            <form onSubmit={paymentForm.handleSubmit(onPaymentSubmit)} className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <FormField control={paymentForm.control} name="amount" render={({ field }) => (
                                        <FormItem><FormLabel>Monthly Fee</FormLabel><FormControl><Input type="number" step="1" readOnly className="bg-muted/50" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                                    )} />
                                    <FormField control={paymentForm.control} name="otherFee" render={({ field }) => (
                                      <FormItem><FormLabel>Other Fees</FormLabel><FormControl><Input type="number" step="1" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                                    )} />
                                </div>
                                <FormField control={paymentForm.control} name="date" render={({ field }) => (
                                    <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={paymentForm.control} name="description" render={({ field }) => (
                                    <FormItem><FormLabel>Memo</FormLabel><FormControl><Input placeholder="e.g., Exam fee, book fee" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={paymentForm.control} name="proofUrl" render={({ field }) => (
                                    <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <DialogFooter><Button type="submit">Save Payment</Button></DialogFooter>
                            </form>
                        </Form>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={isStudentDialogOpen} onOpenChange={setIsStudentDialogOpen}>
              {canManageStudents && (
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Student</DialogTitle>
                        <DialogDescription>Add a new student or edit an existing one.</DialogDescription>
                    </DialogHeader>
                    <Form {...studentForm}>
                        <form onSubmit={studentForm.handleSubmit(onStudentSubmit)} className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                                <FormField control={studentForm.control} name="name" render={({ field }) => (
                                    <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input placeholder="e.g. John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                                <FormField control={studentForm.control} name="fatherName" render={({ field }) => (
                                    <FormItem><FormLabel>Father's Name</FormLabel><FormControl><Input placeholder="e.g. Richard Roe" {...field} /></FormControl><FormMessage /></FormItem>
                                )} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <FormField control={studentForm.control} name="studentId" render={({ field }) => (
                                <FormItem><FormLabel>Student ID</FormLabel><FormControl><Input placeholder="Unique ID" {...field} /></FormControl><FormMessage /></FormItem>
                              )} />
                              <FormField control={studentForm.control} name="phone" render={({ field }) => (
                                  <FormItem><FormLabel>Phone Number</FormLabel><FormControl><Input placeholder="+1234567890" {...field} /></FormControl><FormMessage /></FormItem>
                              )} />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                              <FormField control={studentForm.control} name="className" render={({ field }) => (
                                <FormItem><FormLabel>Class</FormLabel><FormControl><Input placeholder="e.g. Class 5" {...field} /></FormControl><FormMessage /></FormItem>
                              )} />
                              <FormField control={studentForm.control} name="classRoll" render={({ field }) => (
                                <FormItem><FormLabel>Class Roll</FormLabel><FormControl><Input placeholder="e.g. 10" {...field} /></FormControl><FormMessage /></FormItem>
                              )} />
                            </div>
                            <FormField control={studentForm.control} name="monthlyAmount" render={({ field }) => (
                                <FormItem><FormLabel>Monthly Fee</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={studentForm.control} name="address" render={({ field }) => (
                              <FormItem><FormLabel>Address</FormLabel><FormControl><Textarea placeholder="Enter full address" {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <FormField control={studentForm.control} name="status" render={({ field }) => (
                                <FormItem><FormLabel>Status</FormLabel>
                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                    <FormControl><SelectTrigger><SelectValue placeholder="Select status" /></SelectTrigger></FormControl>
                                    <SelectContent>
                                    <SelectItem value="Active">Active</SelectItem>
                                    <SelectItem value="Inactive">Inactive</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FormMessage />
                                </FormItem>
                            )} />
                            <FormField control={studentForm.control} name="note" render={({ field }) => (
                                <FormItem><FormLabel>Note</FormLabel><FormControl><Textarea placeholder="Any relevant notes..." {...field} /></FormControl><FormMessage /></FormItem>
                            )} />
                            <DialogFooter><Button type="submit">Save Student</Button></DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
              )}
            </Dialog>

            <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
              {canManageStudents && (
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle>Import Students to {selectedYear}</DialogTitle>
                    <DialogDescription>Select students from previous years to import into the current year.</DialogDescription>
                  </DialogHeader>
                  <div className="max-h-[400px] overflow-y-auto space-y-2 py-4 text-sm">
                    <div className="flex items-center space-x-3 p-2 rounded-md border text-sm bg-muted/50">
                        <Checkbox id="select-all-import-students" checked={areAllImportsSelected} onCheckedChange={handleSelectAllImport} />
                        <label htmlFor="select-all-import-students" className="flex-1 cursor-pointer font-semibold">Select All</label>
                    </div>
                    {availableToImport.map(student => (
                      <div key={student.id} className="flex items-center space-x-3 p-2 rounded-md border text-sm">
                        <Checkbox id={`import-${student.id}`} checked={selectedImportIds.includes(student.id)} onCheckedChange={(checked) => setSelectedImportIds(prev => checked ? [...prev, student.id] : prev.filter(id => id !== student.id))} />
                        <label htmlFor={`import-${student.id}`} className="flex-1 cursor-pointer"><strong>{student.name}</strong><span className="text-muted-foreground text-xs ml-2">({student.fatherName || 'N/A'})</span></label>
                      </div>
                    ))}
                    {availableToImport.length === 0 && (
                      <p className="text-center py-4 text-muted-foreground italic">No students available to import.</p>
                    )}
                  </div>
                  <DialogFooter><Button onClick={handleImport} disabled={selectedImportIds.length === 0}>Import ({selectedImportIds.length})</Button></DialogFooter>
                </DialogContent>
              )}
            </Dialog>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
              {canManagePayments && (
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action will move the {deleteTarget?.type === 'student' ? 'student' : 'payment record'} to the trash. It can be restored within 30 days.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Move to Trash</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
              )}
            </AlertDialog>
        </div>
    );
}
