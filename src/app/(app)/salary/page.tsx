'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
import type { Employee, Expense, BankAccount } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const numberRegex = /^-?\d+$/;
const monthYearRegex = /\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/;

const employeeFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  position: z.string().optional(),
  phone: z.string().optional(),
  monthlySalary: z.string().refine((val) => !isNaN(Number(val)) && numberRegex.test(val), {
    message: 'Amount must be a whole number.',
  }),
  note: z.string().optional(),
  status: z.enum(['Active', 'Inactive']),
});

type EmployeeFormValues = z.infer<typeof employeeFormSchema>;

const paymentFormSchema = z.object({
  amount: z.string(),
  bonus: z.string().optional(),
  date: z.string(),
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal('')),
  description: z.string(),
});

type PaymentFormValues = z.infer<typeof paymentFormSchema>;

const months = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

function PaymentForm({ form, onSubmit, isLoading }: { form: any, onSubmit: (values: PaymentFormValues) => void, isLoading: boolean }) {
  const bonusValue = useWatch({ control: form.control, name: 'bonus' });
  const monthlySalary = form.getValues('amount');

  const totalAmount = useMemo(() => {
    const salary = Number(monthlySalary) || 0;
    const bonus = Number(bonusValue) || 0;
    return salary + bonus;
  }, [monthlySalary, bonusValue]);

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
            <FormField control={form.control} name="amount" render={({ field }) => (
                <FormItem>
                <FormLabel>Monthly Salary</FormLabel>
                <div className="relative">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">BDT</span>
                    <FormControl><Input type="number" readOnly className="bg-muted/50 pl-12" placeholder="0" {...field} /></FormControl>
                </div>
                <FormMessage />
                </FormItem>
            )} />
            <FormField control={form.control} name="bonus" render={({ field }) => (
                <FormItem>
                <FormLabel>Bonus</FormLabel>
                 <div className="relative">
                    <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">BDT</span>
                    <FormControl><Input type="number" step="1" className="pl-12" placeholder="0" {...field} /></FormControl>
                </div>
                <FormMessage />
                </FormItem>
            )} />
        </div>

        <div className="font-bold text-lg text-right">Total: <span className="text-primary">{formatCurrency(totalAmount)}</span></div>

        <FormField control={form.control} name="date" render={({ field }) => (
            <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="description" render={({ field }) => (
          <FormItem><FormLabel>Memo</FormLabel><FormControl><Input placeholder="e.g., Monthly salary" {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <FormField control={form.control} name="proofUrl" render={({ field }) => (
          <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem>
        )} />
        <DialogFooter><Button type="submit" disabled={isLoading}>{isLoading ? <Loader2 className="h-4 w-4 animate-spin"/> : 'Save Monthly Salary'}</Button></DialogFooter>
      </form>
    </Form>
  );
}

export default function MonthlySalariesPage() {
  const { userData, user, loading: isUserLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [isEmployeeDialogOpen, setIsEmployeeDialogOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isPaymentDialogOpen, setIsPaymentDialogOpen] = useState(false);
  const [isViewPaymentOpen, setIsViewPaymentOpen] = useState(false);
  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isEmployeeDetailsOpen, setIsEmployeeDetailsOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [paymentDialogMode, setPaymentDialogMode] = useState<'add' | 'edit'>('add');

  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);
  const [viewingPayment, setViewingPayment] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'employee' | 'payment', id: string, amount?: number, description?: string } | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('Active');
  const [monthFilter, setMonthFilter] = useState('All');
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('All');
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const userRole = userData?.role;
  const canAddEmployee = userRole === 'Admin' || userRole === 'Global Admin';
  const canEditEmployee = userRole === 'Admin' || userRole === 'Global Admin';
  const canDeleteEmployee = userRole === 'Global Admin';
  const canAddPayment = userRole === 'Contributor' || userRole === 'Admin' || userRole === 'Global Admin';
  const canEditPayment = userRole === 'Admin' || userRole === 'Global Admin';
  const canDeletePayment = userRole === 'Global Admin';

  const employeeForm = useForm<EmployeeFormValues>({
    resolver: zodResolver(employeeFormSchema),
    defaultValues: {
      name: '',
      position: '',
      phone: '',
      monthlySalary: '',
      note: '',
      status: 'Active',
    },
  });

  const paymentForm = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentFormSchema),
    defaultValues: {
      amount: '',
      bonus: '0',
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: '',
    },
  });

  const allEmployeesQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/employees`),
      orderBy('name', 'asc')
    );
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: allEmployees, isLoading: allEmployeesLoading } = useCollection<Employee>(allEmployeesQuery);

  const activeEmployees = useMemo(() => {
    if (!allEmployees) return [];
    let filtered = allEmployees.filter(d => !d.isTrashed && d.type === 'Employee' && d.activeYears?.includes(selectedYear));
    if (statusFilter !== 'All') {
      filtered = filtered.filter(d => (d.status || 'Active') === statusFilter);
    }
    return filtered;
  }, [allEmployees, selectedYear, statusFilter]);
  
  const availableToImport = useMemo(() => {
    if (!allEmployees) return [];

    const activeEmployeeKeys = new Set(
      activeEmployees.map(d => `${d.name}|${d.position || ''}`)
    );

    const latestEmployeeRecords = new Map<string, Employee>();
    allEmployees
      .filter(d => d.type === 'Employee' && !d.isTrashed)
      .forEach(employee => {
        const key = `${employee.name}|${employee.position || ''}`;
        const existing = latestEmployeeRecords.get(key);
        if (!existing || Math.max(...(employee.activeYears || [0])) > Math.max(...(existing.activeYears || [0]))) {
          latestEmployeeRecords.set(key, employee);
        }
      });

    const importable = [];
    for (const employee of latestEmployeeRecords.values()) {
        const key = `${employee.name}|${employee.position || ''}`;
        if (!activeEmployeeKeys.has(key)) {
            importable.push(employee);
        }
    }
    return importable;
  }, [allEmployees, activeEmployees]);

  const salariesQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/expenses`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: allExpenses, isLoading: salariesLoading } = useCollection<Expense>(salariesQuery);

  const bankAccountsQuery = useMemoFirebase(() => {
    if (isUserLoading || !firestore || !userData?.organizationId || !user) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId, user, isUserLoading]);

  const { data: bankAccounts } = useCollection<BankAccount>(bankAccountsQuery);

  const salaryMatrix = useMemo(() => {
    const employeeRows = activeEmployees
      .filter(d => 
        d.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        d.phone?.includes(searchTerm)
      )
      .map((employee) => {
        const row: any = { employee, months: Array(12).fill(null), total: 0 };
        const employeeSalaries = allExpenses?.filter((d) => !d.isTrashed && d.employeeId === employee.id) || [];

        employeeSalaries.forEach((salary) => {
          const match = salary.description?.match(monthYearRegex);
          if (match) {
            const mStr = match[1];
            const yStr = match[2];
            const mIdx = months.indexOf(mStr);
            if (mIdx !== -1 && Number(yStr) === selectedYear) {
              row.months[mIdx] = salary;
              row.total += salary.amount;
            }
          }
        });

        return row;
      });

    if (monthFilter !== 'All' && paymentStatusFilter !== 'All') {
      const monthIndex = parseInt(monthFilter, 10);
      return employeeRows.filter(row => {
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

    return employeeRows;

  }, [activeEmployees, allExpenses, searchTerm, selectedYear, monthFilter, paymentStatusFilter]);

  const handleOpenAddEmployee = () => {
    setDialogMode('add');
    setSelectedEmployee(null);
    employeeForm.reset({ name: '', position: '', phone: '', monthlySalary: '', note: '', status: 'Active' });
    setIsEmployeeDialogOpen(true);
  };

  const handleOpenEditEmployee = (employee: Employee) => {
    setDialogMode('edit');
    setSelectedEmployee(employee);
    employeeForm.reset({
      name: employee.name,
      position: employee.position || '',
      phone: employee.phone || '',
      monthlySalary: Math.floor(employee.monthlySalary).toString(),
      note: employee.note || '',
      status: employee.status || 'Active',
    });
    setIsEmployeeDetailsOpen(false);
    setIsEmployeeDialogOpen(true);
  };

  const onEmployeeSubmit = (values: EmployeeFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    if (dialogMode === 'add' && !canAddEmployee) {
        toast({ title: 'Unauthorized', description: "You don't have permission to add employees.", variant: 'destructive' });
        return;
    }
    if (dialogMode === 'edit' && !canEditEmployee) {
        toast({ title: 'Unauthorized', description: "You don't have permission to edit employees.", variant: 'destructive' });
        return;
    }

    if (dialogMode === 'add') {
      const employeeData = {
        ...values,
        monthlySalary: Number(values.monthlySalary) || 0,
        organizationId: userData.organizationId,
        type: 'Employee' as const,
        activeYears: [selectedYear],
      };
      addDoc(collection(firestore, `organizations/${userData.organizationId}/employees`), employeeData)
        .then((docRef) => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Create',
            entityType: 'Monthly Employee',
            entityId: docRef.id,
            details: `Added monthly employee: ${values.name} (Pledge: ${formatCurrency(employeeData.monthlySalary)})`
          });
          toast({ title: 'Monthly employee added' });
          setIsEmployeeDialogOpen(false);
        });
    } else if (selectedEmployee) {
      const employeeData = {
        ...values,
        monthlySalary: Number(values.monthlySalary) || 0,
      };
      const docRef = doc(firestore, `organizations/${userData.organizationId}/employees`, selectedEmployee.id);
      updateDoc(docRef, employeeData)
        .then(() => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'Monthly Employee',
            entityId: selectedEmployee.id,
            details: `Updated monthly employee info: ${values.name}`
          });
          toast({ title: 'Monthly employee updated' });
          setIsEmployeeDialogOpen(false);
        });
    }
  };

  const confirmDelete = (type: 'employee' | 'payment', id: string, amount?: number, description?: string) => {
    setDeleteTarget({ type, id, amount, description });
    setIsDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!firestore || !userData?.organizationId || !deleteTarget || !user) return;

    const { type, id, amount, description } = deleteTarget;
    if (type === 'employee' && !canDeleteEmployee) {
        toast({ title: 'Unauthorized', description: "You don't have permission to delete employees.", variant: 'destructive' });
        return;
    }
    if (type === 'payment' && !canDeletePayment) {
        toast({ title: 'Unauthorized', description: "You don't have permission to delete payments.", variant: 'destructive' });
        return;
    }

    const orgId = userData.organizationId;
    const userName = userData.name || user.email || 'Admin';

    try {
        if (type === 'employee') {
            const employee = allEmployees?.find(d => d.id === id);
            if (!employee) throw new Error('Employee not found');
            
            const path = `organizations/${orgId}/employees/${id}`;
            const data = { ...employee, category: 'Monthly Employee', description: `${employee.name} (Monthly Employee)` };

            await moveToTrash(firestore, path, 'Monthly Salary', data, user.uid, userName);

            await recordAuditLog(firestore, orgId, {
                userId: user.uid,
                userName,
                action: 'Delete',
                entityType: 'Monthly Salary',
                entityId: id,
                details: `Moved monthly employee to trash: ${employee.name}`
            });

            toast({ title: 'Monthly employee moved to trash' });
        } else {
            const payment = allExpenses?.find(p => p.id === id);
            if (!payment) throw new Error('Payment not found');

            const employee = allEmployees?.find(d => d.id === payment.employeeId);
            const employeeName = employee ? employee.name : 'Unknown Employee';

            const path = `organizations/${orgId}/expenses/${id}`;
            const data = { ...payment, category: 'Monthly Salary Payment', description: `${description} (${employeeName})` };

            await moveToTrash(firestore, path, 'Monthly Salary', data, user.uid, userName);
            
            await recordAuditLog(firestore, orgId, {
                userId: user.uid,
                userName,
                action: 'Delete',
                entityType: 'Monthly Salary',
                entityId: id,
                details: `Moved monthly salary payment to trash: ${description} for ${employeeName}`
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
    if (!firestore || !userData?.organizationId || !allEmployees || selectedImportIds.length === 0 || !user) return;
    if (!canAddEmployee) {
        toast({ title: 'Unauthorized', description: "You don't have permission to import employees.", variant: 'destructive' });
        return;
    }

    const employeesToImport = allEmployees.filter(employee => selectedImportIds.includes(employee.id));

    const promises = employeesToImport.map(employee => {
      const {
        activeYears,
        id,
        ...rest
      } = employee;

      const newEmployeeData = {
        ...rest,
        activeYears: [selectedYear],
        type: 'Employee' as const,
        organizationId: userData.organizationId,
        status: 'Active',
      };

      return addDoc(collection(firestore, `organizations/${userData.organizationId}/employees`), newEmployeeData);
    });

    Promise.all(promises).then((results) => {
      recordAuditLog(firestore, userData.organizationId, {
        userId: user.uid,
        userName: userData.name || user.email || 'Admin',
        action: 'Create',
        entityType: 'Monthly Employee',
        entityId: 'Multiple',
        details: `Imported ${results.length} monthly employees into year ${selectedYear}`
      });
      toast({ title: 'Monthly employees imported' });
      setIsImportDialogOpen(false);
      setSelectedImportIds([]);
    });
  };

  const openRecordPayment = (employee: Employee, monthIndex: number) => {
    setPaymentDialogMode('add');
    setSelectedEmployee(employee);
    setSelectedMonthIndex(monthIndex);
    paymentForm.reset({
      amount: Math.floor(employee.monthlySalary || 0).toString(),
      bonus: '0',
      date: new Date().toISOString().split('T')[0],
      proofUrl: '',
      description: '',
    });
    setIsPaymentDialogOpen(true);
  };

  const openEditPayment = () => {
    if (!viewingPayment || !selectedEmployee) return;
    setPaymentDialogMode('edit');
    const dateStr = (viewingPayment.date as any).toDate
      ? (viewingPayment.date as any).toDate().toISOString().split('T')[0]
      : new Date(viewingPayment.date).toISOString().split('T')[0];

    const salary = selectedEmployee.monthlySalary;
    const bonus = viewingPayment.amount - salary;

    paymentForm.reset({
      amount: Math.floor(salary).toString(),
      bonus: Math.floor(bonus).toString(),
      date: dateStr,
      proofUrl: viewingPayment.proofUrl || '',
      description: viewingPayment.description,
    });
    setIsViewPaymentOpen(false);
    setIsPaymentDialogOpen(true);
  };

  const onPaymentSubmit = async (values: PaymentFormValues) => {
    if (!firestore || !userData?.organizationId || !user || !selectedEmployee || selectedMonthIndex === null) return;
    if (paymentDialogMode === 'add' && !canAddPayment) {
        toast({ title: 'Unauthorized', description: "You don't have permission to add payments.", variant: 'destructive' });
        return;
    }
    if (paymentDialogMode === 'edit' && !canEditPayment) {
        toast({ title: 'Unauthorized', description: "You don't have permission to edit payments.", variant: 'destructive' });
        return;
    }
    
    setIsSubmitting(true);

    const cashAccount = bankAccounts?.find(a => a.accountName.toLowerCase().includes('cash'));
    const salary = Number(values.amount) || 0;
    const bonus = Number(values.bonus) || 0;
    const totalAmount = salary + bonus;

    const monthYearStr = `(${months[selectedMonthIndex]} ${selectedYear})`;
    let description = values.description.trim();
    if (description) {
      if (!description.includes(monthYearStr)) {
        description = `${description} ${monthYearStr}`;
      }
    } else {
      description = `Monthly salary ${monthYearStr}`;
    }

    const expenseData: any = {
      amount: totalAmount,
      date: Timestamp.fromDate(new Date(values.date)),
      description,
      category: 'Monthly Salary',
      organizationId: userData.organizationId,
      userId: user.uid,
      employeeId: selectedEmployee.id,
      bankAccountId: cashAccount?.id || '',
      proofUrl: values.proofUrl || '',
    };

    try {
        if (paymentDialogMode === 'add') {
        const docRef = await addDoc(collection(firestore, `organizations/${userData.organizationId}/expenses`), expenseData);
        await recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Create',
            entityType: 'Monthly Salary',
            entityId: docRef.id,
            details: `Recorded monthly salary payment for ${selectedEmployee.name}: ${description} (${formatCurrency(totalAmount)})`
        });
        toast({ title: 'Monthly salary recorded' });
        } else if (viewingPayment) {
        await updateDoc(doc(firestore, `organizations/${userData.organizationId}/expenses`, viewingPayment.id), expenseData);
        await recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'Monthly Salary',
            entityId: viewingPayment.id,
            details: `Updated monthly salary payment for ${selectedEmployee.name}: ${description}`
        });
        toast({ title: 'Monthly salary updated' });
        }
        setIsPaymentDialogOpen(false);
    } catch (err) {
        console.error(err);
        toast({ title: 'An error occurred', description: 'Could not save the payment.', variant: 'destructive' });
    } finally {
        setIsSubmitting(false);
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
    setSearchTerm('');
  };

  const areAllImportsSelected = availableToImport.length > 0 && selectedImportIds.length === availableToImport.length;

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader title="Monthly Salaries" description="Track recurring salaries by year.">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 mr-2 bg-muted/50 p-1 rounded-lg border">
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <div className="px-3 font-bold text-sm">{selectedYear}</div>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSelectedYear(y => y + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          {canAddEmployee && (
            <>
              <Button variant="outline" onClick={() => setIsImportDialogOpen(true)}><ArrowDownToLine className="mr-2 h-4 w-4" /> Import</Button>
              <Button onClick={handleOpenAddEmployee}><PlusCircle className="mr-2 h-4 w-4" /> Add Monthly Employee</Button>
            </>
          )}
        </div>
      </PageHeader>

      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-lg">Monthly Salary Matrix - {selectedYear}</CardTitle>
                <CardDescription>Visual tracker for monthly salaries.</CardDescription>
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
              <div className="flex items-center gap-2 pt-4">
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
            {allEmployeesLoading || salariesLoading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="min-w-max text-sm">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-auto whitespace-nowrap px-4 bg-background">Name</TableHead>
                    <TableHead className="max-w-[100px] bg-background">Status</TableHead>
                    <TableHead className="max-w-[150px] bg-background">Position</TableHead>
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
                  {salaryMatrix.map((row) => (
                    <TableRow key={row.employee.id} className={`hover:bg-muted/5 transition-colors group ${row.employee.status === 'Inactive' ? 'opacity-50' : ''}`}>
                      <TableCell className="font-semibold py-3 whitespace-nowrap">
                        <button onClick={() => {setSelectedEmployee(row.employee); setIsEmployeeDetailsOpen(true);}} className="hover:underline text-left">
                          {row.employee.name}
                        </button>
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${row.employee.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                          {row.employee.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{row.employee.position || '-'}</TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">{row.employee.phone || '-'}</TableCell>
                      <TableCell className="text-right text-muted-foreground">{formatCurrency(row.employee.monthlySalary)}</TableCell>
                      {row.months.map((payment: Expense | null, idx: number) => (
                        <TableCell key={idx} className="text-center p-0 border-x border-muted/10">
                          {payment ? (
                            <button
                              onClick={() => { setViewingPayment(payment); setSelectedEmployee(row.employee); setSelectedMonthIndex(idx); setIsViewPaymentOpen(true); }}
                              className="flex flex-col items-center justify-center w-full h-14 bg-primary/10 hover:bg-primary/20 transition-colors"
                            >
                              <CheckCircle2 className="h-4 w-4 text-primary mb-0.5" />
                              <span className="text-[10px] font-bold text-primary">{formatCurrency(payment.amount)}</span>
                            </button>
                          ) : (
                            <Button
                              variant="ghost"
                              className="w-full h-14 rounded-none hover:bg-muted/50 group/cell"
                              onClick={() => openRecordPayment(row.employee, idx)}
                              disabled={row.employee.status === 'Inactive' || !canAddPayment}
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
                        {(canEditEmployee || canDeleteEmployee) && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    {canEditEmployee && <DropdownMenuItem onClick={() => handleOpenEditEmployee(row.employee)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                                    {canDeleteEmployee && <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete('employee', row.employee.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {salaryMatrix.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={18} className="text-center py-20 text-muted-foreground">
                        No {statusFilter.toLowerCase()} monthly employees found for {selectedYear}.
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
            <DialogDescription>View the details of a monthly salary payment.</DialogDescription>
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
                {(canEditPayment || canDeletePayment) && (
                    <div className="grid grid-cols-2 gap-2 pt-4">
                        {canEditPayment && <Button variant="outline" onClick={openEditPayment}><Pencil className="mr-2 h-4 w-4" /> Edit</Button>}
                        {canDeletePayment && <Button variant="destructive" onClick={() => confirmDelete('payment', viewingPayment.id, viewingPayment.amount, viewingPayment.description)}><Trash2 className="mr-2 h-4 w-4" /> Delete</Button>}
                    </div>
                )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={isEmployeeDetailsOpen} onOpenChange={setIsEmployeeDetailsOpen}>
        <DialogContent className="max-w-lg">
            <DialogHeader>
                <DialogTitle>{selectedEmployee?.name}</DialogTitle>
                <DialogDescription>View the details of a monthly employee.</DialogDescription>
            </DialogHeader>
            {selectedEmployee && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                    <div><strong>Status:</strong> <span className={`px-2 py-1 rounded-full text-xs font-semibold ${selectedEmployee.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>{selectedEmployee.status}</span></div>
                    <div><strong>Position:</strong> {selectedEmployee.position || '-'}</div>
                    <div><strong>Phone:</strong> {selectedEmployee.phone || '-'}</div>
                    <div><strong>Monthly Pledge:</strong> {formatCurrency(selectedEmployee.monthlySalary)}</div>
                    <div className="md:col-span-2"><strong>Note:</strong> {selectedEmployee.note || '-'}</div>
                </div>
            )}
            <DialogFooter>
              {canEditEmployee && (
                <Button onClick={() => handleOpenEditEmployee(selectedEmployee!)}>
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
            <DialogTitle>{paymentDialogMode === 'add' ? 'Record' : 'Edit'} Monthly Salary</DialogTitle>
            <DialogDescription>{selectedEmployee?.name} - {months[selectedMonthIndex ?? 0]} {selectedYear}</DialogDescription>
          </DialogHeader>
          <PaymentForm form={paymentForm} onSubmit={onPaymentSubmit} isLoading={isSubmitting} />
        </DialogContent>
      </Dialog>

      <Dialog open={isEmployeeDialogOpen} onOpenChange={setIsEmployeeDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Monthly Employee</DialogTitle>
            <DialogDescription>Add a new monthly employee or edit an existing one.</DialogDescription>
          </DialogHeader>
          <Form {...employeeForm}>
            <form onSubmit={employeeForm.handleSubmit(onEmployeeSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={employeeForm.control} name="name" render={({ field }) => (
                  <FormItem><FormLabel>Full Name</FormLabel><FormControl><Input placeholder="e.g. John Doe" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                 <FormField control={employeeForm.control} name="position" render={({ field }) => (
                  <FormItem><FormLabel>Position</FormLabel><FormControl><Input placeholder="e.g. Manager" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField control={employeeForm.control} name="phone" render={({ field }) => (
                  <FormItem><FormLabel>Phone Number</FormLabel><FormControl><Input placeholder="+1234567890" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={employeeForm.control} name="monthlySalary" render={({ field }) => (
                  <FormItem><FormLabel>Monthly Pledge</FormLabel><FormControl><Input type="number" placeholder="0" {...field} /></FormControl><FormMessage /></FormItem>
                )} />
              </div>
               <FormField
                control={employeeForm.control}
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
              <FormField control={employeeForm.control} name="note" render={({ field }) => (
                <FormItem><FormLabel>Note</FormLabel><FormControl><Textarea placeholder="Enter any relevant notes for this employee." {...field} /></FormControl><FormMessage /></FormItem>
              )} />
              <DialogFooter><Button type="submit" disabled={!canAddEmployee && !canEditEmployee}>Save Monthly Employee</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isImportDialogOpen} onOpenChange={setIsImportDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Import Monthly Employees to {selectedYear}</DialogTitle>
            <DialogDescription>Import monthly employees from previous years.</DialogDescription>
          </DialogHeader>
          <div className="max-h-[400px] overflow-y-auto space-y-2 py-4 text-sm">
            <div className="flex items-center space-x-3 p-2 rounded-md border text-sm bg-muted/50">
                <Checkbox id="select-all-import" checked={areAllImportsSelected} onCheckedChange={handleSelectAllImport} />
                <label htmlFor="select-all-import" className="flex-1 cursor-pointer font-semibold">Select All</label>
            </div>
            {availableToImport.map(employee => (
              <div key={employee.id} className="flex items-center space-x-3 p-2 rounded-md border text-sm">
                <Checkbox id={employee.id} checked={selectedImportIds.includes(employee.id)} onCheckedChange={(checked) => setSelectedImportIds(prev => checked ? [...prev, employee.id] : prev.filter(id => id !== employee.id))} />
                <label htmlFor={employee.id} className="flex-1 cursor-pointer"><strong>{employee.name}</strong><span className="text-muted-foreground text-xs ml-2">({employee.position || 'N/A'})</span></label>
              </div>
            ))}
            {availableToImport.length === 0 && (
              <p className="text-center py-4 text-muted-foreground italic">No monthly employees available to import.</p>
            )}
          </div>
          <DialogFooter><Button onClick={handleImport} disabled={selectedImportIds.length === 0 || !canAddEmployee}>Import ({selectedImportIds.length})</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action will move the {deleteTarget?.type === 'employee' ? 'monthly employee' : 'payment record'} to the trash. It can be restored within 30 days.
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
