import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { transactions } from '@/lib/data';
import { Transaction } from '@/lib/types';
import { PlusCircle } from 'lucide-react';

export default function IncomePage() {
  const incomeTransactions = transactions.filter(t => t.type === 'Income');

  return (
    <>
      <PageHeader title="Income" description="Manage and track your income.">
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Income
        </Button>
      </PageHeader>
      
      {/* The DataTable component will be created in a later step */}
      <div className="p-6 bg-card rounded-lg shadow-sm">
        <p>Data table for income will be displayed here.</p>
        <p>Total Income Entries: {incomeTransactions.length}</p>
      </div>
    </>
  );
}
