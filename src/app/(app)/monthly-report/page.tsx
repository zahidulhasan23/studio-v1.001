'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Download, FileText, Loader2, ShieldAlert } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import type { Income, Expense, BankAccount, Liability, Organization, Student, Employee, Donor } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const monthYearRegex = /\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/;

export default function MonthlyReportPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [reportData, setReportData] = useState<any>(null);

  const orgRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, userData?.organizationId]);
  const { data: allOrgs } = useCollection<Organization>(orgRef);
  const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

  const userRole = userData?.role;
  const canAccessReports = userRole === 'Admin' || userRole === 'Global Admin';

  const availableMonths = useMemo(() => {
    if (!currentOrg) return [];
    const start = new Date(currentOrg.fiscalYearStart || '2023-01-01');
    const end = new Date();
    end.setMonth(end.getMonth() + 1);
    let months = [];
    for (let d = start; d <= end; d.setMonth(d.getMonth() + 1)) {
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    return months.reverse();
  }, [currentOrg]);

  const handleGenerateReport = async () => {
    if (!firestore || !userData?.organizationId || !selectedMonth) return;

    setIsLoading(true);
    setReportData(null);

    const [year, month] = selectedMonth.split('-').map(Number);
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0, 23, 59, 59, 999);
    
    const startTimestamp = Timestamp.fromDate(startDate);
    const endTimestamp = Timestamp.fromDate(endDate);

    const fetchData = async (path: string, dateField: string = 'date') => {
        const q = query(
            collection(firestore, `organizations/${userData.organizationId}/${path}`),
            where(dateField, ">=", startTimestamp),
            where(dateField, "<=", endTimestamp)
        );
        const snapshot = await getDocs(q);
        return snapshot.docs.map(d => ({...d.data(), id: d.id}) as any);
    }

    try {
        const [income, expenses, studentFees, bankAccounts, liabilities, donors, employees] = await Promise.all([
            fetchData('income'),
            fetchData('expenses'),
            fetchData('student-fees', 'paymentDate'),
            getDocs(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`)).then(s => s.docs.map(d => d.data() as BankAccount)),
            getDocs(collection(firestore, `organizations/${userData.organizationId}/liabilities`)).then(s => s.docs.map(d => d.data() as Liability)),
            getDocs(collection(firestore, `organizations/${userData.organizationId}/donors`)).then(s => s.docs.map(d => ({ ...d.data(), id: d.id }) as Donor)),
            getDocs(collection(firestore, `organizations/${userData.organizationId}/employees`)).then(s => s.docs.map(d => ({ ...d.data(), id: d.id }) as Employee))
        ]);

        const getPersonName = (id: string, type: 'donor' | 'student' | 'employee') => {
            if (type === 'donor' || type === 'student') {
                const person = donors.find(p => p.id === id);
                return person ? person.name : 'Unknown';
            }
            if (type === 'employee') {
                const person = employees.find(p => p.id === id);
                return person ? person.name : 'Unknown';
            }
            return 'Unknown';
        };

        const allIncome = [
            ...income,
            ...studentFees.map(f => ({ ...f, date: f.paymentDate, category: 'Student Fee' }))
        ];

        const totalIncome = allIncome.reduce((sum, i) => sum + i.amount, 0);
        const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

        const incomeDetails = allIncome.map(i => {
            let description = i.description || 'N/A';
            if (i.donorId) {
                description = getPersonName(i.donorId, 'donor');
                const monthMatch = i.description?.match(monthYearRegex);
                if(monthMatch) description += ` (${monthMatch[1]}-${monthMatch[2].slice(-2)})`;
            }
            if (i.studentId) {
                description = getPersonName(i.studentId, 'student');
                description += ` (Fee for ${startDate.toLocaleString('default', { month: 'short' })}-${year.toString().slice(-2)})`;
            }
            return { date: formatDate(i.date.toDate()), category: i.category, description, amount: i.amount };
        });

        const expenseDetails = expenses.map(e => {
            let description = e.description || 'N/A';
            if (e.employeeId) {
                description = getPersonName(e.employeeId, 'employee');
                const monthMatch = e.description?.match(monthYearRegex);
                if(monthMatch) description += ` (${monthMatch[1]}-${year.toString().slice(-2)})`;
            }
            return { date: formatDate(e.date.toDate()), category: e.category, description, amount: e.amount };
        });

        setReportData({
            totalIncome,
            totalExpenses,
            incomeDetails,
            expenseDetails,
            net: totalIncome - totalExpenses,
            month: startDate.toLocaleString('default', { month: 'long', year: 'numeric' }),
        });

    } catch (err) {
        console.error("Error generating report:", err);
        alert("An error occurred while generating the report. Please check the console for details.");
    } finally {
        setIsLoading(false);
    }
  };

  const containsBangla = (text: string | null | undefined) => {
    if (!text) return false;
    const bengaliRegex = /[\u0980-\u09FF]/;
    return bengaliRegex.test(text);
  }

  const exportPDF = () => {
    if (!reportData) return;

    const doc = new jsPDF();
    registerFonts(doc);

    let nextY = 15;
    if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
        nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15);
    } else {
        doc.setFont('Times', 'bold').setFontSize(18).text(currentOrg?.name || 'GreenByte Finance', 105, 15, { align: 'center' });
        nextY = 25;
    }

    doc.setFont('Times', 'normal').setFontSize(14).text(`Monthly Financial Report for ${reportData.month}`, 105, nextY + 10, { align: 'center' });
    doc.setFont('Times', 'bold').setFontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, 105, nextY + 16, { align: 'center' });

    autoTable(doc, {
        startY: nextY + 25,
        head: [['Category', 'Amount']],
        body: [
            ['Total Income', formatCurrency(reportData.totalIncome)],
            ['Total Expenses', formatCurrency(reportData.totalExpenses)],
            ['Net (Income - Expenses)', formatCurrency(reportData.net)],
        ],
        theme: 'grid',
        styles: { font: 'Times', textColor: '#000000' },
        headStyles: { fillColor: '#D3D3D3' },
        didParseCell: function(data) {
          if (data.row.index === 2) {
            data.cell.styles.fontStyle = 'bold';
          }
          if (containsBangla(data.cell.text[0])) {
              data.cell.styles.font = 'Kalpurush';
          }
        }
    });

    let tableY = (doc as any).lastAutoTable.finalY + 10;

    if (reportData.incomeDetails.length > 0) {
        doc.setFont('Times', 'bold').setFontSize(12).text('Income Details', 14, tableY);
        autoTable(doc, {
            startY: tableY + 5,
            head: [['Date', 'Category', 'Description', 'Amount']],
            body: reportData.incomeDetails.map((i:any) => [i.date, i.category, i.description, formatCurrency(i.amount)]),
            theme: 'striped',
            styles: { font: 'Times', textColor: '#000000' },
            headStyles: { fillColor: '#D3D3D3' },
            didParseCell: function(data) {
              if (containsBangla(data.cell.text[0])) {
                  data.cell.styles.font = 'Kalpurush';
              }
            }
        });
        tableY = (doc as any).lastAutoTable.finalY + 10;
    }

    if (reportData.expenseDetails.length > 0) {
        doc.setFont('Times', 'bold').setFontSize(12).text('Expense Details', 14, tableY);
        autoTable(doc, {
            startY: tableY + 5,
            head: [['Date', 'Category', 'Description', 'Amount']],
            body: reportData.expenseDetails.map((e:any) => [e.date, e.category, e.description, formatCurrency(e.amount)]),
            theme: 'striped',
            styles: { font: 'Times', textColor: '#000000' },
            headStyles: { fillColor: '#D3D3D3' },
            didParseCell: function(data) {
              if (containsBangla(data.cell.text[0])) {
                  data.cell.styles.font = 'Kalpurush';
              }
            }
        });
    }

    doc.save(`Monthly_Report_${reportData.month.replace(' ', '_')}.pdf`);
  };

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
      <PageHeader title="Monthly Report" description="Detailed income and expense report for a selected month." />
      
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
                    </DropdownMenuContent>
                </DropdownMenu>
            </CardHeader>
            <CardContent>
                <div className="flex flex-wrap items-end gap-2">
                    <div className="space-y-2">
                        <label>Month</label>
                        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                            <SelectTrigger className="w-48">
                                <SelectValue placeholder="Select a month" />
                            </SelectTrigger>
                            <SelectContent>
                                {availableMonths.map(month => (
                                    <SelectItem key={month} value={month}>{new Date(month + '-02').toLocaleString('default', { month: 'long', year: 'numeric' })}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                    <Button onClick={handleGenerateReport} disabled={isLoading || !selectedMonth}>
                        {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileText className="mr-2 h-4 w-4" />} Generate
                    </Button>
                </div>
            </CardContent>
        </Card>

        {isLoading && (
            <Card className="border-dashed">
                <CardContent className="flex flex-col items-center justify-center py-20 text-muted-foreground">
                    <Loader2 className="h-12 w-12 mb-4 animate-spin opacity-30" />
                    <p>Generating your financial report...</p>
                </CardContent>
            </Card>
        )}

        {reportData && !isLoading && (
          <Card>
            <CardHeader>
              <CardTitle>Report for {reportData.month}</CardTitle>
              <CardDescription>A summary of income and expenses for the selected month.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-6 md:grid-cols-3">
                <div className="bg-green-100/50 p-4 rounded-lg">
                  <h3 className="font-semibold text-green-800">Total Income</h3>
                  <p className="text-2xl font-bold text-green-900">{formatCurrency(reportData.totalIncome)}</p>
                </div>
                <div className="bg-red-100/50 p-4 rounded-lg">
                  <h3 className="font-semibold text-red-800">Total Expenses</h3>
                  <p className="text-2xl font-bold text-red-900">{formatCurrency(reportData.totalExpenses)}</p>
                </div>
                <div className={`${reportData.net >= 0 ? 'bg-blue-100/50' : 'bg-yellow-100/50'} p-4 rounded-lg`}>
                   <h3 className={`font-semibold ${reportData.net >= 0 ? 'text-blue-800' : 'text-yellow-800'}`}>Net Balance</h3>
                  <p className={`text-2xl font-bold ${reportData.net >= 0 ? 'text-blue-900' : 'text-yellow-900'}`}>{formatCurrency(reportData.net)}</p>
                </div>
              </div>

              <div className="mt-8">
                <h3 className="font-semibold mb-4">Income Details</h3>
                {reportData.incomeDetails.length > 0 ? (
                    <div className="border rounded-md">
                        <table className="w-full text-sm"> 
                            <thead className="bg-muted/50">
                                <tr>
                                    <th className="p-2 text-left">Date</th>
                                    <th className="p-2 text-left">Category</th>
                                    <th className="p-2 text-left">Description</th>
                                    <th className="p-2 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reportData.incomeDetails.map((item: any, index: number) => (
                                    <tr key={index} className="border-b">
                                        <td className="p-2">{item.date}</td>
                                        <td className="p-2">{item.category}</td>
                                        <td className="p-2">{item.description}</td>
                                        <td className="p-2 text-right font-semibold text-green-700">{formatCurrency(item.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className='text-muted-foreground'>No income recorded for this month.</p>}
              </div>
              
              <div className="mt-8">
                <h3 className="font-semibold mb-4">Expense Details</h3>
                {reportData.expenseDetails.length > 0 ? (
                     <div className="border rounded-md">
                        <table className="w-full text-sm">
                            <thead className="bg-muted/50">
                                <tr>
                                    <th className="p-2 text-left">Date</th>
                                    <th className="p-2 text-left">Category</th>
                                    <th className="p-2 text-left">Description</th>
                                    <th className="p-2 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reportData.expenseDetails.map((item: any, index: number) => (
                                    <tr key={index} className="border-b">
                                        <td className="p-2">{item.date}</td>
                                        <td className="p-2">{item.category}</td>
                                        <td className="p-2">{item.description}</td>
                                        <td className="p-2 text-right font-semibold text-red-700">{formatCurrency(item.amount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : <p className='text-muted-foreground'>No expenses recorded for this month.</p>}
              </div>
            </CardContent>
          </Card>
        )}

      </div>
    </>
  );
}
