import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DollarSign } from 'lucide-react';

export default function DonationsPage() {
  return (
    <>
      <PageHeader
        title="Monthly Donations"
        description="Track and manage recurring donations."
      />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-lg font-medium">Coming Soon</CardTitle>
          <DollarSign className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            This section is under construction. You will soon be able to track monthly donations from your donors here.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
