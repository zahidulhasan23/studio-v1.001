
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
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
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
  
  const donationsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donations`));
  }, [firestore, userData?.organizationId]);

  const salariesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/salaries`));
  }, [firestore, userData?.organizationId]);

  const { data: incomeData } = useCollection<Income>(incomeQuery);
  const { data: expenseData } = useCollection<Expense>(expenseQuery);
  const { data: donationsData } = useCollection<Donation>(donationsQuery);
  const { data: salariesData } = useCollection<Salary>(salariesQuery);

  const handleGenerateReport = () => {
    if (!incomeData || !expenseData || !donationsData || !salariesData || !startDate || !endDate) return;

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
    
    const donationsInRange = donationsData.filter(d => {
      const itemDate = getD(d.date);
      return itemDate >= start && itemDate <= end;
    });

    const expenseInRange = expenseData.filter(e => {
      const itemDate = getD(e.date);
      return itemDate >= start && itemDate <= end;
    });
    
    const salariesInRange = salariesData.filter(s => {
      const itemDate = getD(s.date);
      return itemDate >= start && itemDate <= end;
    });

    const totalIncome = incomeInRange.reduce((sum, i) => sum + i.amount, 0) + donationsInRange.reduce((sum, d) => sum + d.amount, 0);
    const totalExpense = expenseInRange.reduce((sum, e) => sum + e.amount, 0) + salariesInRange.reduce((sum, s) => sum + s.amount, 0);

    const incomeByCategory = incomeInRange.reduce((acc, i) => {
      const category = i.category || 'Other';
      return { ...acc, [category]: (acc[category] || 0) + i.amount };
    }, {} as Record<string, number>);
    
    const incomeFromDonations = donationsInRange.reduce((sum, d) => sum + d.amount, 0);
    if (incomeFromDonations > 0) {
      incomeByCategory['Monthly Donation'] = (incomeByCategory['Monthly Donation'] || 0) + incomeFromDonations;
    }

    const expenseByCategory = expenseInRange.reduce((acc, e) => {
      const cat = e.category || 'Other';
      return { ...acc, [cat]: (acc[cat] || 0) + e.amount };
    }, {} as Record<string, number>);
    
    const expenseFromSalaries = salariesInRange.reduce((sum, s) => sum + s.amount, 0);
    if (expenseFromSalaries > 0) {
      expenseByCategory['Monthly Salary'] = (expenseByCategory['Monthly Salary'] || 0) + expenseFromSalaries;
    }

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

    const doc = new jsPDF();
    registerFonts(doc);

    let nextY = 15;
    if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
      nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15);
    } else {
      doc.setFont('Amiri', 'bold');
      doc.setFontSize(18);
      doc.text(currentOrg?.name || 'GreenByte Finance', 105, 15, { align: 'center' });
      nextY = 25;
    }

    doc.setFont('Amiri', 'normal');
    doc.setFontSize(14).text('Monthly Report', 105, nextY + 10, { align: 'center' });
    doc.setFont('Amiri', 'bold');
    doc.setFontSize(10).text(`Period: ${formatDate(new Date(startDate))} to ${formatDate(new Date(endDate))}`, 105, nextY + 16, { align: 'center' });

    const incomeRows: any[] = sortedIncomeCategories.map(([cat, amt]) => [cat, formatCurrency(amt as number)]);
    incomeRows.push(['Total Income', formatCurrency(reportData.totalIncome)]);

    autoTable(doc, {
      startY: nextY + 25,
      head: [['Income Category', 'Amount']],
      body: incomeRows,
      theme: 'striped',
      styles: { font: 'Amiri', textColor: '#000000' },
      headStyles: { fillColor: '#D3D3D3', font: 'Amiri', fontStyle: 'bold' },
      didParseCell: function (data) {
        if (data.row.index === incomeRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

    const expY = (doc as any).lastAutoTable.finalY + 10;
    const expenseRows: any[] = sortedExpenseCategories.map(([cat, amt]) => [cat, formatCurrency(amt as number)]);
    expenseRows.push(['Total Expenses', formatCurrency(reportData.totalExpense)]);

    autoTable(doc, {
      startY: expY,
      head: [['Expense Category', 'Amount']],
      body: expenseRows,
      theme: 'striped',
      styles: { font: 'Amiri', textColor: '#000000' },
      headStyles: { fillColor: '#D3D3D3', font: 'Amiri', fontStyle: 'bold' },
      didParseCell: function (data) {
        if (data.row.index === expenseRows.length - 1) {
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

    doc.save(`Monthly_Report_${startDate}_to_${endDate}.pdf`);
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
