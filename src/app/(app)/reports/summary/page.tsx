'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, TrendingUp, TrendingDown, DollarSign, Sparkles, AlertCircle } from 'lucide-react';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { collection, query, orderBy } from 'firebase/firestore';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import type { Income, Expense, Liability } from '@/lib/types';
import { formatCurrency } from '@/lib/utils';
import { generateFinancialInsight } from '@/app/actions';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';

export default function SummaryReportPage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);

  const incomeQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/income`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const expenseQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/expenses`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const liabilityQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/liabilities`), orderBy('date', 'desc'));
  }, [firestore, userData?.organizationId]);

  const { data: incomeList, loading: incomeLoading } = useCollection<Income>(incomeQuery);
  const { data: expenseList, loading: expenseLoading } = useCollection<Expense>(expenseQuery);
  const { data: liabilityList, loading: liabilityLoading } = useCollection<Liability>(liabilityQuery);

  const stats = useMemo(() => {
    const totalIncome = (incomeList || []).reduce((acc, t) => acc + t.amount, 0);
    const totalExpenses = (expenseList || []).reduce((acc, t) => acc + t.amount, 0);
    const totalDebt = (liabilityList || []).reduce((acc, l) => acc + l.currentBalance, 0);
    const netCashFlow = totalIncome - totalExpenses;

    return { totalIncome, totalExpenses, totalDebt, netCashFlow };
  }, [incomeList, expenseList, liabilityList]);

  const handleGenerateAiInsight = async () => {
    setIsAiLoading(true);
    const question = `Please provide a financial summary and analysis based on these numbers: Total Income is ${formatCurrency(stats.totalIncome)}, Total Expenses are ${formatCurrency(stats.totalExpenses)}, Net Cash Flow is ${formatCurrency(stats.netCashFlow)}, and Total Outstanding Debt is ${formatCurrency(stats.totalDebt)}. What are the key takeaways for my organization?`;
    
    const result = await generateFinancialInsight({ question });
    setIsAiLoading(false);
    
    if (result.success && result.data) {
      setAiAnalysis(result.data.analysis);
    }
  };

  const isLoading = incomeLoading || expenseLoading || liabilityLoading;

  return (
    <>
      <PageHeader
        title="Summary Report"
        description="A high-level overview of your organization's financial health."
      >
        <Button onClick={handleGenerateAiInsight} disabled={isAiLoading || isLoading}>
          {isAiLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
          AI Insights
        </Button>
      </PageHeader>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Total Income</CardTitle>
            <TrendingUp className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="text-sm">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <div className="text-xl font-bold">{formatCurrency(stats.totalIncome)}</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Total Expenses</CardTitle>
            <TrendingDown className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent className="text-sm">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <div className="text-xl font-bold text-destructive">{formatCurrency(stats.totalExpenses)}</div>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Net Cash Flow</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent className="text-sm">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
              <div className={`text-xl font-bold ${stats.netCashFlow >= 0 ? 'text-primary' : 'text-destructive'}`}>
                {formatCurrency(stats.netCashFlow)}
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-medium">Total Debt</CardTitle>
            <AlertCircle className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent className="text-sm">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <div className="text-xl font-bold text-orange-600">{formatCurrency(stats.totalDebt)}</div>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 space-y-6">
        {aiAnalysis && (
          <Alert className="bg-primary/5 border-primary/20">
            <Sparkles className="h-4 w-4 text-primary" />
            <AlertTitle className="text-primary font-semibold">AI Financial Analysis</AlertTitle>
            <AlertDescription className="text-sm leading-relaxed whitespace-pre-wrap mt-2">
              {aiAnalysis}
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Financial Position Details</CardTitle>
            <CardDescription>Breakdown of current organizational standing.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            <div className="space-y-4">
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Operating Margin</span>
                <span className="font-semibold text-sm">
                  {stats.totalIncome > 0 ? ((stats.netCashFlow / stats.totalIncome) * 100).toFixed(2) : 0}%
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Debt-to-Income Ratio</span>
                <span className="font-semibold text-orange-600 text-sm">
                  {stats.totalIncome > 0 ? ((stats.totalDebt / stats.totalIncome) * 100).toFixed(2) : 0}%
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b">
                <span className="text-muted-foreground">Expense Coverage</span>
                <span className="font-semibold text-sm">
                  {stats.totalExpenses > 0 ? (stats.totalIncome / stats.totalExpenses).toFixed(2) : 0}x
                </span>
              </div>
              <p className="text-[12px] text-muted-foreground mt-4">
                * Ratios are calculated based on total recorded historical data for this organization.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
