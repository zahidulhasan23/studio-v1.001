'use client';

import { useMemo, useState, useRef } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { 
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Loader2, Eye, ShieldAlert, Filter, Search, RotateCcw, Download } from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query } from 'firebase/firestore';
import type { Income, Expense, BankTransaction, BankAccount, Liability, LiabilityPayment, Student, Employee, Donor, Organization } from '@/lib/types';
import { formatCurrency, formatDate } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ScrollButtons } from '@/components/ScrollButtons';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts, drawReportHeading } from '@/lib/pdf-utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

// Robust date parsing function
const toDate = (timestamp: any): Date | null => {
  if (!timestamp) return null;
  // Firestore Timestamp object
  if (timestamp.toDate) return timestamp.toDate();
  // Plain object from Firestore (after serialization, e.g., in testing)
  if (typeof timestamp.seconds === 'number' && typeof timestamp.nanoseconds === 'number') {
    return new Date(timestamp.seconds * 1000);
  }
  // ISO string
  if (typeof timestamp === 'string') {
    const date = new Date(timestamp);
    // Check if the date is valid
    if (!isNaN(date.getTime())) {
      return date;
    }
  }
  // Milliseconds number
  if (typeof timestamp === 'number') {
    return new Date(timestamp);
  }
  // If all else fails
  return null;
};

const monthYearRegex = /\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s(\d{4})\)/;
const studentFeeRegex = /\(Fee for (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4})\)/;

