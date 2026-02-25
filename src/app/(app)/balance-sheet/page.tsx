import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Sheet } from 'lucide-react';

export default function BalanceSheetPage() {
  return (
    <>
      <PageHeader
        title="Balance Sheet"
        description="View your organization's balance sheet."
      />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-lg font-medium">Coming Soon</CardTitle>
          <Sheet className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            This section is under construction. You will soon be able to view your balance sheet here.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
