'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, FileText, Loader2, Sparkles, ShieldAlert } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import type { Income, Expense, BankAccount, Liability, Organization, BankTransaction, LiabilityPayment } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const containsBangla = (text: string) => /[ঀ-৿]/.test(text);

export default function SummaryReportPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [stats, setStats] = useState<any>(null);

  const orgRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, userData?.organizationId]);
  const { data: allOrgs } = useCollection<Organization>(orgRef);
  const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

  const userRole = userData?.role;
  const canAccessReports = userRole === 'Admin' || userRole === 'Global Admin';

  const handleGenerateReport = async () => {
    if (!firestore || !userData?.organizationId || !startDate || !endDate) return;

    if (new Date(endDate) < new Date(startDate)) {
        setStats(null); 
        return;
    }

    setIsLoading(true);
    setStats(null);

    const orgId = userData.organizationId;
    
    const startParts = startDate.split('-').map(Number);
    const start = new Date(startParts[0], startParts[1] - 1, startParts[2]);

    const endParts = endDate.split('-').map(Number);
    const end = new Date(endParts[0], endParts[1] - 1, endParts[2]);
    end.setHours(23, 59, 59, 999);

    const endTimestamp = Timestamp.fromDate(end);

    const fetchData = async (path: string) => {
        const q = query(collection(firestore, `organizations/${orgId}/${path}`), where("date", "<=", endTimestamp));
        const snapshot = await getDocs(q);
        let data = snapshot.docs.map(d => ({...d.data(), id: d.id}) as any);
        
        if (path === 'student-fees') {
            data = data.map((item: any) => ({ ...item, date: item.paymentDate, category: 'Student Fees' }));
        }

        return data;
    }

    const fetchBankTransactions = async () => {
        const q = query(collection(firestore, `organizations/${orgId}/bankTransactions`), where("date", "<=", endTimestamp));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({...d.data(), id: d.id}) as BankTransaction);
    }

    const fetchAllLiabilities = async () => {
        const q = query(collection(firestore, `organizations/${orgId}/liabilities`));
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({...d.data(), id: d.id}) as Liability);
    };

    const fetchAllLiabilityPayments = async (liabilities: Liability[]) => {
      const allPayments = await Promise.all(
          liabilities.map(async (l) => {
              const paymentsSnapshot = await getDocs(collection(firestore, `organizations/${orgId}/liabilities/${l.id}/payments`));
              return paymentsSnapshot.docs.map(doc => doc.data() as LiabilityPayment);
          })
      );
      return allPayments.flat();
    };

    try {
        const [incomeData, studentFeeData, expenseData, bankAccounts, allLiabilitiesData, bankTransactions] = await Promise.all([
            fetchData('income'),
            fetchData('student-fees'),
            fetchData('expenses'),
            fetchData('bankAccounts'),
            fetchAllLiabilities(),
            fetchBankTransactions(),
        ]);

        const allLiabilityPayments = await fetchAllLiabilityPayments(allLiabilitiesData);

      let allIncome = [...incomeData, ...studentFeeData];

      // Normalize donation categories based on donorId or category name
      allIncome = allIncome.map(item => {
        const category = item.category || '';
        const lowerCategory = category.toLowerCase();

        if (lowerCategory === 'student fee' || lowerCategory === 'student fees') {
            return { ...item, category: 'Student Fees' };
        }

        if (item.donorId || lowerCategory === 'monthly donation') {
          return { ...item, category: 'Monthly Donation' };
        }
        return item;
      });

      const getD = (d: any) => d?.toDate ? d.toDate() : new Date(d);

      const incomeBeforeStart = allIncome
        .filter(i => getD(i.date) < start)
        .reduce((sum, i) => sum + i.amount, 0);

      const expenseBeforeStart = expenseData
        .filter(e => getD(e.date) < start)
        .reduce((sum, e) => sum + e.amount, 0);
      
      const cashAcc = bankAccounts.find((a:any) => a.accountName.toLowerCase().includes('cash'));
      const openingCash = (cashAcc?.initialBalance || 0) + incomeBeforeStart - expenseBeforeStart;
      
      const nonCashAccounts = bankAccounts.filter((a:any) => !a.accountName.toLowerCase().includes('cash'));

      const openingBankInitial = nonCashAccounts
        .filter((acc:any) => getD(acc.date) <= start)
        .reduce((sum:number, acc:any) => sum + (acc.initialBalance || 0), 0);

      const bankTxsBefore = bankTransactions.filter((tx:any) => {
        const txDate = getD(tx.date);
        if (txDate >= start) {
          return false;
        }
        const account = nonCashAccounts.find((acc:any) => acc.id === tx.bankAccountId);
        if (!account) {
          return false;
        }
        const accDate = getD(account.date);
        return txDate >= accDate;
      });

      const bankAdjustmentsBefore = bankTxsBefore.reduce((sum:number, tx:any) => {
        if (['Deposit', 'Profit'].includes(tx.type)) return sum + tx.amount;
        if (['Withdraw', 'Charges'].includes(tx.type)) return sum - tx.amount;
        return sum;
      }, 0);

      const openingBankBalance = openingBankInitial + bankAdjustmentsBefore;

      // Calculate Net Liability at Start Date
      const liabilitiesAmountBeforeStart = allLiabilitiesData
        .filter(l => l.takenDate && getD(l.takenDate) < start)
        .reduce((sum, l) => sum + l.amount, 0);

      const paymentsAmountBeforeStart = allLiabilityPayments
        .filter(p => p.paymentDate && getD(p.paymentDate) < start)
        .reduce((sum, p) => sum + p.amount, 0);

      const openingLiability = liabilitiesAmountBeforeStart - paymentsAmountBeforeStart;

      const incomeInRange = allIncome.filter(i => getD(i.date) >= start && getD(i.date) <= end);
      const expenseInRange = expenseData.filter(e => getD(e.date) >= start && getD(e.date) <= end);

      const totalIncomeRange = incomeInRange.reduce((sum, i) => sum + i.amount, 0);
      const totalExpenseRange = expenseInRange.reduce((sum, e) => sum + e.amount, 0);
      
      const incomeByCategory = incomeInRange.reduce((acc, i) => ({ ...acc, [i.category || 'Other']: (acc[i.category || 'Other'] || 0) + i.amount }), {} as Record<string, number>);
      
      const expenseByCategory = expenseInRange.reduce((acc, e) => {
        let cat = e.category || 'Other';
        if (e.employeeId) {
          cat = 'Monthly Salary';
        }
        return { ...acc, [cat]: (acc[cat] || 0) + e.amount };
      }, {} as Record<string, number>);

      const endCashBalance = openingCash + totalIncomeRange - totalExpenseRange;
      
      const newAccountsInitialBalanceInRange = nonCashAccounts
        .filter((acc: any) => getD(acc.date) > start && getD(acc.date) <= end)
        .reduce((sum: number, acc: any) => sum + (acc.initialBalance || 0), 0);

      const bankTxsInRange = bankTransactions.filter(tx => getD(tx.date) >= start && getD(tx.date) <= end);

      const depositsInRange = bankTxsInRange.filter(tx => tx.type === 'Deposit').reduce((sum, tx) => sum + tx.amount, 0);
      const profitsInRange = bankTxsInRange.filter(tx => tx.type === 'Profit').reduce((sum, tx) => sum + tx.amount, 0);
      const withdrawalsInRange = bankTxsInRange.filter(tx => tx.type === 'Withdraw').reduce((sum, tx) => sum + tx.amount, 0);
      const chargesInRange = bankTxsInRange.filter(tx => tx.type === 'Charges').reduce((sum, tx) => sum + tx.amount, 0);

      const endBankBalance = openingBankBalance + newAccountsInitialBalanceInRange + (depositsInRange + profitsInRange) - (withdrawalsInRange + chargesInRange);
      
      // Calculate Net Liability at End Date
      const liabilitiesAmountUptoEnd = allLiabilitiesData
        .filter(l => l.takenDate && getD(l.takenDate) <= end)
        .reduce((sum, l) => sum + l.amount, 0);
        
      const paymentsAmountUptoEnd = allLiabilityPayments
        .filter(p => p.paymentDate && getD(p.paymentDate) <= end)
        .reduce((sum, p) => sum + p.amount, 0);
        
      const endLiabilityBalance = liabilitiesAmountUptoEnd - paymentsAmountUptoEnd;

      setStats({
        incomeByCategory,
        expenseByCategory,
        totalIncomeRange,
        totalExpenseRange,
        before: {
          cash: openingCash,
          bank: openingBankBalance,
          liability: openingLiability,
          total: openingCash + openingBankBalance
        },
        after: {
          cash: endCashBalance, 
          bank: endBankBalance, 
          liability: endLiabilityBalance,
          total: endCashBalance + endBankBalance
        }
      });

    } catch (err) {
        console.error("Error generating report:", err);
        alert("An error occurred while generating the report. Please check the console for details.");
    } finally {
        setIsLoading(false);
    }
  };

  const sortedIncomeCategories = useMemo(() => {
    if (!stats?.incomeByCategory) return [];

    return Object.entries(stats.incomeByCategory).sort((a, b) => {
        if (a[0] === 'Monthly Donation') return -1;
        if (b[0] === 'Monthly Donation') return 1;
        return a[0].localeCompare(b[0]);
    });
  }, [stats?.incomeByCategory]);

  const sortedExpenseCategories = useMemo(() => {
    if (!stats?.expenseByCategory) return [];

    return Object.entries(stats.expenseByCategory).sort((a, b) => {
        if (a[0] === 'Monthly Salary') return -1;
        if (b[0] === 'Monthly Salary') return 1;
        return a[0].localeCompare(b[0]);
    });
  }, [stats?.expenseByCategory]);

  const exportPDF = () => {
    if (!stats) return;

    const headingFontSize = currentOrg?.pdfFontSizes?.headingFontSize || 12;
    const bodyFontSize = currentOrg?.pdfFontSizes?.bodyFontSize || 10;

    const doc = new jsPDF();
    registerFonts(doc);
    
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

    doc.setFontSize(headingFontSize).text('1. Activity During Period', 14, nextY + 30);
    
    const incomeRows: any[] = sortedIncomeCategories.map(([cat, amt]) => [cat, formatCurrency(amt as number)]);
    incomeRows.push(['Total Income', formatCurrency(stats.totalIncomeRange)]);
    
    autoTable(doc, { 
      startY: nextY + 35, 
      head: [['Income Category', 'Amount']], 
      body: incomeRows,
      theme: 'striped',
      styles: {
        font: 'Times',
        textColor: '#000000',
      },
      headStyles: {
        fillColor: '#D3D3D3',
      },
      didParseCell: function (data) {
        const banglaRegex = /[\u0980-\u09FF]/;
        if (data.cell.text && data.cell.text.some((str: string) => banglaRegex.test(str))) {
          data.cell.styles.font = 'Bangla';
        }
        if (data.row.index === incomeRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

    const expY = (doc as any).lastAutoTable.finalY + 10;
    const expenseRows: any[] = sortedExpenseCategories.map(([cat, amt]) => [cat, formatCurrency(amt as number)]);
    expenseRows.push(['Total Expenses', formatCurrency(stats.totalExpenseRange)]);

    autoTable(doc, { 
      startY: expY, 
      head: [['Expense Category', 'Amount']], 
      body: expenseRows,
      theme: 'striped',
      styles: {
        font: 'Times',
        textColor: '#000000',
      },
      headStyles: {
        fillColor: '#D3D3D3',
      },
      didParseCell: function (data) {
        const banglaRegex = /[\u0980-\u09FF]/;
        if (data.cell.text && data.cell.text.some((str: string) => banglaRegex.test(str))) {
          data.cell.styles.font = 'Bangla';
        }
        if (data.row.index === expenseRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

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
      styles: {
        font: 'Times',
        textColor: '#000000',
      },
      didParseCell: function (data) {
        const banglaRegex = /[\u0980-\u09FF]/;
        if (data.cell.text && data.cell.text.some((str: string) => banglaRegex.test(str))) {
          data.cell.styles.font = 'Bangla';
        }
      }
    });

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
      styles: {
        font: 'Times',
        textColor: '#000000',
      },
      didParseCell: function (data) {
        const banglaRegex = /[\u0980-\u09FF]/;
        if (data.cell.text && data.cell.text.some((str: string) => banglaRegex.test(str))) {
          data.cell.styles.font = 'Bangla';
        }
      }
    });

    doc.save(`Summary_Report_${startDate}_to_${endDate}.pdf`);
  };

  const exportXLSX = () => {
    if (!stats) return;

    const wb = XLSX.utils.book_new();

    const activitySheet = XLSX.utils.json_to_sheet([]);
    XLSX.utils.sheet_add_aoa(activitySheet, [['Activity During Period']], { origin: 'A1' });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Income Category', 'Amount']], { origin: 'A3' });
    XLSX.utils.sheet_add_json(activitySheet, sortedIncomeCategories.map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt as number) })), { origin: 'A4', skipHeader: true });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Total Income', formatCurrency(stats.totalIncomeRange)]], { origin: -1 });

    XLSX.utils.sheet_add_aoa(activitySheet, [['Expense Category', 'Amount']], { origin: 'D3' });
    XLSX.utils.sheet_add_json(activitySheet, sortedExpenseCategories.map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt as number) })), { origin: 'D4', skipHeader: true });
    XLSX.utils.sheet_add_aoa(activitySheet, [['Total Expenses', formatCurrency(stats.totalExpenseRange)]], { origin: -1 });
    XLSX.utils.book_append_sheet(wb, activitySheet, "Activity");

    const startSheetData = [
        ['Financial Status at Start Date'], [],
        ['Cash in Hand', formatCurrency(stats.before.cash)],
        ['Net Bank Balance', formatCurrency(stats.before.bank)],
        ['Total Liquidity (Cash + Bank)', formatCurrency(stats.before.total)],
        ['Net Liability', formatCurrency(stats.before.liability)],
    ];
    const startSheet = XLSX.utils.aoa_to_sheet(startSheetData);
    XLSX.utils.book_append_sheet(wb, startSheet, "Start Status");

    const endSheetData = [
        ['Financial Status at End Date'], [],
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
      XLSX.utils.sheet_add_json(activitySheet, sortedIncomeCategories.map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt as number) })), { origin: 'A4', skipHeader: true });
      XLSX.utils.sheet_add_aoa(activitySheet, [['Total Income', formatCurrency(stats.totalIncomeRange)]], { origin: -1 });

      XLSX.utils.sheet_add_aoa(activitySheet, [['Expense Category', 'Amount']], { origin: 'D3' });
      XLSX.utils.sheet_add_json(activitySheet, sortedExpenseCategories.map(([cat, amt]) => ({ Category: cat, Amount: formatCurrency(amt as number) })), { origin: 'D4', skipHeader: true });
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

  const isEndDateBeforeStartDate = useMemo(() => {
    if (startDate && endDate) {
      return new Date(endDate) < new Date(startDate);
    }
    return false;
  }, [startDate, endDate]);

  if (!userData) {
      return (
        <div className="flex items-center justify-center min-h-[400px]">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      );
  }

  if (!canAccessReports) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
          <ShieldAlert className="h-16 w-16 text-destructive opacity-50" />
          <h2 className="text-xl font-bold">Access Denied</h2>
          <p className="text-muted-foreground text-center max-w-xs">
            You do not have permission to view this page. Please contact an administrator.
          </p>
        </div>
      );
  }

  return (
    <>
      <PageHeader title="Summary Report" description="Comparative financial standing and category analysis." />
      
      <div className="space-y-6">
        <Card>
            <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Selection Criteria</CardTitle>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button disabled={!stats || isLoading || isEndDateBeforeStartDate} variant="outline">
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
            </CardHeader>
          <CardContent>
            <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-2">
                  <Label>Start Date</Label>
                  <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
                </div>
                <div className="space-y-2">
                  <Label>End Date</Label>
                  <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
                </div>
                 <Button onClick={handleGenerateReport} disabled={isLoading || !startDate || !endDate}>
                    {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />} Generate
                </Button>
            </div>
          </CardContent>
        </Card>

        {isLoading && (
             <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                    <Loader2 className="h-12 w-12 mb-4 animate-spin opacity-30" />
                    <p>Generating your financial summary...</p>
                </CardContent>
            </Card>
        )}

        {isEndDateBeforeStartDate && !isLoading && (
            <Card className="border-dashed border-destructive">
                <CardContent className="flex flex-col items-center justify-center py-20 text-destructive-foreground bg-destructive/80">
                    <p>End date cannot be before the start date.</p>
                </CardContent>
            </Card>
        )}

        {stats && !isLoading && !isEndDateBeforeStartDate && (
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
                  {sortedIncomeCategories.length > 0 ? 
                    sortedIncomeCategories.map(([cat, amt]) => (
                        <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span>{formatCurrency( amt as number)}</span></div>
                    )) : <p className='text-sm text-muted-foreground'>No income recorded in this period.</p>}
                  <div className="flex justify-between pt-2 font-bold text-primary"><span>Total Income:</span><span>{formatCurrency(stats.totalIncomeRange)}</span></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Expense Activity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                    {sortedExpenseCategories.length > 0 ? 
                        sortedExpenseCategories.map(([cat, amt]) => (
                            <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span className="text-destructive">{formatCurrency(amt as number)}</span></div>
                        )) : <p className='text-sm text-muted-foreground'>No expenses recorded in this period.</p>}
                  <div className="flex justify-between pt-2 font-bold text-destructive"><span>Total Expenses:</span><span>{formatCurrency(stats.totalExpenseRange)}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {!stats && !isLoading && !isEndDateBeforeStartDate && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Sparkles className="h-10 w-10 mb-4 opacity-20" />
              <p>Select a date range and click Generate to create the summary.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