const useLedgerTransactions = (startDate?: Date, endDate?: Date, sortOrder: 'asc' | 'desc' = 'desc', searchTerm: string = '') => {
  const { userData } = useUser();
  const firestore = useFirestore();

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`));
  }, [firestore, userData?.organizationId]);

  const bankTxQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankTransactions`));
  }, [firestore, userData?.organizationId]);

  const bankQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/bankAccounts`));
  }, [firestore, userData?.organizationId]);

  const liabilitiesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`));
  }, [firestore, userData?.organizationId]);

  const liabilityPaymentsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilityPayments`));
  }, [firestore, userData?.organizationId]);

  const donorsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/donors`));
  }, [firestore, userData?.organizationId]);
  
  const employeesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/employees`));
  }, [firestore, userData?.organizationId]);

  const { data: incomeData, isLoading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseData, isLoading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: bankTxData, isLoading: bankTxLoading } = useCollection<BankTransaction>(bankTxQuery);
  const { data: bankData, isLoading: bankLoading } = useCollection<BankAccount>(bankQuery);
  const { data: liabilitiesData, isLoading: liabilitiesLoading } = useCollection<Liability>(liabilitiesQuery);
  const { data: liabilityPaymentsData, isLoading: paymentsLoading } = useCollection<LiabilityPayment>(liabilityPaymentsQuery);
  const { data: donorsData, isLoading: donorsLoading } = useCollection<Donor & Student>(donorsQuery);
  const { data: employeesData, isLoading: employeesLoading } = useCollection<Employee>(employeesQuery);

  const ledgerData = useMemo(() => {
    const isLoading = incomeLoading || expenseLoading || bankTxLoading || bankLoading || liabilitiesLoading || paymentsLoading || donorsLoading || employeesLoading;
    if (isLoading || !bankData || !incomeData || !expenseData || !bankTxData || !liabilitiesData || !liabilityPaymentsData || !donorsData || !employeesData) {
      return { transactions: [], isLoading: true };
    }

    const filteredIncome = incomeData.filter(t => !t.isTrashed);
    const filteredExpenses = expenseData.filter(t => !t.isTrashed);
    const filteredBankTxs = bankTxData.filter(t => !t.isTrashed);
    const filteredLiabilities = liabilitiesData.filter(t => !t.isTrashed);
    const filteredLiabilityPayments = liabilityPaymentsData.filter(t => !t.isTrashed);
    const peopleMap = new Map(donorsData.filter(d => !d.isTrashed).map(d => [d.id, d]));
    const employeeMap = new Map(employeesData.filter(e => !e.isTrashed).map(e => [e.id, e]));

    const cashAcc = bankData.find(b => b.accountName.toLowerCase().includes('cash') || b.bankName.toLowerCase().includes('physical'));
    const liabilitiesById = new Map(filteredLiabilities.map(l => [l.id, l]));

    const allTransactionsRaw = [
      ...filteredIncome.map(t => {
        const date = toDate(t.date);
        if (!date) return null;

        let category = t.category || 'Other';
        let description = t.description;
        let link = `/income?txId=${t.id}`;
        
        const personId = t.donorId || t.studentId;
        const person = personId ? peopleMap.get(personId) : null;

        if (person) {
            if (person.type === 'Student' || category === 'Student Fee' || category === 'Student Fees') {
                category = 'Student Fee';
                description = person.name;
                const feeMatch = t.description?.match(studentFeeRegex);
                if (feeMatch) {
                    description += ` (${feeMatch[1]}-${feeMatch[2].slice(-2)})`;
                }
                link = '/student-fees';
            } else if (person.type === 'Donor' || category === 'Monthly Donation') {
                category = 'Monthly Donation';
                description = person.name;
                const monthMatch = t.description.match(monthYearRegex);
                if (monthMatch) {
                    description += ` (${monthMatch[1]}-${monthMatch[2].slice(-2)})`;
                }
                link = '/donations';
            }
        }

        return {
          ...t,
          transactionType: 'Income' as const,
          date,
          category,
          description,
          link,
        };
      }),
      ...filteredExpenses.map(t => {
        const date = toDate(t.date);
        if (!date) return null;

        let category = t.category || 'Other';
        let description = t.description;
        let link = `/expenses?txId=${t.id}`;
        if (t.employeeId) {
          category = 'Monthly Salary';
          link = '/salary';
          const employee = employeeMap.get(t.employeeId);
          const monthMatch = t.description.match(monthYearRegex);
          
          if (employee) {
            description = employee.name;
            if (monthMatch) {
                description += ` (${monthMatch[1]}-${monthMatch[2].slice(-2)})`;
            }
          }
        }

        return { 
          ...t, 
          transactionType: 'Expense' as const, 
          date, 
          category, 
          description, 
          link: link 
        };
      }),
      ...filteredBankTxs.map(t => {
        const date = toDate(t.date);
        if (!date) return null;
        const bankAccount = bankData.find(acc => acc.id === t.bankAccountId);
        return { ...t, transactionType: t.type as 'Deposit' | 'Withdraw', date, category: bankAccount ? bankAccount.accountName : 'Bank Transfer', link: `/bank-transactions?txId=${t.id}` };
      }),
      ...filteredLiabilities.map(l => {
        const date = toDate(l.takenDate);
        if (!date) return null;
        return { ...l, transactionType: 'Liability' as const, date, description: l.description || l.lenderName, category: l.lenderName, link: `/liabilities?txId=${l.id}` };
      }),
      ...filteredLiabilityPayments.map(p => {
        const date = toDate(p.paymentDate);
        if (!date) return null;
        const parentLiability = liabilitiesById.get(p.liabilityId);
        if (!parentLiability) return null;
        return { ...p, transactionType: 'Liability Payment' as const, date, description: p.notes || `Payment for ${parentLiability.lenderName}`, category: parentLiability.lenderName, link: `/liabilities/${p.liabilityId}/payments?txId=${p.id}` };
      }),
    ];

    const allTransactions = allTransactionsRaw
      .filter((tx): tx is NonNullable<typeof tx> => tx !== null) // Type guard to remove nulls
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    const trueOpeningCash = cashAcc?.currentBalance || 0;
    const endNetBankBalance = bankData.filter(b => b.id !== cashAcc?.id).reduce((acc, b) => acc + b.currentBalance, 0);
    let trueOpeningBank = endNetBankBalance;

    for (let i = allTransactions.length - 1; i >= 0; i--) {
      const tx = allTransactions[i];
      if (tx.transactionType === 'Deposit') {
        trueOpeningBank -= tx.amount;
      } else if (tx.transactionType === 'Withdraw') {
        trueOpeningBank += tx.amount;
      }
    }
    
    const trueOpeningBalance = { cash: trueOpeningCash, bank: trueOpeningBank, total: trueOpeningCash + trueOpeningBank };

    let runningCash = trueOpeningCash;
    let runningBank = trueOpeningBank;
    const allTransactionsWithBalances = allTransactions.map(tx => {
      switch (tx.transactionType) {
        case 'Income': runningCash += tx.amount; break;
        case 'Expense': runningCash -= tx.amount; break;
        case 'Deposit': runningCash -= tx.amount; runningBank += tx.amount; break;
        case 'Withdraw': runningCash += tx.amount; runningBank -= tx.amount; break;
        case 'Liability': runningCash += tx.amount; break;
        case 'Liability Payment': runningCash -= tx.amount; break;
      }
      const displayAmount = (tx.transactionType === 'Expense' || tx.transactionType === 'Withdraw' || tx.transactionType === 'Liability Payment') ? -tx.amount : tx.amount;
      return { ...tx, displayAmount, cashBalance: runningCash, bankBalance: runningBank, totalBalance: runningCash + runningBank };
    });
    
    const normalizedStartDate = startDate ? new Date(new Date(startDate).setHours(0, 0, 0, 0)) : null;
    const normalizedEndDate = endDate ? new Date(new Date(endDate).setHours(23, 59, 59, 999)) : null;

    let beforeBalance = { ...trueOpeningBalance };
    if (normalizedStartDate) {
        const lastTxBeforeStartDate = allTransactionsWithBalances.filter(tx => tx.date < normalizedStartDate).pop();
        if(lastTxBeforeStartDate) {
            beforeBalance = { cash: lastTxBeforeStartDate.cashBalance, bank: lastTxBeforeStartDate.bankBalance, total: lastTxBeforeStartDate.totalBalance };
        } 
    }

    let filteredTransactions = allTransactionsWithBalances.filter(tx => {
        if (normalizedStartDate && tx.date < normalizedStartDate) return false;
        if (normalizedEndDate && tx.date > normalizedEndDate) return false;
        if (searchTerm) {
          const s = searchTerm.toLowerCase();
          const desc = (tx.description || '').toLowerCase();
          const cat = (tx.category || '').toLowerCase();
          const amt = tx.amount.toString();
          return desc.includes(s) || cat.includes(s) || amt.includes(s);
        }
        return true;
    });

    const baseDate = cashAcc?.baseBalanceDate ? toDate(cashAcc.baseBalanceDate) : null;
    const oldestTxDate = allTransactions.length > 0 ? allTransactions[0].date : new Date();
    
    const initialBalanceDate = normalizedStartDate 
      ? new Date(normalizedStartDate.getTime() - 86400000) 
      : (baseDate ? new Date(baseDate.getTime() - 86400000) : new Date(oldestTxDate.getTime() - 86400000));

    const initialBalanceDescription = normalizedStartDate 
      ? `Balance before ${formatDate(normalizedStartDate)}`
      : `Opening Balance as of ${formatDate(baseDate || oldestTxDate)}`;

    const initialBalanceRow = {
      id: 'initial-balance',
      date: initialBalanceDate,
      transactionType: normalizedStartDate ? 'Before Balance' as const : 'Opening Balance' as const,
      category: '-',
      description: initialBalanceDescription,
      displayAmount: 0,
      cashBalance: beforeBalance.cash,
      bankBalance: beforeBalance.bank,
      totalBalance: beforeBalance.total,
      link: null,
    };

    const transactionsForDisplay = [...filteredTransactions];
    if (sortOrder === 'desc') {
        transactionsForDisplay.reverse();
    }

    const finalTransactions = sortOrder === 'desc'
      ? [...transactionsForDisplay, initialBalanceRow]
      : [initialBalanceRow, ...transactionsForDisplay];

    return { transactions: finalTransactions, isLoading: false };

  }, [incomeData, expenseData, bankTxData, bankData, liabilitiesData, liabilityPaymentsData, donorsData, employeesData, incomeLoading, expenseLoading, bankTxLoading, bankLoading, liabilitiesLoading, paymentsLoading, donorsLoading, employeesLoading, startDate, endDate, sortOrder, searchTerm]);

  return ledgerData;
};

export default function LedgerPage() {
    const { userData } = useUser();
    const [startDate, setStartDate] = useState<Date | undefined>();
    const [endDate, setEndDate] = useState<Date | undefined>();
    const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const { transactions, isLoading } = useLedgerTransactions(startDate, endDate, sortOrder, searchTerm);
    const scrollableRef = useRef<HTMLDivElement>(null);
    const firestore = useFirestore();

    const orgRef = useMemoFirebase(() => {
        if (!firestore || !userData?.organizationId) return null;
        return query(collection(firestore, 'organizations'));
      }, [firestore, userData?.organizationId]);
    const { data: allOrgs } = useCollection<Organization>(orgRef);
    const currentOrg = allOrgs?.find(o => o.id === userData?.organizationId);

    const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const newStartDate = e.target.value ? new Date(e.target.value) : undefined;
        setStartDate(newStartDate);
        if (newStartDate && endDate && newStartDate > endDate) {
            setEndDate(newStartDate);
        }
    };

    const handleResetFilters = () => {
        setStartDate(undefined);
        setEndDate(undefined);
        setSortOrder('desc');
        setSearchTerm('');
    };

    const formatDateForInput = (date: Date | undefined): string => {
        if (!date) return '';
        const tempDate = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
        return tempDate.toISOString().split('T')[0];
    };

    const containsBangla = (text: string | null | undefined) => {
        if (!text) return false;
        const bengaliRegex = /[\u0980-\u09FF]/;
        return bengaliRegex.test(text);
    }

    const exportPDF = () => {
        if (!transactions) return;

        const doc = new jsPDF({ orientation: 'landscape' });
        registerFonts(doc);

        let nextY = 15;
        if (currentOrg?.reportHeadingLines && currentOrg.reportHeadingLines.length > 0) {
          nextY = drawReportHeading(doc, currentOrg.reportHeadingLines, 15, 'landscape');
        } else {
          doc.setFont('Times', 'bold');
          doc.setFontSize(18);
          doc.text(currentOrg?.name || 'GreenByte Finance', 148.5, 15, { align: 'center' });
          nextY = 25;
        }

        doc.setFont('Times', 'normal');
        doc.setFontSize(14).text('General Ledger', 148.5, nextY + 10, { align: 'center' });
        if (startDate && endDate) {
            doc.setFontSize(10).text(`Period: ${formatDate(startDate)} to ${formatDate(endDate)}`, 148.5, nextY + 16, { align: 'center' });
        }
        doc.setFont('Times', 'bold').setFontSize(10).text(`Generated on: ${new Date().toLocaleDateString()}`, 148.5, nextY + 22, { align: 'center' });

        const head = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Cash Balance', 'Bank Balance', 'Total Balance']];
        const body = transactions.map((tx: any) => [
          formatDate(tx.date),
          tx.transactionType,
          tx.category || '-',
          tx.description || '-',
          tx.id === 'initial-balance' ? '-' : formatCurrency(tx.displayAmount),
          formatCurrency(tx.cashBalance),
          formatCurrency(tx.bankBalance),
          formatCurrency(tx.totalBalance),
        ]);

        autoTable(doc, {
          startY: nextY + 30,
          head: head,
          body: body,
          theme: 'striped',
          styles: {
            font: 'Times',
            textColor: '#000000',
            cellWidth: 'wrap'
          },
          headStyles: {
            fillColor: '#D3D3D3',
          },
          columnStyles: {
              0: { cellWidth: 22 }, // Date
              1: { cellWidth: 28 }, // Type
              2: { cellWidth: 40 }, // Category
              3: { cellWidth: 'auto' }, // Description
              4: { cellWidth: 25 }, // Amount
              5: { cellWidth: 30 }, // Cash
              6: { cellWidth: 30 }, // Bank
              7: { cellWidth: 30 }, // Total
          },
          didParseCell: function (data) {
            if (data.row.section === 'body') {
                const tx = transactions[data.row.index];
                if (tx?.id === 'initial-balance') {
                    data.cell.styles.fontStyle = 'bold';
                }
                if (containsBangla(data.cell.text[0])) {
                    data.cell.styles.font = 'Kalpurush';
                }
            }
            if (data.column.index >= 4) {
                data.cell.styles.halign = 'right';
            }
          }
        });

        const startStr = startDate ? formatDateForInput(startDate) : 'start';
        const endStr = endDate ? formatDateForInput(endDate) : 'end';
        doc.save(`Ledger_Report_${startStr}_to_${endStr}.pdf`);
    };

    if (!userData) {
        return (
          <div className="flex items-center justify-center min-h-[400px]">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        );
    }

    if (![ 'Viewer', 'Contributor', 'Admin', 'Global Admin'].includes(userData.role)) {
        return (
          <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <ShieldAlert className="h-16 w-16 text-destructive opacity-50" />
            <h2 className="text-xl font-bold">Access Denied</h2>
            <p className="text-muted-foreground text-center max-w-xs">
              You do not have permission to view this page.
            </p>
          </div>
        );
    }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
      <PageHeader 
        title="General Ledger"
        description="A chronological record of all financial transactions with running balances."
      />
      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                  <CardTitle>All Transactions</CardTitle>
                  <CardDescription>A chronological record of all financial transactions with running balances.</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                  <div className="relative w-full md:w-[300px]">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input placeholder="Search by description, category, amount..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                  </div>
                  <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                      <Filter className="mr-2 h-4 w-4" />
                      Filter
                  </Button>
              </div>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
              <div className="flex flex-wrap items-end gap-4 pt-4">
                  <div>
                      <label className='text-sm font-medium'>Start Date</label>
                      <Input 
                          type="date" 
                          className="w-full" 
                          value={formatDateForInput(startDate)}
                          onChange={handleStartDateChange} 
                      />
                  </div>
                  <div>
                      <label className='text-sm font-medium'>End Date</label>
                      <Input 
                          type="date" 
                          className="w-full" 
                          value={formatDateForInput(endDate)}
                          min={formatDateForInput(startDate)}
                          onChange={e => setEndDate(e.target.value ? new Date(e.target.value) : undefined)} 
                      />
                  </div>
                  <div>
                      <label className='text-sm font-medium'>Sort Order</label>
                      <Select value={sortOrder} onValueChange={(value: 'asc' | 'desc') => setSortOrder(value)}>
                          <SelectTrigger className="w-full md:w-[180px]">
                              <SelectValue placeholder="Sort by" />
                          </SelectTrigger>
                          <SelectContent>
                              <SelectItem value="desc">Latest to Oldest</SelectItem>
                              <SelectItem value="asc">Oldest to Latest</SelectItem>
                          </SelectContent>
                      </Select>
                  </div>
                  <Button variant="ghost" onClick={handleResetFilters} className="h-9">
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Reset
                  </Button>

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" disabled={isLoading}>
                            <Download className="mr-2 h-4 w-4" />
                            Download
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                        <DropdownMenuItem onClick={exportPDF}>PDF</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
              </div>
            </div>
          </CardHeader>
        </div>
        <CardContent className="flex-1 p-0 overflow-hidden relative">
          <div ref={scrollableRef} className="overflow-auto w-full h-full border-t">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                <TableRow>
                  <TableHead className="whitespace-nowrap bg-background">Date</TableHead>
                  <TableHead className="whitespace-nowrap bg-background">Type</TableHead>
                  <TableHead className="whitespace-nowrap bg-background">Category</TableHead>
                  <TableHead className="whitespace-nowrap bg-background">Description</TableHead>
                  <TableHead className="text-right whitespace-nowrap bg-background">Amount</TableHead>
                  <TableHead className="text-right whitespace-nowrap bg-background">Cash Balance</TableHead>
                  <TableHead className="text-right whitespace-nowrap bg-background">Bank Balance</TableHead>
                  <TableHead className="text-right whitespace-nowrap bg-background">Total Balance</TableHead>
                  <TableHead className="text-center whitespace-nowrap bg-background">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {transactions.map((tx: any) => (
                  <TableRow key={tx.id + (tx.id === 'initial-balance' ? '-balance-row' : '')} className={tx.id === 'initial-balance' ? 'bg-muted/50 font-semibold' : ''}>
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
                      tx.id === 'initial-balance' ? 'text-muted-foreground' 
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
                      No transactions found for the selected criteria.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
           <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>
    </div>
  );
}
