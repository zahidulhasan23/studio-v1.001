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
  Loader2,
  Trash2,
  Pencil,
  Search,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  Banknote,
  PiggyBank,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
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
import type { BankAccount, BankTransaction } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';

const accountFormSchema = z.object({
  accountName: z.string().min(2, 'Name must be at least 2 characters.'),
  bankName: z.string().min(2, 'Bank name required.'),
  lastFourDigits: z.string().length(4, 'Enter exactly 4 digits.'),
  initialBalance: z.string().refine((val) => !isNaN(Number(val)), {
    message: 'Must be a number.',
  }),
});

type AccountFormValues = z.infer<typeof accountFormSchema>;

const transactionFormSchema = z.object({
  amount: z.string().refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
    message: 'Amount must be a positive number.',
  }),
  date: z.string(),
  description: z.string().min(2, 'Description required.'),
  type: z.enum(['Deposit', 'Withdraw', 'Charges', 'Profit']),
  bankAccountId: z.string().min(1, 'Select an account.'),
});

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export default function BankTransactionsPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
  const [accountDialogMode, setAccountDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

  const [isTxDialogOpen, setIsTransactionDialogOpen] = useState(false);
  const [txDialogMode, setTxDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedTx, setSelectedTx] = useState<BankTransaction | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'account' | 'tx', id: string, amount?: number, accId?: string, txType?: string } | null>(null);

  const accountForm = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: { accountName: '', bankName: '', lastFourDigits: '', initialBalance: '0' },
  });

  const txForm = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      type: 'Deposit',
      bankAccountId: '',
    },
  });

  const accountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: accounts, loading: accountsLoading } = useCollection<BankAccount>(accountsQuery);

  const txQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/bankTransactions`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: transactions, loading: txLoading } = useCollection<BankTransaction>(txQuery);

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    if (!searchTerm) return transactions;
    const lower = searchTerm.toLowerCase();
    return transactions.filter(t => 
      t.description.toLowerCase().includes(lower) || 
      t.type.toLowerCase().includes(lower)
    );
  }, [transactions, searchTerm]);

  const cashAccount = useMemo(() => 
    accounts?.find(a => a.accountName.toLowerCase().includes('cash')), 
  [accounts]);

  const onAccountSubmit = (values: AccountFormValues) => {
    if (!firestore || !userData?.organizationId) return;
    const accountData = {
      accountName: values.accountName,
      bankName: values.bankName,
      lastFourDigits: values.lastFourDigits,
      currentBalance: Number(values.initialBalance),
      organizationId: userData.organizationId,
    };

    if (accountDialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`), accountData)
        .then(() => { toast({ title: 'Account created' }); setIsAccountDialogOpen(false); });
    } else if (selectedAccount) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, selectedAccount.id), accountData)
        .then(() => { toast({ title: 'Account updated' }); setIsAccountDialogOpen(false); });
    }
  };

  const onTxSubmit = (values: TransactionFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    const amount = Number(values.amount);
    const txData = {
      amount,
      date: Timestamp.fromDate(new Date(values.date)),
      description: values.description,
      type: values.type,
      bankAccountId: values.bankAccountId,
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    const bankAccRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, values.bankAccountId);
    const cashAccRef = cashAccount ? doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id) : null;

    addDoc(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`), txData).then(() => {
      // Balance Logic
      if (values.type === 'Deposit') {
        updateDoc(bankAccRef, { currentBalance: increment(amount) });
        if (cashAccRef) updateDoc(cashAccRef, { currentBalance: increment(-amount) });
      } else if (values.type === 'Withdraw') {
        updateDoc(bankAccRef, { currentBalance: increment(-amount) });
        if (cashAccRef) updateDoc(cashAccRef, { currentBalance: increment(amount) });
      } else if (values.type === 'Charges') {
        updateDoc(bankAccRef, { currentBalance: increment(-amount) });
      } else if (values.type === 'Profit') {
        updateDoc(bankAccRef, { currentBalance: increment(amount) });
      }

      toast({ title: 'Transaction recorded' });
      setIsTransactionDialogOpen(false);
    });
  };

  const handleDelete = () => {
    if (!firestore || !userData?.organizationId || !deleteTarget) return;

    if (deleteTarget.type === 'tx') {
      const { id, amount, accId, txType } = deleteTarget;
      deleteDoc(doc(firestore, `organizations/${userData.organizationId}/bankTransactions`, id)).then(() => {
        // Reverse balance update
        const bankAccRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, accId!);
        const cashAccRef = cashAccount ? doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, cashAccount.id) : null;
        const val = amount!;

        if (txType === 'Deposit') {
          updateDoc(bankAccRef, { currentBalance: increment(-val) });
          if (cashAccRef) updateDoc(cashAccRef, { currentBalance: increment(val) });
        } else if (txType === 'Withdraw') {
          updateDoc(bankAccRef, { currentBalance: increment(val) });
          if (cashAccRef) updateDoc(cashAccRef, { currentBalance: increment(-val) });
        } else if (txType === 'Charges') {
          updateDoc(bankAccRef, { currentBalance: increment(val) });
        } else if (txType === 'Profit') {
          updateDoc(bankAccRef, { currentBalance: increment(-val) });
        }
        toast({ title: 'Transaction removed' });
      });
    } else {
      deleteDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, deleteTarget.id))
        .then(() => toast({ title: 'Account removed' }));
    }
    setIsDeleteDialogOpen(false);
  };

  return (
    <>
      <PageHeader title="Bank Transactions" description="Manage deposits, withdrawals, and bank accounts.">
        <Button variant="outline" onClick={() => { setAccountDialogMode('add'); setSelectedAccount(null); accountForm.reset({ accountName: '', bankName: '', lastFourDigits: '', initialBalance: '0' }); setIsAccountDialogOpen(true); }}>
          <Landmark className="mr-2 h-4 w-4" /> Add Account
        </Button>
        <Button onClick={() => { setTxDialogMode('add'); setSelectedTx(null); txForm.reset({ amount: '', date: new Date().toISOString().split('T')[0], description: '', type: 'Deposit', bankAccountId: accounts?.[0]?.id || '' }); setIsTransactionDialogOpen(true); }}>
          <PlusCircle className="mr-2 h-4 w-4" /> Add Transaction
        </Button>
      </PageHeader>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader><CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Accounts Portfolio</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {accountsLoading ? <Loader2 className="animate-spin h-5 w-5" /> : accounts?.map(acc => (
              <div key={acc.id} className="flex items-center justify-between p-3 rounded-lg border bg-accent/5">
                <div className="min-w-0">
                  <p className="font-bold truncate text-sm">{acc.accountName}</p>
                  <p className="text-[10px] text-muted-foreground uppercase">{acc.bankName} ••••{acc.lastFourDigits}</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-sm">{formatCurrency(acc.currentBalance)}</p>
                  {!acc.accountName.toLowerCase().includes('cash') && (
                    <Button variant="ghost" size="icon" className="h-6 w-6 mt-1" onClick={() => { setAccountDialogMode('edit'); setSelectedAccount(acc); accountForm.reset({ accountName: acc.accountName, bankName: acc.bankName, lastFourDigits: acc.lastFourDigits, initialBalance: acc.currentBalance.toString() }); setIsAccountDialogOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <CardTitle>Transaction History</CardTitle>
              <div className="relative w-full md:w-[250px]"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search records..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div>
            </div>
          </CardHeader>
          <CardContent>
            {txLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div> : (
              <Table>
                <TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Type</TableHead><TableHead>Account</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Amount</TableHead><TableHead className="w-[50px]"></TableHead></TableRow></TableHeader>
                <TableBody>
                  {filteredTransactions.map(t => {
                    const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                    const acc = accounts?.find(a => a.id === t.bankAccountId);
                    return (
                      <TableRow key={t.id} className="text-xs">
                        <TableCell className="whitespace-nowrap">{formatDate(dateObj)}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {t.type === 'Deposit' && <ArrowDownLeft className="h-3 w-3 text-primary" />}
                            {t.type === 'Withdraw' && <ArrowUpRight className="h-3 w-3 text-destructive" />}
                            {t.type === 'Charges' && <Banknote className="h-3 w-3 text-orange-500" />}
                            {t.type === 'Profit' && <PiggyBank className="h-3 w-3 text-green-600" />}
                            <span className="font-bold">{t.type}</span>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[100px] truncate">{acc?.accountName || 'Unknown'}</TableCell>
                        <TableCell className="max-w-[150px] truncate italic text-muted-foreground">{t.description}</TableCell>
                        <TableCell className={`text-right font-bold ${['Withdraw', 'Charges'].includes(t.type) ? 'text-destructive' : 'text-primary'}`}>{formatCurrency(t.amount)}</TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem className="text-destructive" onClick={() => { setDeleteTarget({ type: 'tx', id: t.id, amount: t.amount, accId: t.bankAccountId, txType: t.type }); setIsDeleteDialogOpen(true); }}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {filteredTransactions.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground italic">No bank records found.</TableCell></TableRow>}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Account Dialog */}
      <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{accountDialogMode === 'add' ? 'Add Bank Account' : 'Edit Account'}</DialogTitle></DialogHeader>
          <Form {...accountForm}>
            <form onSubmit={accountForm.handleSubmit(onAccountSubmit)} className="space-y-4">
              <FormField control={accountForm.control} name="accountName" render={({ field }) => ( <FormItem><FormLabel>Display Name (e.g. Savings Account)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <div className="grid grid-cols-2 gap-4">
                <FormField control={accountForm.control} name="bankName" render={({ field }) => ( <FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField control={accountForm.control} name="lastFourDigits" render={({ field }) => ( <FormItem><FormLabel>Last 4 Digits</FormLabel><FormControl><Input maxLength={4} {...field} /></FormControl><FormMessage /></FormItem> )} />
              </div>
              <FormField control={accountForm.control} name="initialBalance" render={({ field }) => ( <FormItem><FormLabel>Initial/Adjusted Balance</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem> )} />
              <DialogFooter><Button type="submit">Save Account</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Transaction Dialog */}
      <Dialog open={isTxDialogOpen} onOpenChange={setIsTransactionDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record Bank Transaction</DialogTitle></DialogHeader>
          <Form {...txForm}>
            <form onSubmit={txForm.handleSubmit(onTxSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={txForm.control} name="amount" render={({ field }) => ( <FormItem><FormLabel>Amount</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField control={txForm.control} name="date" render={({ field }) => ( <FormItem><FormLabel>Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
              </div>
              <FormField control={txForm.control} name="type" render={({ field }) => (
                <FormItem><FormLabel>Transaction Type</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl>
                    <SelectContent>
                      <SelectItem value="Deposit">Deposit (Cash to Bank)</SelectItem>
                      <SelectItem value="Withdraw">Withdraw (Bank to Cash)</SelectItem>
                      <SelectItem value="Charges">Charges (Bank Fee)</SelectItem>
                      <SelectItem value="Profit">Profit (Bank Interest)</SelectItem>
                    </SelectContent>
                  </Select>
                </FormItem>
              )} />
              <FormField control={txForm.control} name="bankAccountId" render={({ field }) => (
                <FormItem><FormLabel>Bank Account</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder="Select account" /></SelectTrigger></FormControl>
                    <SelectContent>{accounts?.filter(a => !a.accountName.toLowerCase().includes('cash')).map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.accountName} (••••{acc.lastFourDigits})</SelectItem>)}</SelectContent>
                  </Select>
                </FormItem>
              )} />
              <FormField control={txForm.control} name="description" render={({ field }) => ( <FormItem><FormLabel>Description/Memo</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <DialogFooter><Button type="submit">Post Transaction</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Confirm Deletion</AlertDialogTitle><AlertDialogDescription>This action will reverse any balance changes made by this transaction.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
