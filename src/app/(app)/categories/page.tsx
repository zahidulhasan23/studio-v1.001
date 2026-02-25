'use client';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PlusCircle, MoreHorizontal } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCollection } from '@/firebase';
import { useUser } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, where } from 'firebase/firestore';
import type { Category } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { Leaf, Briefcase, HeartHandshake, Book, GraduationCap, Utensils, Home, Car, Shirt, Gamepad, Film, Plane, Gift } from 'lucide-react';

const iconMap: { [key: string]: React.ComponentType<{ className?: string }> } = {
  HeartHandshake,
  Book,
  ShoppingCart: Briefcase,
  GraduationCap,
  Utensils,
  Home,
  Car,
  Shirt,
  Gamepad,
  Film,
  Plane,
  Gift,
  Leaf,
};

export default function CategoriesPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();

  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/categories`));
  }, [firestore, userData?.organizationId]);

  const { data: categories, loading } = useCollection<Category>(categoriesQuery);

  const incomeCategories = categories?.filter((c) => c.type === 'Income') || [];
  const expenseCategories = categories?.filter((c) => c.type === 'Expense') || [];

  const CategoryTable = ({ data }: { data: Category[] }) => {
    if (loading) {
        return <p>Loading categories...</p>
    }
    if (!data.length) {
        return <p>No categories found. Add one to get started.</p>
    }

    return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead className="hidden md:table-cell">Icon</TableHead>
          <TableHead>
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.map((category) => {
            const Icon = iconMap[category.icon as string] || Leaf;
            return (
          <TableRow key={category.id}>
            <TableCell className="font-medium">{category.name}</TableCell>
            <TableCell className="hidden md:table-cell">
                <Icon className="h-5 w-5 text-muted-foreground" />
            </TableCell>
            <TableCell>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button aria-haspopup="true" size="icon" variant="ghost">
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="sr-only">Toggle menu</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Actions</DropdownMenuLabel>
                  <DropdownMenuItem>Edit</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive">Delete</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </TableCell>
          </TableRow>
        )})}
      </TableBody>
    </Table>
  )};

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize your transactions with custom categories."
      >
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Category
        </Button>
      </PageHeader>
      <Card>
        <CardContent className="p-0">
          <Tabs defaultValue="income">
            <div className="border-b p-4">
              <TabsList>
                <TabsTrigger value="income">Income</TabsTrigger>
                <TabsTrigger value="expense">Expenses</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="income" className="p-6 pt-0">
              <CategoryTable data={incomeCategories} />
            </TabsContent>
            <TabsContent value="expense" className="p-6 pt-0">
              <CategoryTable data={expenseCategories} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </>
  );
}
