'use client';

import { useMemo } from 'react';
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
import { Loader2 } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import type { Income, Expense, BankTransaction } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';

// Combined and sorted transactions
const useLedgerTransactions = () => {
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

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankTxData, isLoading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);

  const transactions = useMemo(() => {
    const allTransactions = [
      ...(incomeData || []).map(t => ({ ...t, transactionType: 'Income' as const, amount: t.amount, date: (t.date as any)?.toDate() || new Date(t.date as any) })),
      ...(expenseData || []).map(t => ({ ...t, transactionType: 'Expense' as const, amount: -t.amount, date: (t.date as any)?.toDate() || new Date(t.date as any) })),
      ...(bankTxData || []).map(t => ({ ...t, transactionType: t.type === 'Deposit' ? 'Deposit' as const : 'Withdraw' as const, amount: t.type === 'Deposit' ? t.amount : -t.amount, date: (t.date as any)?.toDate() || new Date(t.date as any) }))
    ];

    return allTransactions.sort((a, b) => b.date.getTime() - a.date.getTime());
  }, [incomeData, expenseData, bankTxData]);

  return { transactions, isLoading: incomeLoading || expenseLoading || bankTxLoading };
};

export default function LedgerPage() {
  const { transactions, isLoading } = useLedgerTransactions();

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
        description="A chronological record of all financial transactions."
      />
      <Card>
        <CardHeader>
          <CardTitle>All Transactions</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell>{formatDate(tx.date)}</TableCell>
                  <TableCell>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      tx.transactionType === 'Income' || tx.transactionType === 'Deposit'
                        ? 'bg-green-100 text-green-800' 
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {tx.transactionType}
                    </span>
                  </TableCell>
                  <TableCell>{(tx as any).category || '-'}</TableCell>
                  <TableCell>{(tx as any).description || '-'}</TableCell>
                  <TableCell className={`text-right font-semibold ${
                    tx.amount >= 0 ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {formatCurrency(tx.amount)}
                  </TableCell>
                </TableRow>
              ))}
              {transactions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-10 text-muted-foreground">
                    No transactions recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
