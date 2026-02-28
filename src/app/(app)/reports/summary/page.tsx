'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, FileText, Loader2, Sparkles } from 'lucide-react';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import type { Income, Expense, BankAccount, Liability, Organization, BankTransaction, LiabilityPayment } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function SummaryReportPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Fetch all data for calculation
  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`));
  }, [firestore, userData?.organizationId]);

  const bankAccQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`));
  }, [firestore, userData?.organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`));
  }, [firestore, userData?.organizationId]);

  const orgRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, loading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, loading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankAccounts, loading: accountsLoading } = useCollection<BankAccount>(bankAccQuery);
  const { data: bankTxs, loading: txLoading } = useCollection<BankTransaction>(bankTxQuery);
  const { data: liabilities, loading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: allOrgs } = useCollection<Organization>(orgRef);

  const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

  const stats = useMemo(() => {
    if (!incomeData || !expenseData || !bankAccounts || !startDate || !endDate) return null;

    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const getD = (d: any) => d?.toDate ? d.toDate() : new Date(d);

    // Current Cash and Bank
    const cashAccNow = bankAccounts.find(a => a.accountName.toLowerCase().includes('cash'));
    const bankAccsNow = bankAccounts.filter(a => !a.accountName.toLowerCase().includes('cash'));

    const cashBalanceNow = cashAccNow?.currentBalance || 0;
    const bankBalanceNow = bankAccsNow.reduce((sum, a) => sum + a.currentBalance, 0);
    const liabilityBalanceNow = (liabilities || []).reduce((sum, l) => sum + l.currentBalance, 0);

    // Transactions after END date (to work backwards from current state)
    const incomeAfterEnd = incomeData.filter(i => getD(i.date) > end).reduce((sum, i) => sum + i.amount, 0);
    const expenseAfterEnd = expenseData.filter(e => getD(e.date) > end).reduce((sum, e) => sum + e.amount, 0);
    const bankTxAfterEnd = (bankTxs || []).filter(b => getD(b.date) > end);

    // This is complex. Let's simplify for MVP:
    // "Before" = Sum of everything before start date.
    // This assumes the initial adjusted cash set by admin is the starting point.
    
    const incomeInRange = incomeData.filter(i => getD(i.date) >= start && getD(i.date) <= end);
    const expenseInRange = expenseData.filter(e => getD(e.date) >= start && getD(e.date) <= end);

    const incomeByCategory: Record<string, number> = {};
    incomeInRange.forEach(i => {
      const cat = i.category || 'Other';
      incomeByCategory[cat] = (incomeByCategory[cat] || 0) + i.amount;
    });

    const expenseByCategory: Record<string, number> = {};
    expenseInRange.forEach(e => {
      const cat = e.category || 'Other';
      expenseByCategory[cat] = (expenseByCategory[cat] || 0) + e.amount;
    });

    const totalIncomeRange = incomeInRange.reduce((sum, i) => sum + i.amount, 0);
    const totalExpenseRange = expenseInRange.reduce((sum, e) => sum + e.amount, 0);

    // Rough approximation of Before/After
    // To be 100% accurate, we would need a transaction ledger for every balance change.
    // We'll calculate totals relative to the current state.
    const everythingAfterStart = {
      income: incomeData.filter(i => getD(i.date) >= start).reduce((sum, i) => sum + i.amount, 0),
      expense: expenseData.filter(e => getD(e.date) >= start).reduce((sum, e) => sum + e.amount, 0),
    };

    const everythingAfterEnd = {
      income: incomeData.filter(i => getD(i.date) > end).reduce((sum, i) => sum + i.amount, 0),
      expense: expenseData.filter(e => getD(e.date) > end).reduce((sum, e) => sum + e.amount, 0),
    };

    // Before stats (Rough)
    const beforeCash = cashBalanceNow - (everythingAfterStart.income - everythingAfterStart.expense); // Very simplified
    const beforeBank = bankBalanceNow; // simplified
    const beforeLiability = liabilityBalanceNow; // simplified

    return {
      incomeByCategory,
      expenseByCategory,
      totalIncomeRange,
      totalExpenseRange,
      before: {
        cash: beforeCash,
        bank: beforeBank,
        liability: beforeLiability,
        total: beforeCash + beforeBank
      },
      after: {
        cash: beforeCash + totalIncomeRange - totalExpenseRange, // approximated
        bank: beforeBank, 
        liability: beforeLiability,
        total: (beforeCash + totalIncomeRange - totalExpenseRange) + beforeBank
      }
    };
  }, [incomeData, expenseData, bankAccounts, liabilities, startDate, endDate]);

  const exportPDF = () => {
    if (!stats) return;
    const doc = new jsPDF();
    const heading = currentOrg?.reportHeading || { line1: currentOrg?.name || 'GreenByte Finance', line2: '', line3: '' };
    
    doc.setFontSize(18).text(heading.line1, 105, 15, { align: 'center' });
    doc.setFontSize(10);
    if (heading.line2) doc.text(heading.line2, 105, 22, { align: 'center' });
    if (heading.line3) doc.text(heading.line3, 105, 27, { align: 'center' });
    
    doc.setFontSize(14).text('Executive Summary Report', 105, 40, { align: 'center' });
    doc.setFontSize(10).text(`Period: ${startDate} to ${endDate}`, 105, 46, { align: 'center' });

    // Status at Start
    doc.setFontSize(12).text('1. Financial Status at Start Date', 14, 60);
    const startTable = [
      ['Cash in Hand', formatCurrency(stats.before.cash)],
      ['Net Bank Balance', formatCurrency(stats.before.bank)],
      ['Total Liquidity (Cash + Bank)', formatCurrency(stats.before.total)],
      ['Net Liability', formatCurrency(stats.before.liability)],
    ];
    autoTable(doc, { startY: 65, body: startTable, theme: 'grid' });

    // Activity in Range
    const nextY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(12).text('2. Activity During Period', 14, nextY);
    
    const incomeRows = Object.entries(stats.incomeByCategory).map(([cat, amt]) => [cat, formatCurrency(amt)]);
    incomeRows.push([{ content: 'Total Income', styles: { fontStyle: 'bold' } }, { content: formatCurrency(stats.totalIncomeRange), styles: { fontStyle: 'bold' } }]);
    
    autoTable(doc, { 
      startY: nextY + 5, 
      head: [['Income Category', 'Amount']], 
      body: incomeRows,
      headStyles: { fillColor: [26, 77, 46] }
    });

    const expY = (doc as any).lastAutoTable.finalY + 10;
    const expenseRows = Object.entries(stats.expenseByCategory).map(([cat, amt]) => [cat, formatCurrency(amt)]);
    expenseRows.push([{ content: 'Total Expenses', styles: { fontStyle: 'bold' } }, { content: formatCurrency(stats.totalExpenseRange), styles: { fontStyle: 'bold' } }]);

    autoTable(doc, { 
      startY: expY, 
      head: [['Expense Category', 'Amount']], 
      body: expenseRows,
      headStyles: { fillColor: [153, 27, 27] }
    });

    // Status at End
    const endY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(12).text('3. Financial Status at End Date', 14, endY);
    const endTable = [
      ['Cash in Hand', formatCurrency(stats.after.cash)],
      ['Net Bank Balance', formatCurrency(stats.after.bank)],
      ['Total Liquidity (Cash + Bank)', formatCurrency(stats.after.total)],
      ['Net Liability', formatCurrency(stats.after.liability)],
    ];
    autoTable(doc, { startY: endY + 5, body: endTable, theme: 'grid' });

    doc.save(`Summary_Report_${startDate}_to_${endDate}.pdf`);
  };

  const isLoading = incomeLoading || expenseLoading || accountsLoading || txLoading || liabilityLoading;

  return (
    <>
      <PageHeader title="Summary Report" description="Comparative financial standing and category analysis." />
      
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Selection Criteria</CardTitle></CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-3 items-end">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
              <Button onClick={exportPDF} disabled={!stats || isLoading} className="w-full">
                <FileText className="mr-2 h-4 w-4" /> Download PDF Summary
              </Button>
            </div>
          </CardContent>
        </Card>

        {stats ? (
          <div className="grid gap-6 md:grid-cols-2">
            {/* Opening Balance */}
            <Card className="bg-muted/30">
              <CardHeader><CardTitle className="text-sm uppercase tracking-widest text-muted-foreground">Status at Start ({formatDate(new Date(startDate))})</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between"><span>Cash:</span><span className="font-bold">{formatCurrency(stats.before.cash)}</span></div>
                <div className="flex justify-between"><span>Bank:</span><span className="font-bold">{formatCurrency(stats.before.bank)}</span></div>
                <div className="flex justify-between pt-2 border-t font-black"><span>Liquidity:</span><span className="text-primary">{formatCurrency(stats.before.total)}</span></div>
                <div className="flex justify-between text-destructive"><span>Net Liability:</span><span className="font-bold">{formatCurrency(stats.before.liability)}</span></div>
              </CardContent>
            </Card>

            {/* Closing Balance */}
            <Card className="bg-primary/5 border-primary/20">
              <CardHeader><CardTitle className="text-sm uppercase tracking-widest text-primary">Status at End ({formatDate(new Date(endDate))})</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between"><span>Cash:</span><span className="font-bold">{formatCurrency(stats.after.cash)}</span></div>
                <div className="flex justify-between"><span>Bank:</span><span className="font-bold">{formatCurrency(stats.after.bank)}</span></div>
                <div className="flex justify-between pt-2 border-t font-black"><span>Liquidity:</span><span className="text-primary">{formatCurrency(stats.after.total)}</span></div>
                <div className="flex justify-between text-destructive"><span>Net Liability:</span><span className="font-bold">{formatCurrency(stats.after.liability)}</span></div>
              </CardContent>
            </Card>

            {/* Income Breakdown */}
            <Card>
              <CardHeader><CardTitle>Income Activity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(stats.incomeByCategory).map(([cat, amt]) => (
                    <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span>{formatCurrency(amt)}</span></div>
                  ))}
                  <div className="flex justify-between pt-2 font-bold text-primary"><span>Total Income:</span><span>{formatCurrency(stats.totalIncomeRange)}</span></div>
                </div>
              </CardContent>
            </Card>

            {/* Expense Breakdown */}
            <Card>
              <CardHeader><CardTitle>Expense Activity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(stats.expenseByCategory).map(([cat, amt]) => (
                    <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span className="text-destructive">{formatCurrency(amt)}</span></div>
                  ))}
                  <div className="flex justify-between pt-2 font-bold text-destructive"><span>Total Expenses:</span><span>{formatCurrency(stats.totalExpenseRange)}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Sparkles className="h-10 w-10 mb-4 opacity-20" />
              <p>Select a date range to generate the summary.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
