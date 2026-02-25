import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollText } from 'lucide-react';

export default function LiabilitiesPage() {
  return (
    <>
      <PageHeader
        title="Liabilities"
        description="Track your organization's liabilities."
      />
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
          <CardTitle className="text-lg font-medium">Coming Soon</CardTitle>
          <ScrollText className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            This section is under construction. You will soon be able to manage your liabilities here.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
