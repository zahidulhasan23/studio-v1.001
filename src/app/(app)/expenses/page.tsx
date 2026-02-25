import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { transactions } from '@/lib/data';
import { Transaction } from '@/lib/types';
import { PlusCircle } from 'lucide-react';

export default function ExpensesPage() {
  const expenseTransactions = transactions.filter(t => t.type === 'Expense');

  return (
    <>
      <PageHeader title="Expenses" description="Manage and track your expenses.">
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Expense
        </Button>
      </PageHeader>

      {/* The DataTable component will be created in a later step */}
      <div className="p-6 bg-card rounded-lg shadow-sm">
        <p>Data table for expenses will be displayed here.</p>
        <p>Total Expense Entries: {expenseTransactions.length}</p>
      </div>
    </>
  );
}
