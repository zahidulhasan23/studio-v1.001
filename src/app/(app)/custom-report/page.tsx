'use client';

import { useState, useMemo, useEffect } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Download, FileText, Loader2, Table as TableIcon, ShieldAlert } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, getDocs } from 'firebase/firestore';
import type { Income, Expense, BankTransaction, Liability, LiabilityPayment, Organization } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';

type ReportType = 'income' | 'expenses' | 'donations' | 'fees' | 'bank' | 'liabilities' | 'salary';
interface Category { id: string; name: string; type: 'Income' | 'Expense'; }

const allReportOptions: { id: ReportType; label: string; page: string }[] = [
  { id: 'income', label: 'General Income', page: 'income' },
  { id: 'expenses', label: 'Expenses', page: 'expenses' },
  { id: 'donations', label: 'Monthly Donations', page: 'donations' },
  { id: 'salary', label: 'Monthly Salary', page: 'expenses' },
  { id: 'fees', label: 'Student Fees', page: 'student-fees' },
  { id: 'bank', label: 'Bank Transactions', page: 'bank-transactions' },
  { id: 'liabilities', label: 'Liabilities & Payments', page: 'liabilities' },
];

export default function ReportsPage() {
  const { userData } = useUser();
  const firestore = useFirestore();

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<ReportType[]>([]);
  const [selectedIncomeCategories, setSelectedIncomeCategories] = useState<string[]>([]);
  const [selectedExpenseCategories, setSelectedExpenseCategories] = useState<string[]>([]);
  const [liabilityPaymentsData, setLiabilityPaymentsData] = useState<LiabilityPayment[]>([]);

  const userRole = userData?.role;
  const canAccessReports = userRole === 'Admin' || userRole === 'Global Admin';

  // Fetch all potential data sources
  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`), orderBy('takenDate', 'desc'));
  }, [firestore, userData?.organizationId]);

  const employeesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/employees`));
    }, [firestore, userData?.organizationId]);

  const donorsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donors`));
  }, [firestore, userData?.organizationId]);

  const categoryQuery = useMemoFirebase(() => {
      if (!firestore || !userData?.organizationId) return null;
      return query(collection(firestore, `organizations/${userData.organizationId}/categories`), orderBy('name', 'asc'));
  }, [firestore, userData?.organizationId]);

  const orgRef = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'organizations');
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankData, isLoading: bankLoading } = useCollection<BankTransaction>(bankQuery);
  const { data: liabilityData, isLoading: liabilityLoading } = useCollection<Liability>(liabilityQuery);
  const { data: employeesData, isLoading: employeesLoading } = useCollection<any>(employeesQuery);
  const { data: donorsData, isLoading: donorsLoading } = useCollection<any>(donorsQuery);
  const { data: allCategories, isLoading: categoriesLoading } = useCollection<Category>(categoryQuery);
  const { data: allOrgs, isLoading: orgsLoading } = useCollection<Organization>(orgRef);

  const incomeCategories = useMemo(() => (allCategories || []).filter(c => c.type === 'Income'), [allCategories]);
  const expenseCategories = useMemo(() => (allCategories || []).filter(c => c.type === 'Expense'), [allCategories]);

  const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

  const reportOptions = useMemo(() => {
    if (orgsLoading) {
      return [];
    }
    if (currentOrg && currentOrg.activePages !== undefined) {
      const activePagesLower = currentOrg.activePages.map(p => p.toLowerCase());
      return allReportOptions.filter(
        option =>
          activePagesLower.includes(option.page.toLowerCase()) ||
          activePagesLower.includes(`/${option.page.toLowerCase()}`)
      );
    }
    return allReportOptions;
  }, [currentOrg, orgsLoading]);

  useEffect(() => {
    if (!firestore || !liabilityData) return;

    const fetchLiabilityPayments = async () => {
      const allPayments: LiabilityPayment[] = [];
      for (const liability of liabilityData) {
        const paymentsQuery = query(collection(firestore, `organizations/${liability.organizationId}/liabilities/${liability.id}/payments`));
        const paymentsSnapshot = await getDocs(paymentsQuery);
        const payments = paymentsSnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as LiabilityPayment));
        allPayments.push(...payments);
      }
      setLiabilityPaymentsData(allPayments);
    };

    fetchLiabilityPayments();
  }, [firestore, liabilityData]);

  const filteredData = useMemo(() => {
    const start = startDate ? new Date(startDate) : new Date(0);
    const end = endDate ? new Date(endDate) : new Date();
    end.setHours(23, 59, 59, 999);

    if (endDate && (new Date(endDate) < new Date(startDate))) {
      return [];
    }

    const isWithin = (date: any) => {
      const d = date?.toDate ? date.toDate() : new Date(date);
      return d >= start && d <= end;
    };

    const incomeMatchesCategory = (item: Income) => {
        if (selectedIncomeCategories.length === 0) return true;
        return item.category ? selectedIncomeCategories.includes(item.category) : false;
    }

    const expenseMatchesCategory = (item: Expense) => {
        if (selectedExpenseCategories.length === 0) return true;
        return item.category ? selectedExpenseCategories.includes(item.category) : false;
    }

    const results: any[] = [];
    
    const processedIncome = (incomeData || []).map(i => ({
        ...i,
        isMonthly: (i.category === 'monthly Donation' || i.category === 'Monthly Donation' || !!i.donorId) && i.category !== 'Student Fees'
    }));

    const processedExpenses = (expenseData || []).map(e => ({
      ...e,
      isSalary: e.category === 'Monthly Salary' || !!e.employeeId
    }));

    if (selectedTypes.includes('income')) {
        processedIncome.filter(i => isWithin(i.date) && i.category !== 'Student Fees' && !i.isMonthly && incomeMatchesCategory(i)).forEach(i => results.push({ ...i, reportType: 'General Income' }));
    }
    if (selectedTypes.includes('donations')) {
        processedIncome.filter(i => isWithin(i.date) && i.isMonthly).forEach(i => {
            const donor = (donorsData || []).find(d => d.id === i.donorId);
            const date = i.date?.toDate ? i.date.toDate() : new Date(i.date);
            const monthYear = `(${date.toLocaleString('default', { month: 'short' })}-${date.getFullYear()})`;
            const description = donor ? `${donor.name} ${monthYear}` : `Monthly Donation ${monthYear}`;
            results.push({ ...i, reportType: 'Monthly Donation', category: 'Monthly Donation', description });
        });
    }
    if (selectedTypes.includes('fees')) {
      (incomeData || []).filter(i => isWithin(i.date) && i.category === 'Student Fees').forEach(i => results.push({ ...i, reportType: 'Student Fee' }));
    }
    if (selectedTypes.includes('expenses')) {
      processedExpenses.filter(e => isWithin(e.date) && !e.isSalary && expenseMatchesCategory(e)).forEach(e => results.push({ ...e, reportType: 'Expense' }));
    }
    if (selectedTypes.includes('salary')) {
        processedExpenses.filter(e => isWithin(e.date) && e.isSalary).forEach(e => {
            const employee = (employeesData || []).find(emp => emp.id === e.employeeId);
            const date = e.date?.toDate ? e.date.toDate() : new Date(e.date);
            const monthYear = `(${date.toLocaleString('default', { month: 'short' })}-${date.getFullYear()})`;
            const description = employee ? `${employee.name} ${monthYear}` : `Monthly Salary ${monthYear}`;
            results.push({ ...e, reportType: 'Monthly Salary', category: 'Monthly Salary', description });
        });
    }
    if (selectedTypes.includes('bank')) {
        (bankData || []).filter(b => isWithin(b.date)).forEach(b => results.push({ ...b, reportType: 'Bank Tx', category: b.type }));
    }
    if (selectedTypes.includes('liabilities')) {
        (liabilityData || []).filter(l => isWithin(l.takenDate)).forEach(l => results.push({ ...l, date: l.takenDate, reportType: `Liability (${l.lenderName})` }));
        (liabilityPaymentsData || []).filter(p => isWithin(p.paymentDate)).forEach(p => {
            const liability = liabilityData?.find(l => l.id === p.liabilityId);
            results.push({ ...p, date: p.paymentDate, reportType: `Payment (${liability?.lenderName})` });
        });
    }

    return results.sort((a, b) => {
      const dateA = a.date?.toDate ? a.date.toDate() : new Date(a.date);
      const dateB = b.date?.toDate ? b.date.toDate() : new Date(b.date);
      return dateB - dateA;
    });
  }, [incomeData, expenseData, bankData, liabilityData, liabilityPaymentsData, startDate, endDate, selectedTypes, selectedIncomeCategories, selectedExpenseCategories, employeesData, donorsData]);

  const reportSummary = useMemo(() => {
    const summary: Record<string, number> = {};
    filteredData.forEach(item => {
      const type = item.reportType;
      summary[type] = (summary[type] || 0) + (item.amount || item.currentBalance || 0);
    });
    return summary;
  }, [filteredData]);

  const exportCSV = () => {
    const headers = ['Date', 'Type', 'Description', 'Category', 'Amount'];
    const rows = filteredData.map(i => [
      formatDate(i.date?.toDate ? i.date.toDate() : new Date(i.date)),
      i.reportType,
      i.description || '',
      i.category || '-',
      i.amount || i.currentBalance || 0
    ]);
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `Report_${startDate || 'all'}_to_${endDate || 'all'}.csv`);
    link.click();
  };

  const exportXLSX = () => {
    const rows = filteredData.map(i => ({
      Date: formatDate(i.date?.toDate ? i.date.toDate() : new Date(i.date)),
      Type: i.reportType,
      Description: i.description || '',
      Category: i.category || '-',
      Amount: i.amount || i.currentBalance || 0
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Report");
    XLSX.writeFile(workbook, `Report_${startDate || 'all'}_to_${endDate || 'all'}.xlsx`);
  };

  const exportPDF = () => {
    const doc = new jsPDF();
    registerFonts(doc);
    
    // Draw Dynamic Heading
    let nextY = 15;
    if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
      nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15);
    } else {
      // Fallback if no lines configured
      doc.setFont('Times', 'bold');
      doc.setFontSize(18);
      doc.text(currentOrg?.name || 'GreenByte Finance', 105, 15, { align: 'center' });
      nextY = 25;
    }
    
    doc.setFont('Times', 'normal');
    doc.setFontSize(14);
    doc.text('Financial Activity Report', 105, nextY + 10, { align: 'center' });
    doc.setFontSize(10);
    doc.text(`Period: ${startDate || 'Start'} to ${endDate || 'Present'}`, 105, nextY + 16, { align: 'center' });

    const tableData = filteredData.map(i => [
      formatDate(i.date?.toDate ? i.date.toDate() : new Date(i.date)),
      i.reportType,
      i.description || '',
      i.category || '-',
      formatCurrency(i.amount || i.currentBalance || 0)
    ]);

    autoTable(doc, {
      startY: nextY + 25,
      head: [['Date', 'Type', 'Description', 'Category', 'Amount']],
      body: tableData,
      theme: 'striped',
      styles: { font: 'Times' },
      didParseCell: function (data) {
        const banglaRegex = /[\u0980-\u09FF]/; // Bengali character range
        if (data.cell.raw && banglaRegex.test(data.cell.raw.toString())) {
          data.cell.styles.font = 'Bangla';
        }
      }
    });

    // Summary at the end
    const finalY = (doc as any).lastAutoTable.finalY + 10;
    doc.setFontSize(12);
    doc.text('Summary Totals:', 14, finalY);
    Object.entries(reportSummary).forEach(([type, total], idx) => {
      doc.text(`${type}: ${formatCurrency(total)}`, 14, finalY + 7 + (idx * 6));
    });

    doc.save(`Report_${startDate || 'all'}_to_${endDate || 'all'}.pdf`);
  };

  const isLoading = incomeLoading || expenseLoading || bankLoading || liabilityLoading || orgsLoading || categoriesLoading || employeesLoading || donorsLoading;
  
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
      <PageHeader title="Custom Reports" description="Generate detailed reports by date range and transaction type." />
      
      <div className="space-y-6">
        <Card>
          <CardHeader><CardTitle className="text-lg">Report Configuration</CardTitle></CardHeader>
          <CardContent className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>End Date</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>

            <div className="space-y-3">
              <Label>Include Transaction Types</Label>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                {orgsLoading ? (
                  <div className="flex items-center justify-center col-span-full">
                    <Loader2 className="h-6 w-6 animate-spin" />
                  </div>
                ) : reportOptions.length > 0 ? (
                  reportOptions.map(opt => (
                    <div key={opt.id} className="flex items-center space-x-2 border p-3 rounded-md bg-accent/5">
                      <Checkbox
                        id={opt.id}
                        checked={selectedTypes.includes(opt.id)}
                        onCheckedChange={(checked) => {
                          setSelectedTypes(prev => checked ? [...prev, opt.id] : prev.filter(t => t !== opt.id));
                        }}
                      />
                      <label htmlFor={opt.id} className="text-xs font-medium cursor-pointer">{opt.label}</label>
                    </div>
                  ))
                ) : (
                  <p className="col-span-full text-sm text-muted-foreground">
                    No transaction types are active for this organization.
                  </p>
                )}
              </div>
            </div>

            {selectedTypes.includes('income') && (
                <div className="space-y-3 pt-4 border-t">
                    <Label>Income Categories (optional)</Label>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                        {categoriesLoading ? (
                            <Loader2 className="h-6 w-6 animate-spin" />
                        ) : (
                            incomeCategories.map(cat => (
                                <div key={cat.id} className="flex items-center space-x-2 border p-3 rounded-md bg-accent/5">
                                    <Checkbox
                                        id={`income-cat-${cat.id}`}
                                        checked={selectedIncomeCategories.includes(cat.name)}
                                        onCheckedChange={(checked) => {
                                            setSelectedIncomeCategories(prev =>
                                                checked ? [...prev, cat.name] : prev.filter(c => c !== cat.name)
                                            );
                                        }}
                                    />
                                    <label htmlFor={`income-cat-${cat.id}`} className="text-xs font-medium cursor-pointer">{cat.name}</label>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            {selectedTypes.includes('expenses') && (
                <div className="space-y-3 pt-4 border-t">
                    <Label>Expense Categories (optional)</Label>
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                        {categoriesLoading ? (
                            <Loader2 className="h-6 w-6 animate-spin" />
                        ) : (
                            expenseCategories.map(cat => (
                                <div key={cat.id} className="flex items-center space-x-2 border p-3 rounded-md bg-accent/5">
                                    <Checkbox
                                        id={`expense-cat-${cat.id}`}
                                        checked={selectedExpenseCategories.includes(cat.name)}
                                        onCheckedChange={(checked) => {
                                            setSelectedExpenseCategories(prev =>
                                                checked ? [...prev, cat.name] : prev.filter(c => c !== cat.name)
                                            );
                                        }}
                                    />
                                    <label htmlFor={`expense-cat-${cat.id}`} className="text-xs font-medium cursor-pointer">{cat.name}</label>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}

            <div className="flex flex-wrap gap-2 pt-4 border-t">
                <Button onClick={exportCSV} disabled={filteredData.length === 0 || isEndDateBeforeStartDate} variant="outline" size="sm">
                <TableIcon className="mr-2 h-4 w-4" /> CSV
              </Button>
              <Button onClick={exportXLSX} disabled={filteredData.length === 0 || isEndDateBeforeStartDate} variant="outline" size="sm">
                <Download className="mr-2 h-4 w-4" /> Excel
              </Button>
              <Button onClick={exportPDF} disabled={filteredData.length === 0 || isEndDateBeforeStartDate} size="sm">
                <FileText className="mr-2 h-4 w-4" /> PDF Report
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Results Preview */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Results Preview</CardTitle>
                <CardDescription>Showing {filteredData.length} records.</CardDescription>
              </div>
              <div className="text-right">
                {Object.entries(reportSummary).map(([type, total]) => (
                  <p key={type} className="text-[10px] font-bold uppercase text-muted-foreground">
                    {type}: <span className="text-primary">{formatCurrency(total)}</span>
                  </p>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div> : (
                isEndDateBeforeStartDate ? (
                    <div className="p-10 text-center text-destructive-foreground bg-destructive/80 rounded-md">
                      End date cannot be before the start date.
                    </div>
                ) : (
              <div className="max-h-[500px] overflow-auto border rounded-md">
                <table className="w-full text-sm">
                  <thead className="bg-muted sticky top-0">
                    <tr className="text-left">
                      <th className="p-2 border-b">Date</th>
                      <th className="p-2 border-b">Type</th>
                      <th className="p-2 border-b">Description</th>
                      <th className="p-2 border-b">Category</th>
                      <th className="p-2 border-b text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map((item, idx) => (
                      <tr key={idx} className="hover:bg-accent/5">
                        <td className="p-2 border-b whitespace-nowrap">{formatDate(item.date?.toDate ? item.date.toDate() : new Date(item.date))}</td>
                        <td className="p-2 border-b font-medium">{item.reportType}</td>
                        <td className="p-2 border-b italic text-muted-foreground truncate max-w-[200px]">{item.description || '-'}</td>
                        <td className="p-2 border-b">{item.category || '-'}</td>
                        <td className="p-2 border-b text-right font-bold">{formatCurrency(item.amount || item.currentBalance || 0)}</td>
                      </tr>
                    ))}
                    {filteredData.length === 0 && (
                      <tr><td colSpan={5} className="p-10 text-center text-muted-foreground italic">No data matches your selection.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
                )
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
