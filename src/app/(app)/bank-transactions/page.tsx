import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Landmark } from 'lucide-react';

export default function BankTransactionsPage() {
  return (
    <>
      <PageHeader
        title="Bank Transactions"
        description="View and categorize your bank transactions."
      />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-lg font-medium">Coming Soon</CardTitle>
          <Landmark className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            This section is under construction. You will soon be able to link bank accounts and see transactions here.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
