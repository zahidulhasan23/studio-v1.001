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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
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
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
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
import { Badge } from '@/components/ui/badge';

const categoryFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  type: z.enum(['Income', 'Expense']),
  icon: z.string().min(1, 'Please select an icon.'),
  status: z.enum(['Active', 'Inactive']),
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
  Leaf, Briefcase, HeartHandshake, Book, GraduationCap, Utensils, Home, Car, Shirt, Gamepad, Film, Plane, Gift, ShoppingCart
};

export default function CategoriesPage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const userRole = userData?.role;
  const canAdd = userRole === 'Admin' || userRole === 'Global Admin';
  const canEdit = userRole === 'Global Admin';
  const canDelete = userRole === 'Global Admin';

  const form = useForm<CategoryFormValues>({
    resolver: zodResolver(categoryFormSchema),
    defaultValues: { name: '', type: 'Expense', icon: 'Leaf', status: 'Active' },
  });

  const categoriesQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(collection(firestore, `organizations/${userData.organizationId}/categories`));
  }, [firestore, userData?.organizationId]);

  const { data: categories, isLoading: loading } = useCollection<Category>(categoriesQuery);

  const confirmDelete = (id: string) => { setDeleteTargetId(id); setIsDeleteDialogOpen(true); };
  const handleDelete = async () => {
    if (!canDelete) {
        toast({ title: 'Permission Denied', description: 'You are not authorized to delete categories.', variant: 'destructive' });
        return;
    }
    if (!firestore || !userData?.organizationId || !deleteTargetId) return;
    const docRef = doc(firestore, `organizations/${userData.organizationId}/categories`, deleteTargetId);
    await deleteDoc(docRef);
    toast({ title: 'Category deleted' });
    setIsDeleteDialogOpen(false);
  };

  const toggleStatus = async (category: Category) => {
    if (!canEdit) {
        toast({ title: 'Permission Denied', description: 'You are not authorized to edit categories.', variant: 'destructive' });
        return;
    }
    if (!firestore || !userData?.organizationId) return;
    const newStatus = (category.status || 'Active') === 'Active' ? 'Inactive' : 'Active';
    const docRef = doc(firestore, `organizations/${userData.organizationId}/categories`, category.id);
    await updateDoc(docRef, { status: newStatus });
    toast({ title: `Category status updated to ${newStatus}` });
  };

  const onSubmit = async (values: CategoryFormValues) => {
    if (!firestore || !userData?.organizationId) return;

    if (dialogMode === 'add' && !canAdd) {
        toast({ title: 'Permission Denied', description: 'You are not authorized to add categories.', variant: 'destructive' });
        return;
    }
    if (dialogMode === 'edit' && !canEdit) {
        toast({ title: 'Permission Denied', description: 'You are not authorized to edit categories.', variant: 'destructive' });
        return;
    }

    const categoryData = { ...values, organizationId: userData.organizationId };
    if (dialogMode === 'add') {
      await addDoc(collection(firestore, `organizations/${userData.organizationId}/categories`), categoryData);
      toast({ title: 'Category added' });
    } else if (selectedCategory) {
      await updateDoc(doc(firestore, `organizations/${userData.organizationId}/categories`, selectedCategory.id), categoryData);
      toast({ title: 'Category updated' });
    }
    setIsDialogOpen(false);
  };

  if (loading) {
      return <div className="flex items-center justify-center h-64"><Loader2 className="animate-spin h-8 w-8 text-primary"/></div>;
  }

  return (
    <>
      <PageHeader title="Categories" description="Organize your transactions.">
        {canAdd && <Button onClick={() => { setDialogMode('add'); setSelectedCategory(null); form.reset({ name: '', type: 'Expense', icon: 'Leaf', status: 'Active' }); setIsDialogOpen(true); }}><PlusCircle className="mr-2 h-4 w-4" /> Add Category</Button>}
      </PageHeader>
      <div className="grid gap-6 md:grid-cols-2 text-sm">
        {['Income', 'Expense'].map(type => (
          <Card key={type}>
            <CardHeader><CardTitle>{type} Categories</CardTitle></CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Icon</TableHead><TableHead>Name</TableHead><TableHead>Status</TableHead><TableHead></TableHead></TableRow></TableHeader>
                <TableBody>
                  {categories?.filter(c => c.type === type).map(c => {
                    const Icon = iconMap[c.icon] || Leaf;
                    const status = c.status || 'Active';
                    return (
                      <TableRow key={c.id}>
                        <TableCell><div className="bg-accent p-2 rounded-md w-fit"><Icon className="h-4 w-4 text-primary" /></div></TableCell>
                        <TableCell className="font-medium">{c.name}</TableCell>
                        <TableCell><Badge variant={status === 'Active' ? 'default' : 'secondary'}>{status}</Badge></TableCell>
                        <TableCell className="text-right">
                          {(canEdit || canDelete) && <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {canEdit && <DropdownMenuItem onClick={() => { setDialogMode('edit'); setSelectedCategory(c); form.reset({ name: c.name, type: c.type, icon: c.icon, status: c.status || 'Active' }); setIsDialogOpen(true); }}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>}
                              {canEdit && <DropdownMenuItem onClick={() => toggleStatus(c)}>{status === 'Active' ? 'Set as Inactive' : 'Set as Active'}</DropdownMenuItem>}
                              {canDelete && <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(c.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>}
                            </DropdownMenuContent>
                          </DropdownMenu>}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}
      </div>

      {(canAdd || canEdit) && <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Category</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add'
                ? 'Add a new transaction category.'
                : 'Edit an existing transaction category.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => ( <FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
              <FormField control={form.control} name="type" render={({ field }) => ( <FormItem><FormLabel>Type</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Income">Income</SelectItem><SelectItem value="Expense">Expense</SelectItem></SelectContent></Select></FormItem> )} />
              <FormField control={form.control} name="status" render={({ field }) => ( <FormItem><FormLabel>Status</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Active">Active</SelectItem><SelectItem value="Inactive">Inactive</SelectItem></SelectContent></Select></FormItem> )} />
              <FormField control={form.control} name="icon" render={({ field }) => ( <FormItem><FormLabel>Icon</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><div className="grid grid-cols-5 gap-2 p-2">{iconList.map(i => <SelectItem key={i.name} value={i.name}><i.icon className="h-4 w-4" /></SelectItem>)}</div></SelectContent></Select></FormItem> )} />
              <DialogFooter><Button type="submit">Save</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>}

      {canDelete && <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Confirm Deletion</AlertDialogTitle><AlertDialogDescription>Existing transactions using this category will remain, but the category itself will be removed.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}
    </>
  );
}
