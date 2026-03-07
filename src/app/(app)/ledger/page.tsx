'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Loader2, Eye } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import type { Income, Expense, BankTransaction, BankAccount, Liability, LiabilityPayment } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const useLedgerTransactions = (startDate?: Date, endDate?: Date, sortOrder: 'asc' | 'desc' = 'desc') => {
  const { userData } = useUser();
  const firestore = useFirestore();

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`), orderBy('takenDate', 'desc'));
  }, [firestore, userData?.organizationId]);

  const liabilityPaymentsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilityPayments`), orderBy('paymentDate', 'desc'));
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankTxData, isLoading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);
  const { data: bankData, isLoading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: liabilitiesData, isLoading: liabilitiesLoading } = useCollection<Liability>(liabilitiesQuery);
  const { data: liabilityPaymentsData, isLoading: paymentsLoading } = useCollection<LiabilityPayment>(liabilityPaymentsQuery);

  const ledgerData = useMemo(() => {
    const isLoading = incomeLoading || expenseLoading || bankTxLoading || bankLoading || liabilitiesLoading || paymentsLoading;
    if (isLoading || !bankData || !incomeData || !expenseData || !bankTxData || !liabilitiesData || !liabilityPaymentsData) {
      return { transactions: [], isLoading: true, beforeBalance: { cash: 0, bank: 0, total: 0 } };
    }

    const cashAcc = bankData.find(b => b.accountName.toLowerCase().includes('cash') || b.bankName.toLowerCase().includes('physical'));
    const initialCash = cashAcc?.currentBalance || 0;

    const liabilitiesById = new Map(liabilitiesData.map(l => [l.id, l]));

    const allTransactions = [
      ...incomeData.map(t => ({ ...t, transactionType: 'Income' as const, date: (t.date as any).toDate(), category: (t.category === 'Donation' || t.category === 'monthly Donation') ? 'Monthly Donation' : t.category, link: `/income?txId=${t.id}` })),
      ...expenseData.map(t => ({ ...t, transactionType: 'Expense' as const, date: (t.date as any).toDate(), link: `/expenses?txId=${t.id}` })),
      ...bankTxData.map(t => {
        const bankAccount = bankData.find(acc => acc.id === t.bankAccountId);
        return { ...t, transactionType: t.type as 'Deposit' | 'Withdraw', date: (t.date as any).toDate(), category: bankAccount ? bankAccount.accountName : 'Bank Transfer', link: `/bank-transactions?txId=${t.id}` };
      }),
      ...liabilitiesData.map(l => ({ ...l, transactionType: 'Liability' as const, date: (l.takenDate as any).toDate(), description: l.description || l.lenderName, category: l.lenderName, link: `/liabilities?txId=${l.id}` })),
      ...liabilityPaymentsData.map(p => {
        const parentLiability = liabilitiesById.get(p.liabilityId);
        return { ...p, transactionType: 'Liability Payment' as const, date: (p.paymentDate as any).toDate(), description: p.notes || `Payment for ${parentLiability?.lenderName || 'liability'}`, category: parentLiability?.lenderName || 'Liability', link: `/liabilities/${p.liabilityId}/payments?txId=${p.id}` }
      })
    ].sort((a, b) => b.date.getTime() - a.date.getTime());

    const oldestTx = allTransactions.length > 0 ? allTransactions[allTransactions.length - 1] : null;
    const openingBalanceDate = oldestTx ? new Date(oldestTx.date.getTime() - 86400000) : new Date(); // 1 day before

    // Calculate "before" balance
    const endNetBankBalance = bankData.filter(b => b.id !== cashAcc?.id).reduce((acc, b) => acc + b.currentBalance, 0);
    const totalIncome = incomeData.reduce((acc, t) => acc + t.amount, 0);
    const totalExpenses = expenseData.reduce((acc, t) => acc + t.amount, 0);
    const totalDeposits = bankTxData.filter(t => t.type === 'Deposit').reduce((acc, t) => acc + t.amount, 0);
    const totalWithdrawals = bankTxData.filter(t => t.type === 'Withdraw').reduce((acc, t) => acc + t.amount, 0);
    const totalLiabilitiesTaken = liabilitiesData.reduce((acc, l) => acc + l.amount, 0);
    const totalLiabilityPayments = liabilityPaymentsData.reduce((acc, p) => acc + p.amount, 0);
    
    const endCashBalance = (initialCash + totalIncome + totalWithdrawals + totalLiabilitiesTaken) - (totalExpenses + totalDeposits + totalLiabilityPayments);

    let runningCashBefore = endCashBalance;
    let runningBankBefore = endNetBankBalance;

    for (const tx of allTransactions) {
        if(startDate && tx.date >= startDate) continue;
        switch (tx.transactionType) {
            case 'Income': runningCashBefore -= tx.amount; break;
            case 'Expense': runningCashBefore += tx.amount; break;
            case 'Deposit': runningCashBefore += tx.amount; runningBankBefore -= tx.amount; break;
            case 'Withdraw': runningCashBefore -= tx.amount; runningBankBefore += tx.amount; break;
            case 'Liability': runningCashBefore -= tx.amount; break;
            case 'Liability Payment': runningCashBefore += tx.amount; break;
        }
    }

    const filteredTransactions = allTransactions.filter(tx => {
        if (startDate && tx.date < startDate) return false;
        if (endDate && new Date(tx.date).setHours(0,0,0,0) > endDate.setHours(0,0,0,0)) return false;
        return true;
    });

    if (sortOrder === 'asc') {
        filteredTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());
    } else {
        filteredTransactions.sort((a, b) => b.date.getTime() - a.date.getTime());
    }

    let runningCash = runningCashBefore;
    let runningBank = runningBankBefore;

    if (sortOrder === 'desc') {
        runningCash = endCashBalance;
        runningBank = endNetBankBalance;
    }

    const transactionsWithBalances = filteredTransactions.map(tx => {
      let cashBalanceAfter: number, bankBalanceAfter: number, totalBalanceAfter: number;

      if (sortOrder === 'asc') {
          switch (tx.transactionType) {
              case 'Income': runningCash += tx.amount; break;
              case 'Expense': runningCash -= tx.amount; break;
              case 'Deposit': runningCash -= tx.amount; runningBank += tx.amount; break;
              case 'Withdraw': runningCash += tx.amount; runningBank -= tx.amount; break;
              case 'Liability': runningCash += tx.amount; break;
              case 'Liability Payment': runningCash -= tx.amount; break;
          }
          cashBalanceAfter = runningCash;
          bankBalanceAfter = runningBank;
          totalBalanceAfter = runningCash + runningBank;
      } else { // desc
          cashBalanceAfter = runningCash;
          bankBalanceAfter = runningBank;
          totalBalanceAfter = runningCash + runningBank;

          switch (tx.transactionType) {
              case 'Income': runningCash -= tx.amount; break;
              case 'Expense': runningCash += tx.amount; break;
              case 'Deposit': runningCash += tx.amount; runningBank -= tx.amount; break;
              case 'Withdraw': runningCash -= tx.amount; runningBank += tx.amount; break;
              case 'Liability': runningCash -= tx.amount; break;
              case 'Liability Payment': runningCash += tx.amount; break;
          }
      }

      const displayAmount = (tx.transactionType === 'Expense' || tx.transactionType === 'Withdraw' || tx.transactionType === 'Liability Payment') ? -tx.amount : tx.amount;

      return {
        ...tx,
        displayAmount,
        cashBalance: cashBalanceAfter,
        bankBalance: bankBalanceAfter,
        totalBalance: totalBalanceAfter,
      };
    });

    const beforeBalance = {
        cash: runningCashBefore,
        bank: runningBankBefore,
        total: runningCashBefore + runningBankBefore
    };

    const initialBalanceRow = {
      id: 'initial-balance',
      date: startDate ? new Date(startDate.getTime() - 86400000) : openingBalanceDate,
      transactionType: startDate ? 'Before Balance' as const : 'Opening Balance' as const,
      category: '-',
      description: startDate ? `Balance before ${formatDate(startDate)}` : 'Opening Balance',
      displayAmount: 0,
      cashBalance: beforeBalance.cash,
      bankBalance: beforeBalance.bank,
      totalBalance: beforeBalance.total,
      link: null,
    };
    
    if (sortOrder === 'desc') {
      return { transactions: [...transactionsWithBalances, initialBalanceRow], isLoading: false, beforeBalance };
    }
    return { transactions: [initialBalanceRow, ...transactionsWithBalances], isLoading: false, beforeBalance };

  }, [incomeData, expenseData, bankTxData, bankData, liabilitiesData, liabilityPaymentsData, incomeLoading, expenseLoading, bankTxLoading, bankLoading, liabilitiesLoading, paymentsLoading, startDate, endDate, sortOrder]);

  return ledgerData;
};

