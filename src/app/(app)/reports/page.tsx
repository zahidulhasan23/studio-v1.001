'use client';

import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, PieChart } from 'lucide-react';
import { useUser } from '@/firebase';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export default function ReportsPage() {
  const { userData, loading } = useUser();
  const router = useRouter();

  useEffect(() => {
    if (!loading && userData && !['Admin', 'Global Admin'].includes(userData.role)) {
      router.push('/dashboard');
    }
  }, [userData, loading, router]);

  if (loading) {
    return <div>Loading...</div>;
  }

  if (!userData || !['Admin', 'Global Admin'].includes(userData.role)) {
    return (
      <div className="space-y-8">
        <PageHeader title="Access Denied" />
        <div className="p-4">
          <p>You do not have permission to view this page.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Reports" />
      <div className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="hover:shadow-lg transition-shadow duration-300 flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-lg font-medium">Custom Report</CardTitle>
              <FileText className="h-6 w-6 text-muted-foreground" />
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-end">
              <p className="text-xs text-muted-foreground mb-2.5">
                Create a detailed, customized report based on your specific needs.
              </p>
              <Button asChild className="w-full">
                <Link href="/custom-report">View Custom Report</Link>
              </Button>
            </CardContent>
          </Card>
          <Card className="hover:shadow-lg transition-shadow duration-300 flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-lg font-medium">Summary Report</CardTitle>
              <PieChart className="h-6 w-6 text-muted-foreground" />
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-end">
              <p className="text-xs text-muted-foreground mb-2.5">
                Get a high-level overview of your financial data in a summary report.
              </p>
              <Button asChild className="w-full">
                <Link href="/custom-report/summary">View Summary Report</Link>
              </Button>
            </CardContent>
          </Card>
           <Card className="hover:shadow-lg transition-shadow duration-300 flex flex-col">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-lg font-medium">Monthly Report</CardTitle>
              <FileText className="h-6 w-6 text-muted-foreground" />
            </CardHeader>
            <CardContent className="flex-1 flex flex-col justify-end">
              <p className="text-xs text-muted-foreground mb-2.5">
                Generate a monthly report of income and expenses.
              </p>
              <Button asChild className="w-full">
                <Link href="/monthly-report">View Monthly Report</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
