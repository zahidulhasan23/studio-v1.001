import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';

export default function IncomePage() {
  return (
    <>
      <PageHeader title="Income" description="Manage and track your income.">
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Income
        </Button>
      </PageHeader>
      
      <div className="p-6 bg-card rounded-lg shadow-sm">
        <p>Data table for income will be displayed here.</p>
        <p className="text-muted-foreground">No income recorded yet. Click "Add Income" to get started.</p>
      </div>
    </>
  );
}