export default function LedgerPage() {
    const [startDate, setStartDate] = useState<Date | undefined>();
    const [endDate, setEndDate] = useState<Date | undefined>();
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const { transactions, isLoading } = useLedgerTransactions(startDate, endDate, sortOrder);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <PageHeader 
        title="General Ledger"
        description="A chronological record of all financial transactions with running balances."
      />
      <Card>
        <CardHeader>
          <CardTitle>All Transactions</CardTitle>
          <div className="flex space-x-2 pt-4">
            <div>
                <label className='text-sm font-medium'>Start Date</label>
                <Input type="date" className="w-full" onChange={e => setStartDate(e.target.value ? new Date(e.target.value) : undefined)} />
            </div>
            <div>
                <label className='text-sm font-medium'>End Date</label>
                <Input type="date" className="w-full" onChange={e => setEndDate(e.target.value ? new Date(e.target.value) : undefined)} />
            </div>
            <div>
                <label className='text-sm font-medium'>Sort Order</label>
                <Select value={sortOrder} onValueChange={(value: 'asc' | 'desc') => setSortOrder(value)}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Sort by" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="desc">Latest to Oldest</SelectItem>
                        <SelectItem value="asc">Oldest to Latest</SelectItem>
                    </SelectContent>
                </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="whitespace-nowrap">Date</TableHead>
                  <TableHead className="whitespace-nowrap">Type</TableHead>
                  <TableHead className="whitespace-nowrap">Category</TableHead>
                  <TableHead className="whitespace-nowrap">Description</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Amount</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Cash Balance</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Bank Balance</TableHead>
                  <TableHead className="text-right whitespace-nowrap">Total Balance</TableHead>
                  <TableHead className="text-center whitespace-nowrap">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx: any) => (
                  <TableRow key={tx.id} className={tx.id === 'initial-balance' ? 'bg-muted/50 font-semibold' : ''}>
                    <TableCell className="whitespace-nowrap">{formatDate(tx.date)}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                        tx.transactionType === 'Income' || tx.transactionType === 'Deposit' || tx.transactionType === 'Liability' ? 'bg-green-100 text-green-800' 
                        : tx.transactionType === 'Expense' || tx.transactionType === 'Withdraw' || tx.transactionType === 'Liability Payment' ? 'bg-red-100 text-red-800'
                        : 'bg-blue-100 text-blue-800'
                      }`}>
                        {tx.transactionType}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{tx.category || '-'}</TableCell>
                    <TableCell className="whitespace-nowrap">{tx.description || '-'}</TableCell>
                    <TableCell className={`text-right font-semibold whitespace-nowrap ${
                      tx.displayAmount === 0 && tx.id !== 'initial-balance' ? 'text-muted-foreground'
                      : tx.displayAmount >= 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      {tx.id === 'initial-balance' ? '-' : formatCurrency(tx.displayAmount)}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">{formatCurrency(tx.cashBalance)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">{formatCurrency(tx.bankBalance)}</TableCell>
                    <TableCell className="text-right whitespace-nowrap font-bold">{formatCurrency(tx.totalBalance)}</TableCell>
                    <TableCell className="text-center">
                      {tx.link && (
                        <Link href={tx.link} className="flex justify-center items-center text-primary hover:underline">
                          <Eye className="h-5 w-5" />
                        </Link>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {transactions.length <= 1 && (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-10 text-muted-foreground">
                      No transactions recorded in this period.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
