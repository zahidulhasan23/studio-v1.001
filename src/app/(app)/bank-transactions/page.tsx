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
  Loader2,
  Trash2,
  Pencil,
  Search,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  Banknote,
  PiggyBank,
  Eye,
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
  DialogDescription,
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
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import {
  collection,
  query,
  orderBy,
  addDoc,
  updateDoc,
  doc,
  Timestamp,
  increment,
} from 'firebase/firestore';
import type { BankAccount, BankTransaction } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { formatCurrency, formatDate } from '@/lib/utils';
import { ProofViewerDialog } from '@/components/proof-viewer';
import { recordAuditLog } from '@/lib/audit-utils';
import { moveToTrash } from '@/lib/trash-utils';
import { ScrollButtons } from '@/components/ScrollButtons';

const accountFormSchema = z.object({
  accountName: z.string().min(2, 'Name must be at least 2 characters.'),
  accountType: z.enum(['Savings', 'Current', 'FDR', 'DPS']),
  bankName: z.string().min(2, 'Bank name required.'),
  bankBranch: z.string().min(2, 'Bank branch required.'),
  accountNumber: z.string().min(2, 'Account number required.'),
  initialBalance: z.string().refine((val) => !isNaN(Number(val)), {
    message: 'Must be a number.',
  }),
  date: z.string().min(1, { message: 'Date is required.' }),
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
  proofUrl: z.string().url('Invalid URL format.').optional().or(z.literal(''))
});

type TransactionFormValues = z.infer<typeof transactionFormSchema>;

