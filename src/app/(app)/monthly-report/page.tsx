'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Download, FileText, Loader2, Sparkles } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import type { Income, Expense, Organization, Donation, Salary } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import * as XLSX from 'xlsx';
import { createReportHeader, generatePdf, styleBangla } from '@/lib/pdf-utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

export default function MonthlyReportPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [reportData, setReportData] = useState<any>(null);

  const orgRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, userData?.organizationId]);
  const { data: allOrgs } = useCollection<Organization>(orgRef);
  const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`));
  }, [firestore, userData?.organizationId]);
  
  const { data: incomeData } = useCollection<Income>(incomeQuery);
  const { data: expenseData } = useCollection<Expense>(expenseQuery);

  const handleGenerateReport = () => {
    if (!incomeData || !expenseData || !startDate || !endDate) return;

    setIsLoading(true);

    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);

    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const getD = (d: any) => (d?.toDate ? d.toDate() : new Date(d));

    const incomeInRange = incomeData.filter(i => {
      const itemDate = getD(i.date);
      return itemDate >= start && itemDate <= end;
    });

    const expenseInRange = expenseData.filter(e => {
      const itemDate = getD(e.date);
      return itemDate >= start && itemDate <= end;
    });

    // Correctly categorize income
    const incomeByCategory = incomeInRange.reduce((acc, i) => {
      let category = i.category || 'Other';
      if (i.donorId && category !== 'Student Fees') {
        category = 'Monthly Donation';
      }
      return { ...acc, [category]: (acc[category] || 0) + i.amount };
    }, {} as Record<string, number>);

    // Correctly categorize expenses
    const expenseByCategory = expenseInRange.reduce((acc, e) => {
      let category = e.category || 'Other';
      if (e.employeeId) {
        category = 'Monthly Salary';
      }
      return { ...acc, [category]: (acc[category] || 0) + e.amount };
    }, {} as Record<string, number>);

    const totalIncome = Object.values(incomeByCategory).reduce((sum, amount) => sum + amount, 0);
    const totalExpense = Object.values(expenseByCategory).reduce((sum, amount) => sum + amount, 0);

    setReportData({
      totalIncome,
      totalExpense,
      incomeByCategory,
      expenseByCategory,
    });

    setIsLoading(false);
  };

  const sortedIncomeCategories = useMemo(() => {
    if (!reportData?.incomeByCategory) return [];
    return Object.entries(reportData.incomeByCategory).sort((a, b) => a[0].localeCompare(b[0]));
  }, [reportData?.incomeByCategory]);

  const sortedExpenseCategories = useMemo(() => {
    if (!reportData?.expenseByCategory) return [];
    return Object.entries(reportData.expenseByCategory).sort((a, b) => a[0].localeCompare(b[0]));
  }, [reportData?.expenseByCategory]);

  const exportPDF = () => {
    if (!reportData) return;

    const header = createReportHeader(currentOrg?.reportHeadingLines || [], currentOrg?.name || 'GreenByte Finance');

    const incomeRows = sortedIncomeCategories.map(([cat, amt]) => [styleBangla(cat), formatCurrency(amt as number)]);
    incomeRows.push(['Total Income', formatCurrency(reportData.totalIncome)]);

    const expenseRows = sortedExpenseCategories.map(([cat, amt]) => [styleBangla(cat), formatCurrency(amt as number)]);
    expenseRows.push(['Total Expenses', formatCurrency(reportData.totalExpense)]);

    const docDefinition = {
      content: [
        ...header,
        { text: 'Monthly Report', style: 'subheader' },
        { text: `Period: ${formatDate(new Date(startDate))} to ${formatDate(new Date(endDate))}`, style: 'subheader', margin: [0, 0, 0, 10] },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto'],
            body: [['Income Category', 'Amount'], ...incomeRows]
          },
          layout: 'lightHorizontalLines'
        },
        { text: '', margin: [0, 5, 0, 5] },
        {
          table: {
            headerRows: 1,
            widths: ['*', 'auto'],
            body: [['Expense Category', 'Amount'], ...expenseRows]
          },
          layout: 'lightHorizontalLines'
        },
      ],
      styles: {
        header: {
          fontSize: 18,
          bold: true,
          alignment: 'center',
          margin: [0, 0, 0, 10]
        },
        subheader: {
          fontSize: 14,
          bold: true,
          alignment: 'center',
          margin: [0, 0, 0, 5]
        }
      },
      defaultStyle: {
        font: 'Roboto'
      }
    };

    generatePdf(docDefinition);
  };

  const exportXLSX = () => {
    if (!reportData) return;

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([]);

    XLSX.utils.sheet_add_aoa(ws, [['Income']], { origin: 'A1' });
    XLSX.utils.sheet_add_json(ws, sortedIncomeCategories.map(([cat, amt]) => ({ Category: cat, Amount: amt })), { origin: 'A2' });
    XLSX.utils.sheet_add_aoa(ws, [['Total Income', reportData.totalIncome]], { origin: -1 });

    XLSX.utils.sheet_add_aoa(ws, [['Expenses']], { origin: 'D1' });
    XLSX.utils.sheet_add_json(ws, sortedExpenseCategories.map(([cat, amt]) => ({ Category: cat, Amount: amt })), { origin: 'D2' });
    XLSX.utils.sheet_add_aoa(ws, [['Total Expenses', reportData.totalExpense]], { origin: -1 });

    XLSX.utils.book_append_sheet(wb, ws, "Monthly Report");
    XLSX.writeFile(wb, `Monthly_Report_${startDate}_to_${endDate}.xlsx`);
  };

  return (
    <>
      <PageHeader title="Monthly Report" description="A summary of income and expenses for a selected period." />

      <div className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Selection Criteria</CardTitle>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button disabled={!reportData || isLoading} variant="outline">
                  <Download className="mr-2 h-4 w-4" />
                  Download
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuItem onClick={exportPDF}>PDF</DropdownMenuItem>
                <DropdownMenuItem onClick={exportXLSX}>Excel (XLSX)</DropdownMenuItem>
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
              <p>Generating your monthly report...</p>
            </CardContent>
          </Card>
        )}

        {reportData && !isLoading && (
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Income Activity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {sortedIncomeCategories.length > 0 ? (
                    sortedIncomeCategories.map(([cat, amt]) => (
                      <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span>{formatCurrency(amt as number)}</span></div>
                    ))
                  ) : <p className='text-sm text-muted-foreground'>No income recorded in this period.</p>}
                  <div className="flex justify-between pt-2 font-bold text-primary"><span>Total Income:</span><span>{formatCurrency(reportData.totalIncome)}</span></div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Expense Activity</CardTitle></CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {sortedExpenseCategories.length > 0 ? (
                    sortedExpenseCategories.map(([cat, amt]) => (
                      <div key={cat} className="flex justify-between text-sm py-1 border-b"><span>{cat}</span><span className="text-destructive">{formatCurrency(amt as number)}</span></div>
                    ))
                  ) : <p className='text-sm text-muted-foreground'>No expenses recorded in this period.</p>}
                  <div className="flex justify-between pt-2 font-bold text-destructive"><span>Total Expenses:</span><span>{formatCurrency(reportData.totalExpense)}</span></div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {!reportData && !isLoading && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-20 text-muted-foreground">
              <Sparkles className="h-10 w-10 mb-4 opacity-20" />
              <p>Select a date range and click Generate to create the report.</p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
