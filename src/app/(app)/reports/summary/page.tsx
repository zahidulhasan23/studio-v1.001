'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, FileText, Loader2, Sparkles } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import type { Income, Expense, BankAccount, Liability, Organization, BankTransaction, LiabilityPayment } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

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

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankAccounts, isLoading: accountsLoading } = useCollection<BankAccount>(bankAccQuery);
  const { data: bankTxs, isLoading: txLoading } = useCollection<BankTransaction>(bankTxQuery);
  const { data: liabilities, isLoading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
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

    const everythingAfterStart = {
      income: incomeData.filter(i => getD(i.date) >= start).reduce((sum, i) => sum + i.amount, 0),
      expense: expenseData.filter(e => getD(e.date) >= start).reduce((sum, e) => sum + e.amount, 0),
    };

    const beforeCash = cashBalanceNow - (everythingAfterStart.income - everythingAfterStart.expense); 
    const beforeBank = bankBalanceNow; 
    const beforeLiability = liabilityBalanceNow; 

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
        cash: beforeCash + totalIncomeRange - totalExpenseRange, 
        bank: beforeBank, 
        liability: beforeLiability,
        total: (beforeCash + totalIncomeRange - totalExpenseRange) + beforeBank
      }
    };
  }, [incomeData, expenseData, bankAccounts, liabilities, startDate, endDate]);

  const exportPDF = () => {
    if (!stats) return;

    const headingFontSize = currentOrg?.pdfFontSizes?.headingFontSize || 12;
    const bodyFontSize = currentOrg?.pdfFontSizes?.bodyFontSize || 10;

    const doc = new jsPDF();
    registerFonts(doc);
    doc.setTextColor(0, 0, 0);
    
    // Draw Dynamic Heading
    let nextY = 15;
    if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
      nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15);
    } else {
      doc.setFont('Times', 'bold');
      doc.setFontSize(18);
      doc.text(currentOrg?.name || 'GreenByte Finance', 105, 15, { align: 'center' });
      nextY = 25;
    }
    
    doc.setFont('Times', 'normal');
    doc.setFontSize(14).text('Executive Summary Report', 105, nextY + 10, { align: 'center' });
    doc.setFontSize(bodyFontSize).text(`Period: ${startDate} to ${endDate}`, 105, nextY + 16, { align: 'center' });
    doc.setFont('Times', 'bold').setFontSize(bodyFontSize).text(`Generated on: ${new Date().toLocaleDateString()}`, 105, nextY + 22, { align: 'center' });

    // Activity in Range
    doc.setFontSize(headingFontSize).text('1. Activity During Period', 14, nextY + 30);
    
    const incomeRows = Object.entries(stats.incomeByCategory).map(([cat, amt]) => [cat, formatCurrency(amt)]);
    incomeRows.push([{ content: 'Total Income', styles: { fontStyle: 'bold' } }, { content: formatCurrency(stats.totalIncomeRange), styles: { fontStyle: 'bold' } }]);
    
    autoTable(doc, { 
      startY: nextY + 35, 
      head: [['Income Category', 'Amount']], 
      body: incomeRows,
      headStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize },
      bodyStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize }
    });

    const expY = (doc as any).lastAutoTable.finalY + 10;
    const expenseRows = Object.entries(stats.expenseByCategory).map(([cat, amt]) => [cat, formatCurrency(amt)]);
    expenseRows.push([{ content: 'Total Expenses', styles: { fontStyle: 'bold' } }, { content: formatCurrency(stats.totalExpenseRange), styles: { fontStyle: 'bold' } }]);

    autoTable(doc, { 
      startY: expY, 
      head: [['Expense Category', 'Amount']], 
      body: expenseRows,
      headStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize },
      bodyStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize }
    });

    // Status at Start
    const activityY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(headingFontSize).text('2. Financial Status at Start Date', 14, activityY);
    const startTable = [
      ['Cash in Hand', formatCurrency(stats.before.cash)],
      ['Net Bank Balance', formatCurrency(stats.before.bank)],
      ['Total Liquidity (Cash + Bank)', formatCurrency(stats.before.total)],
      ['Net Liability', formatCurrency(stats.before.liability)],
    ];
    autoTable(doc, { 
      startY: activityY + 5, 
      body: startTable, 
      bodyStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize }
    });

    // Status at End
    const endY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(headingFontSize).text('3. Financial Status at End Date', 14, endY);
    const endTable = [
      ['Cash in Hand', formatCurrency(stats.after.cash)],
      ['Net Bank Balance', formatCurrency(stats.after.bank)],
      ['Total Liquidity (Cash + Bank)', formatCurrency(stats.after.total)],
      ['Net Liability', formatCurrency(stats.after.liability)],
    ];
    autoTable(doc, { 
      startY: endY + 5, 
      body: endTable, 
      bodyStyles: { font: 'Times', textColor: '#000000', fontSize: bodyFontSize }
    });

    doc.save(`Summary_Report_${startDate}_to_${endDate}.pdf`);
  };

  const exportXLSX = () => {
    if (!stats) return;

    const wb = XLSX.utils.book_new();

    // Activity During Period
    const activitySheet = XLSX.utils.json_to_sheet([]);
    XLSX.utils.sheet_add_aoa(activitySheet, [['Activity During Period']], { origin: 'A1' });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Income Category', 'Amount']], { origin: 'A3' });
    XLSX.utils.sheet_add_json(activitySheet, Object.entries(stats.incomeByCategory).map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt) })), { origin: 'A4', skipHeader: true });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Total Income', formatCurrency(stats.totalIncomeRange)]], { origin: -1 });

    XLSX.utils.sheet_add_aoa(activitySheet, [['Expense Category', 'Amount']], { origin: 'D3' });
    XLSX.utils.sheet_add_json(activitySheet, Object.entries(stats.expenseByCategory).map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt) })), { origin: 'D4', skipHeader: true });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Total Expenses', formatCurrency(stats.totalExpenseRange)]], { origin: -1 });
    XLSX.utils.book_append_sheet(wb, activitySheet, "Activity");


    // Financial Status at Start Date
    const startSheetData = [
        ['Financial Status at Start Date'],
        [],
        ['Cash in Hand', formatCurrency(stats.before.cash)],
        ['Net Bank Balance', formatCurrency(stats.before.bank)],
        ['Total Liquidity (Cash + Bank)', formatCurrency(stats.before.total)],
        ['Net Liability', formatCurrency(stats.before.liability)],
    ];
    const startSheet = XLSX.utils.aoa_to_sheet(startSheetData);
    XLSX.utils.book_append_sheet(wb, startSheet, "Start Status");

    // Financial Status at End Date
    const endSheetData = [
        ['Financial Status at End Date'],
        [],
        ['Cash in Hand', formatCurrency(stats.after.cash)],
        ['Net Bank Balance', formatCurrency(stats.after.bank)],
        ['Total Liquidity (Cash + Bank)', formatCurrency(stats.after.total)],
        ['Net Liability', formatCurrency(stats.after.liability)],
    ];
    const endSheet = XLSX.utils.aoa_to_sheet(endSheetData);
    XLSX.utils.book_append_sheet(wb, endSheet, "End Status");

    XLSX.writeFile(wb, `Summary_Report_${startDate}_to_${endDate}.xlsx`);
  };

  const exportCSV = () => {
      if (!stats) return;

      const activitySheet = XLSX.utils.json_to_sheet([]);
      XLSX.utils.sheet_add_aoa(activitySheet, [['Activity During Period']], { origin: 'A1' });
      XLSX.utils.sheet_add_aoa(activitySheet, [['Income Category', 'Amount']], { origin: 'A3' });
      XLSX.utils.sheet_add_json(activitySheet, Object.entries(stats.incomeByCategory).map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt) })), { origin: 'A4', skipHeader: true });
      XLSX.utils.sheet_add_aoa(activitySheet, [['Total Income', formatCurrency(stats.totalIncomeRange)]], { origin: -1 });

      XLSX.utils.sheet_add_aoa(activitySheet, [['Expense Category', 'Amount']], { origin: 'D3' });
      XLSX.utils.sheet_add_json(activitySheet, Object.entries(stats.expenseByCategory).map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt) })), { origin: 'D4', skipHeader: true });
      XLSX.utils.sheet_add_aoa(activitySheet, [['Total Expenses', formatCurrency(stats.totalExpenseRange)]], { origin: -1 });

      const csv = XLSX.utils.sheet_to_csv(activitySheet);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `Summary_Report_Activity_${startDate}_to_${endDate}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const isLoading = incomeLoading || expenseLoading || accountsLoading || txLoading || liabilityLoading;

  return (
    <>
      <PageHeader title="Summary Report" description="Comparative financial standing and category analysis." />
      
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle>Selection Criteria</CardTitle></CardHeader>
          <CardContent>
            <div className="flex justify-between items-end">
              <div className="flex items-end gap-2">
                <div className="space-y-2">
                  <Label>Start Date</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
                </div>
                <div className="space-y-2">
                  <Label>End Date</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
                </div>
              </div>
              <div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button disabled={!stats || isLoading} className="w-auto">
                      <Download className="mr-2 h-4 w-4" />
                      Download
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem onClick={exportPDF}>PDF</DropdownMenuItem>
                    <DropdownMenuItem onClick={exportXLSX}>Excel (XLSX)</DropdownMenuItem>
                    <DropdownMenuItem onClick={exportCSV}>CSV</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </CardContent>
        </Card>

        {stats ? (
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="bg-muted/30">
              <CardHeader><CardTitle className="text-sm uppercase tracking-widest text-muted-foreground">Status at Start ({formatDate(new Date(startDate))})</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between"><span>Cash:</span><span className="font-bold">{formatCurrency(stats.before.cash)}</span></div>
                <div className="flex justify-between"><span>Bank:</span><span className="font-bold">{formatCurrency(stats.before.bank)}</span></div>
                <div className="flex justify-between pt-2 border-t font-black"><span>Liquidity:</span><span className="text-primary">{formatCurrency(stats.before.total)}</span></div>
                <div className="flex justify-between text-destructive"><span>Net Liability:</span><span className="font-bold">{formatCurrency(stats.before.liability)}</span></div>
              </CardContent>
            </Card>

            <Card className="bg-primary/5 border-primary/20">
              <CardHeader><CardTitle className="text-sm uppercase tracking-widest text-primary">Status at End ({formatDate(new Date(endDate))})</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between"><span>Cash:</span><span className="font-bold">{formatCurrency(stats.after.cash)}</span></div>
                <div className="flex justify-between"><span>Bank:</span><span className="font-bold">{formatCurrency(stats.after.bank)}</span></div>
                <div className="flex justify-between pt-2 border-t font-black"><span>Liquidity:</span><span className="text-primary">{formatCurrency(stats.after.total)}</span></div>
                <div className="flex justify-between text-destructive"><span>Net Liability:</span><span className="font-bold">{formatCurrency(stats.after.liability)}</span></div>
              </CardContent>
            </Card>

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
