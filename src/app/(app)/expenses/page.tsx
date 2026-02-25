import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { PlusCircle } from 'lucide-react';

export default function ExpensesPage() {

  return (
    <>
      <PageHeader title="Expenses" description="Manage and track your expenses.">
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Expense
        </Button>
      </PageHeader>

      <div className="p-6 bg-card rounded-lg shadow-sm">
        <p>Data table for expenses will be displayed here.</p>
        <p className="text-muted-foreground">No expenses recorded yet. Click "Add Expense" to get started.</p>
      </div>
    </>
  );
}
