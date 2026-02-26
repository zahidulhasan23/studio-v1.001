
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  PlusCircle,
  MoreHorizontal,
  Loader2,
  Trash2,
  Pencil,
  Leaf,
  Briefcase,
  HeartHandshake,
  Book,
  GraduationCap,
  Utensils,
  Home,
  Car,
  Shirt,
  Gamepad,
  Film,
  Plane,
  Gift,
  ShoppingCart,
  Lock,
} from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCollection, useUser, useFirestore } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import {
  collection,
  query,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import type { Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const categoryFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  type: z.enum(['Income', 'Expense']),
  icon: z.string().min(1, 'Please select an icon.'),
});

type CategoryFormValues = z.infer<typeof categoryFormSchema>;

const iconList = [
  { name: 'Leaf', icon: Leaf },
  { name: 'Briefcase', icon: Briefcase },
  { name: 'HeartHandshake', icon: HeartHandshake },
  { name: 'Book', icon: Book },
  { name: 'GraduationCap', icon: GraduationCap },
  { name: 'Utensils', icon: Utensils },
  { name: 'Home', icon: Home },
  { name: 'Car', icon: Car },
  { name: 'Shirt', icon: Shirt },
  { name: 'Gamepad', icon: Gamepad },
  { name: 'Film', icon: Film },
  { name: 'Plane', icon: Plane },
  { name: 'Gift', icon: Gift },
  { name: 'ShoppingCart', icon: ShoppingCart },
];

const iconMap: { [key: string]: React.ComponentType<{ className?: string }> } = {
  Leaf,
  Briefcase,
  HeartHandshake,
  Book,
  GraduationCap,
  Utensils,
  Home,
  Car,
  Shirt,
  Gamepad,
  Film,
  Plane,
  Gift,
  ShoppingCart,
};

export default function CategoriesPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: {
      name: '',
      type: 'Expense',
      icon: 'Leaf',
    },
  });

  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/categories`));
  }, [firestore, userData?.organizationId]);

  const { data: categories, loading } = useCollection<Category>(categoriesQuery);

  const incomeCategories = (categories?.filter((c) => c.type === 'Income') || []).sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const expenseCategories = (categories?.filter((c) => c.type === 'Expense') || []).sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  if (!isGlobalAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Lock className="h-12 w-12 text-muted-foreground" />
        <h2 className="text-xl font-semibold">Access Restricted</h2>
        <p className="text-muted-foreground">Only the Global Admin can manage categories.</p>
      </div>
    );
  }

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedCategory(null);
    form.reset({
      name: '',
      type: 'Expense',
      icon: 'Leaf',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (category: Category) => {
    setDialogMode('edit');
    setSelectedCategory(category);
    form.reset({
      name: category.name,
      type: category.type,
      icon: category.icon,
    });
    setIsDialogOpen(true);
  };

  const handleDelete = (categoryId: string) => {
    if (!firestore || !userData?.organizationId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/categories`, categoryId);
    
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Category deleted', description: 'The category has been removed.' });
      })
      .catch((err) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  const onSubmit = (values: CategoryFormValues) => {
    if (!firestore || !userData?.organizationId) return;

    const categoryData = {
      ...values,
      organizationId: userData.organizationId,
    };

    if (dialogMode === 'add') {
      addDoc(collection(firestore, `organizations/${userData.organizationId}/categories`), categoryData)
        .then(() => {
          toast({ title: 'Category added', description: 'Successfully created category.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: `organizations/${userData.organizationId}/categories`,
            operation: 'create',
            requestResourceData: categoryData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    } else if (selectedCategory) {
      const docRef = doc(firestore, `organizations/${userData.organizationId}/categories`, selectedCategory.id);
      updateDoc(docRef, categoryData)
        .then(() => {
          toast({ title: 'Category updated', description: 'Changes saved.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: categoryData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    }
  };

  const CategoryTable = ({ data }: { data: Category[] }) => {
    if (!data.length) {
      return <p className="text-sm text-muted-foreground py-4">No categories found.</p>;
    }

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Icon</TableHead>
            <TableHead>Name</TableHead>
            <TableHead className="w-[80px]"></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((category) => {
            const Icon = iconMap[category.icon] || Leaf;
            return (
              <TableRow key={category.id}>
                <TableCell>
                  <div className="bg-accent p-2 rounded-md w-fit">
                    <Icon className="h-4 w-4 text-primary" />
                  </div>
                </TableCell>
                <TableCell className="font-medium">{category.name}</TableCell>
                <TableCell>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Actions</DropdownMenuLabel>
                      <DropdownMenuItem onClick={() => handleOpenEdit(category)}>
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-destructive"
                        onClick={() => handleDelete(category.id)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  return (
    <>
      <PageHeader
        title="Categories"
        description="Organize your transactions with custom categories."
      >
        <Button onClick={handleOpenAdd}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Category
        </Button>
      </PageHeader>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Income Categories</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <CategoryTable data={incomeCategories} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Expense Categories</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (
              <CategoryTable data={expenseCategories} />
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {dialogMode === 'add' ? 'Add Category' : 'Edit Category'}
            </DialogTitle>
            <DialogDescription>
              Define the category name, type, and icon.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Consulting, Rent" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="type"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Income">Income</SelectItem>
                        <SelectItem value="Expense">Expense</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="icon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Icon</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select icon" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <div className="grid grid-cols-5 gap-2 p-2">
                          {iconList.map((item) => (
                            <SelectItem
                              key={item.name}
                              value={item.name}
                              className="flex items-center justify-center p-2"
                            >
                              <item.icon className="h-4 w-4" />
                            </SelectItem>
                          ))}
                        </div>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setIsDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : null}
                  {dialogMode === 'add' ? 'Create' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
