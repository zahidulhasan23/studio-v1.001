'use client';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Download, Printer } from 'lucide-react';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer
} from 'recharts';
import { useCollection, useUser, useFirestore } from '@/firebase';
import type { Transaction } from '@/lib/types';
import { collection, query } from 'firebase/firestore';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';

const getCategoryReport = (type: 'Income' | 'Expense', transactions: Transaction[]) => {
    const categoryTotals: { [key: string]: number } = {};
    transactions
        .filter(t => t.type === type)
        .forEach(t => {
            if (!categoryTotals[t.category]) {
                categoryTotals[t.category] = 0;
            }
            categoryTotals[t.category] += t.amount;
        });

    return Object.entries(categoryTotals)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
};

const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];

export default function ReportsPage() {
    const { userData } = useUser();
    const firestore = useFirestore();
  
    const transactionsQuery = useMemoFirebase(() => {
      if (!firestore || !userData?.organizationId) return null;
      return query(
        collection(firestore, `organizations/${userData.organizationId}/transactions`)
      );
    }, [firestore, userData?.organizationId]);
  
    const { data: transactions, loading } = useCollection<Transaction>(transactionsQuery);

  const incomeByCategory = getCategoryReport('Income', transactions || []);
  const expenseByCategory = getCategoryReport('Expense', transactions || []);
  
  return (
    <>
      <PageHeader
        title="Reports"
        description="Analyze your financial performance."
      >
        <Button variant="outline">
          <Printer className="mr-2 h-4 w-4" />
          Print
        </Button>
        <Button>
          <Download className="mr-2 h-4 w-4" />
          Download
        </Button>
      </PageHeader>
      <Tabs defaultValue="overview">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="monthly">Monthly</TabsTrigger>
          <TabsTrigger value="yearly">Yearly</TabsTrigger>
          <TabsTrigger value="custom">Custom Range</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-4">
            { loading ? <p>Loading reports...</p> :
                <div className="grid gap-4 md:grid-cols-2">
                    <Card>
                    <CardHeader>
                        <CardTitle>Income by Category</CardTitle>
                        <CardDescription>A breakdown of your income sources.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie data={incomeByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                                {incomeByCategory.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                        </PieChart>
                        </ResponsiveContainer>
                    </CardContent>
                    </Card>
                    <Card>
                    <CardHeader>
                        <CardTitle>Expenses by Category</CardTitle>
                        <CardDescription>A breakdown of where your money is going.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie data={expenseByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                                {expenseByCategory.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                        </PieChart>
                        </ResponsiveContainer>
                    </CardContent>
                    </Card>
                </div>
            }
        </TabsContent>
        <TabsContent value="monthly" className="mt-4">
           <Card>
                <CardHeader>
                    <CardTitle>Monthly Report</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Monthly report view is coming soon.</p>
                </CardContent>
            </Card>
        </TabsContent>
        <TabsContent value="yearly" className="mt-4">
           <Card>
                <CardHeader>
                    <CardTitle>Yearly Report</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Yearly report view is coming soon.</p>
                </CardContent>
            </Card>
        </TabsContent>
        <TabsContent value="custom" className="mt-4">
           <Card>
                <CardHeader>
                    <CardTitle>Custom Date Range Report</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">Custom date range selection and report view is coming soon.</p>
                </CardContent>
            </Card>
        </TabsContent>
      </Tabs>
    </>
  );
}