export default function BankTransactionsPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
  const [accountDialogMode, setAccountDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);

  const [isTxDialogOpen, setIsTransactionDialogOpen] = useState(false);
  const [txDialogMode, setTxDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedTx, setSelectedTx] = useState<BankTransaction | null>(null);

  const [isProofViewOpen, setIsProofViewOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'account' | 'tx', id: string, amount?: number, accId?: string, txType?: string, description?: string } | null>(null);

  const userRole = userData?.role;
  const canManageAccounts = userRole === 'Admin' || userRole === 'Global Admin';
  const canAddTransactions = userRole === 'Admin' || userRole === 'Global Admin' || userRole === 'Contributor';
  const canManageTransactions = userRole === 'Admin' || userRole === 'Global Admin';

  const accountForm = useForm<AccountFormValues>({
    resolver: zodResolver(accountFormSchema),
    defaultValues: { accountName: '', accountType: 'Savings', bankName: '', bankBranch: '', accountNumber: '', initialBalance: '', date: new Date().toISOString().split('T')[0] },
  });

  const txForm = useForm<TransactionFormValues>({
    resolver: zodResolver(transactionFormSchema),
    defaultValues: {
      amount: '',
      date: new Date().toISOString().split('T')[0],
      description: '',
      type: 'Deposit',
      bankAccountId: '',
      proofUrl: '',
    },
  });

  const accountsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const { data: accounts, isLoading: accountsLoading } = useCollection<BankAccount>(accountsQuery);

  const filteredAccounts = useMemo(() => {
    if (!accounts) return [];
    return accounts.filter(acc => !acc.isTrashed && !acc.accountName.toLowerCase().includes('cash'));
  }, [accounts]);

  const txQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/bankTransactions`),
      orderBy('date', 'desc')
    );
  }, [firestore, userData?.organizationId]);

  const { data: transactions, isLoading: txLoading } = useCollection<BankTransaction>(txQuery);

  const filteredTransactions = useMemo(() => {
    if (!transactions) return [];
    const activeTransactions = transactions.filter(t => !t.isTrashed);
    if (!searchTerm) return activeTransactions;
    const lower = searchTerm.toLowerCase();
    return activeTransactions.filter(t => 
      t.description.toLowerCase().includes(lower) || 
      t.type.toLowerCase().includes(lower)
    );
  }, [transactions, searchTerm]);

  const onAccountSubmit = (values: AccountFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    const accountData = {
      ...values,
      initialBalance: Number(values.initialBalance),
      currentBalance: Number(values.initialBalance),
      date: Timestamp.fromDate(new Date(values.date)),
      organizationId: userData.organizationId,
    };

    if (accountDialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`), accountData)
        .then((docRef) => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Create',
            entityType: 'BankAccount',
            entityId: docRef.id,
            details: `Created bank account: ${values.accountName} (${values.bankName})`
          });
          toast({ title: 'Account created' }); 
          setIsAccountDialogOpen(false); 
        });
    } else if (selectedAccount) {
      updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, selectedAccount.id), accountData)
        .then(() => {
          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'BankAccount',
            entityId: selectedAccount.id,
            details: `Updated bank account: ${values.accountName}`
          });
          toast({ title: 'Account updated' }); 
          setIsAccountDialogOpen(false); 
        });
    }
  };

  const onTxSubmit = (values: TransactionFormValues) => {
    if (!firestore || !userData?.organizationId || !user) return;
    const amount = Number(values.amount);
    const txData = {
      ...values,
      amount,
      date: Timestamp.fromDate(new Date(values.date)),
      organizationId: userData.organizationId,
      userId: user.uid,
    };

    const bankAccRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, values.bankAccountId);

    if (txDialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`), txData).then((docRef) => {
        if (values.type === 'Deposit') {
          updateDoc(bankAccRef, { currentBalance: increment(amount) });
        } else if (values.type === 'Withdraw') {
          updateDoc(bankAccRef, { currentBalance: increment(-amount) });
        } else if (values.type === 'Charges') {
          updateDoc(bankAccRef, { currentBalance: increment(-amount) });
        } else if (values.type === 'Profit') {
          updateDoc(bankAccRef, { currentBalance: increment(amount) });
        }

        recordAuditLog(firestore, userData.organizationId, {
          userId: user.uid,
          userName: userData.name || user.email || 'Admin',
          action: 'Create',
          entityType: 'BankTransaction',
          entityId: docRef.id,
          details: `Recorded ${values.type}: ${values.description} (${formatCurrency(amount)})`
        });

        toast({ title: 'Transaction recorded' });
        setIsTransactionDialogOpen(false);
      });
    } else if (selectedTx) {
        const oldAmount = selectedTx.amount;
        const oldType = selectedTx.type;
        const oldBankAccountId = selectedTx.bankAccountId;
        const oldBankAccRef = doc(firestore, `organizations/${userData.organizationId}/bankAccounts`, oldBankAccountId);
        
        updateDoc(doc(firestore, `organizations/${userData.organizationId}/bankTransactions`, selectedTx.id), txData).then(() => {
          if (oldType === 'Deposit') {
            updateDoc(oldBankAccRef, { currentBalance: increment(-oldAmount) });
          } else if (oldType === 'Withdraw') {
            updateDoc(oldBankAccRef, { currentBalance: increment(oldAmount) });
          } else if (oldType === 'Charges') {
            updateDoc(oldBankAccRef, { currentBalance: increment(oldAmount) });
          } else if (oldType === 'Profit') {
            updateDoc(oldBankAccRef, { currentBalance: increment(-oldAmount) });
          }
          if (values.type === 'Deposit') {
            updateDoc(bankAccRef, { currentBalance: increment(amount) });
          } else if (values.type === 'Withdraw') {
            updateDoc(bankAccRef, { currentBalance: increment(-amount) });
          } else if (values.type === 'Charges') {
            updateDoc(bankAccRef, { currentBalance: increment(-amount) });
          } else if (values.type === 'Profit') {
            updateDoc(bankAccRef, { currentBalance: increment(amount) });
          }

          recordAuditLog(firestore, userData.organizationId, {
            userId: user.uid,
            userName: userData.name || user.email || 'Admin',
            action: 'Update',
            entityType: 'BankTransaction',
            entityId: selectedTx.id,
            details: `Updated ${values.type}: ${values.description} (${formatCurrency(amount)})`
          });

          toast({ title: 'Transaction updated' });
          setIsTransactionDialogOpen(false);
        });
    }
  };

  const handleDelete = async () => {
    if (!firestore || !userData?.organizationId || !deleteTarget || !user) return;
    const orgId = userData.organizationId;
    const { email, uid } = user;
    const name = userData?.name;

    if (deleteTarget.type === 'tx') {
        const { id, amount, accId, txType, description } = deleteTarget;
        const txToDelete = transactions?.find(t => t.id === id);
        if (!txToDelete) return;

        try {
            await moveToTrash(
                firestore,
                `organizations/${orgId}/bankTransactions/${id}`,
                'Bank Transaction',
                txToDelete,
                uid,
                name || email || 'Admin'
            );

            const bankAccRef = doc(firestore, `organizations/${orgId}/bankAccounts`, accId!);
            const val = amount!;
            let incrementValue = 0;

            if (txType === 'Deposit' || txType === 'Profit') {
                incrementValue = -val;
            } else if (txType === 'Withdraw' || txType === 'Charges') {
                incrementValue = val;
            }

            if (incrementValue !== 0) {
                await updateDoc(bankAccRef, { currentBalance: increment(incrementValue) });
            }

            await recordAuditLog(firestore, orgId, {
                userId: uid,
                userName: name || email || 'Admin',
                action: 'Delete',
                entityType: 'BankTransaction',
                entityId: id,
                details: `Moved bank transaction to trash: ${description}`
            });

            toast({ title: 'Transaction moved to trash' });
        } catch (error) {
            console.error("Error moving transaction to trash:", error);
            toast({ title: "Error", description: "Could not move transaction to trash.", variant: "destructive" });
        } finally {
            setIsDeleteDialogOpen(false);
        }
    } else {
        const { id } = deleteTarget;
        const accountToDelete = accounts?.find(a => a.id === id);
        if (!accountToDelete) return;

        try {
            await moveToTrash(
                firestore,
                `organizations/${orgId}/bankAccounts/${id}`,
                'BankAccount',
                accountToDelete,
                uid,
                name || email || 'Admin'
            );

            await recordAuditLog(firestore, orgId, {
                userId: uid,
                userName: name || email || 'Admin',
                action: 'Delete',
                entityType: 'BankAccount',
                entityId: id,
                details: `Moved bank account to trash.`
            });
            toast({ title: 'Account moved to trash' });
        } catch (error) {
            console.error("Error moving account to trash:", error);
            toast({ title: "Error", description: "Could not move account to trash.", variant: "destructive" });
        } finally {
            setIsDeleteDialogOpen(false);
        }
    }
};
  
  const handleOpenEditTx = (tx: BankTransaction) => {
    setTxDialogMode('edit');
    setSelectedTx(tx);
    const dateStr = (tx.date as any).toDate
      ? (tx.date as any).toDate().toISOString().split('T')[0]
      : new Date(tx.date).toISOString().split('T')[0];

    txForm.reset({
      amount: tx.amount.toString(),
      date: dateStr,
      description: tx.description,
      type: tx.type,
      bankAccountId: tx.bankAccountId,
      proofUrl: tx.proofUrl || '',
    });
    setIsTransactionDialogOpen(true);
  };

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader title="Bank Transactions" description="Manage deposits, withdrawals, and bank accounts.">
        {canManageAccounts && (
          <Button variant="outline" onClick={() => { setAccountDialogMode('add'); setSelectedAccount(null); accountForm.reset({ accountName: '', accountType: 'Savings', bankName: '', bankBranch: '', accountNumber: '', initialBalance: '', date: new Date().toISOString().split('T')[0] }); setIsAccountDialogOpen(true); }}>
            <Landmark className="mr-2 h-4 w-4" /> Add Account
          </Button>
        )}
        {canAddTransactions && (
          <Button onClick={() => { setTxDialogMode('add'); setSelectedTx(null); txForm.reset({ amount: '', date: new Date().toISOString().split('T')[0], description: '', type: 'Deposit', proofUrl: '', bankAccountId: filteredAccounts?.[0]?.id || '' }); setIsTransactionDialogOpen(true); }}>
            <PlusCircle className="mr-2 h-4 w-4" /> Add Transaction
          </Button>
        )}
      </PageHeader>

      <div className="flex flex-1 gap-6 min-h-0">
        <div className="w-[380px] flex-shrink-0">
            <Card>
              <CardHeader><CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Accounts Portfolio</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                {accountsLoading ? <Loader2 className="animate-spin h-5 w-5" /> : filteredAccounts.map(acc => (
                  <div key={acc.id} className="flex items-center justify-between p-3 rounded-lg border bg-accent/5">
                    <div className="min-w-0">
                      <p className="font-bold truncate text-sm">{acc.accountName}</p>
                      <p className="text-[10px] text-muted-foreground uppercase">{acc.bankName} ••••{(acc.accountNumber || '').slice(-4)}</p>
                    </div>
                    <div className="text-right flex flex-col items-end">
                      <p className="font-bold text-sm">{formatCurrency(acc.currentBalance)}</p>
                      <p className="text-[9px] text-muted-foreground">Initial: {formatCurrency(acc.initialBalance || 0)}</p>
                      {canManageAccounts && (
                        <Button variant="ghost" size="icon" className="h-6 w-6 mt-1" onClick={() => { setAccountDialogMode('edit'); setSelectedAccount(acc); accountForm.reset({ accountName: acc.accountName, accountType: acc.accountType, bankName: acc.bankName, bankBranch: acc.bankBranch, accountNumber: acc.accountNumber, initialBalance: (acc.initialBalance || acc.currentBalance).toString(), date: acc.date ? ((acc.date as any).toDate ? (acc.date as any).toDate().toISOString().split('T')[0] : new Date(acc.date as any).toISOString().split('T')[0]) : new Date().toISOString().split('T')[0] }); setIsAccountDialogOpen(true); }}><Pencil className="h-3 w-3" /></Button>
                      )}
                    </div>
                  </div>
                ))}
                {!accountsLoading && filteredAccounts.length === 0 && <p className="text-xs text-muted-foreground italic text-center py-4">No bank accounts linked.</p>}
              </CardContent>
            </Card>
        </div>

        <Card className="flex-1 flex flex-col min-w-0">
            <div className="sticky top-0 z-20 bg-background">
              <CardHeader>
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <CardTitle>Transaction History</CardTitle>
                  <div className="relative w-full md:w-[250px]"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search records..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} /></div>
                </div>
              </CardHeader>
            </div>
          <CardContent className="flex-1 p-0 overflow-hidden relative">
            <div ref={scrollableRef} className="overflow-auto w-full h-full">
                {txLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div> : (
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-background shadow-sm"><TableRow><TableHead className="bg-background">Date</TableHead><TableHead className="bg-background">Type</TableHead><TableHead className="bg-background">Account</TableHead><TableHead className="bg-background">Description</TableHead><TableHead className="text-right bg-background">Amount</TableHead><TableHead className="bg-background">Proof</TableHead><TableHead className="w-[50px] bg-background"></TableHead></TableRow></TableHeader>
                    <TableBody>
                      {filteredTransactions.map(t => {
                        const dateObj = (t.date as any).toDate ? (t.date as any).toDate() : new Date(t.date);
                        const acc = accounts?.find(a => a.id === t.bankAccountId);
                        return (
                          <TableRow key={t.id} className="text-sm">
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
                              {t.proofUrl && <Button variant="outline" size="sm" onClick={() => { setSelectedTx(t); setIsProofViewOpen(true); }}><Eye className="mr-1 h-3 w-3" /> View</Button>}
                            </TableCell>
                            <TableCell>
                              {canManageTransactions && (
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-7 w-7"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => handleOpenEditTx(t)}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                                    <DropdownMenuItem className="text-destructive" onClick={() => { setDeleteTarget({ type: 'tx', id: t.id, amount: t.amount, accId: t.bankAccountId, txType: t.type, description: t.description }); setIsDeleteDialogOpen(true); }}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                      {filteredTransactions.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-10 text-muted-foreground italic">No bank records found.</TableCell></TableRow>}
                    </TableBody>
                  </Table>
                )}
            </div>
            <ScrollButtons scrollableRef={scrollableRef} />
          </CardContent>
        </Card>
      </div>
      
      <ProofViewerDialog
        isOpen={isProofViewOpen}
        onOpenChange={setIsProofViewOpen}
        url={selectedTx?.proofUrl}
      />

      {/* Account Dialog */}
      {canManageAccounts && (
        <Dialog open={isAccountDialogOpen} onOpenChange={setIsAccountDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{accountDialogMode === 'add' ? 'Add Bank Account' : 'Edit Account'}</DialogTitle>
              <DialogDescription>
                {accountDialogMode === 'add'
                  ? 'Link a new bank account to your organization.'
                  : 'Edit the details of an existing bank account.'}
              </DialogDescription>
            </DialogHeader>
            <Form {...accountForm}>
              <form onSubmit={accountForm.handleSubmit(onAccountSubmit)} className="space-y-4">
                <FormField control={accountForm.control} name="accountName" render={({ field }) => ( <FormItem><FormLabel>Display Name (e.g. Savings Account)</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField
                  control={accountForm.control}
                  name="accountType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Account Type</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select an account type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Savings">Savings Account</SelectItem>
                          <SelectItem value="Current">Current Account</SelectItem>
                          <SelectItem value="FDR">FDR Account</SelectItem>
                          <SelectItem value="DPS">DPS Account</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={accountForm.control} name="bankName" render={({ field }) => ( <FormItem><FormLabel>Bank Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                  <FormField control={accountForm.control} name="bankBranch" render={({ field }) => ( <FormItem><FormLabel>Bank Branch</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                </div>
                <FormField control={accountForm.control} name="accountNumber" render={({ field }) => ( <FormItem><FormLabel>Account Number</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                <div className="grid grid-cols-2 gap-4">
                  <FormField control={accountForm.control} name="initialBalance" render={({ field }) => ( <FormItem><FormLabel>Initial/Adjusted Balance</FormLabel><FormControl><Input type="number" step="0.01" {...field} /></FormControl><FormMessage /></FormItem> )} />
                  <FormField control={accountForm.control} name="date" render={({ field }) => ( <FormItem><FormLabel>As of Date</FormLabel><FormControl><Input type="date" {...field} /></FormControl><FormMessage /></FormItem> )} />
                </div>
                <DialogFooter><Button type="submit">Save Account</Button></DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {/* Transaction Dialog */}
      {canAddTransactions && (
        <Dialog open={isTxDialogOpen} onOpenChange={setIsTransactionDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{txDialogMode === 'add' ? 'Add' : 'Edit'} Transaction</DialogTitle>
              <DialogDescription>
                {txDialogMode === 'add'
                  ? 'Record a new bank transaction.'
                  : 'Edit an existing bank transaction.'}
              </DialogDescription>
            </DialogHeader>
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
                      <SelectContent>{filteredAccounts.map(acc => <SelectItem key={acc.id} value={acc.id}>{acc.accountName} (••••{(acc.accountNumber || '').slice(-4)})</SelectItem>)}</SelectContent>
                    </Select>
                  </FormItem>
                )} />
                <FormField control={txForm.control} name="description" render={({ field }) => ( <FormItem><FormLabel>Description/Memo</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField control={txForm.control} name="proofUrl" render={({ field }) => ( <FormItem><FormLabel>Proof URL</FormLabel><FormControl><Input placeholder="https://..." {...field} /></FormControl><FormMessage /></FormItem> )} />
                <DialogFooter><Button type="submit">{txDialogMode === 'add' ? 'Post' : 'Save'} Transaction</Button></DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      )}

      {canManageTransactions && (
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                This action will move the {deleteTarget?.type === 'tx' ? 'transaction' : 'account'} to the trash. For transactions, bank balances will be adjusted accordingly. This can be restored within 30 days.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Move to Trash</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
