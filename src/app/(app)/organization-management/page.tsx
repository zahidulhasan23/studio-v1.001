'use client';

import { useState, useEffect, useMemo } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PlusCircle,
  Home,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  Shapes,
  UploadCloud,
  Landmark,
  ScrollText,
  Sheet,
  PieChart,
  Settings2,
  ArrowUpDown,
  MoreHorizontal,
  User,
  Building,
  Shield,
  Loader2,
  X,
  ArrowUp,
  ArrowDown,
  Trash2,
  Pencil,
  Leaf,
  Briefcase,
  HeartHandshake,
  Book,
  GraduationCap,
  Utensils,
  Car,
  Shirt,
  Gamepad,
  Film,
  Plane,
  Gift,
  ShoppingCart,
  Type,
} from 'lucide-react';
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
  DialogClose,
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  writeBatch,
  query,
} from 'firebase/firestore';
import type { Organization, UserProfile, Category } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { cn } from '@/lib/utils';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
  } from '@/components/ui/select';

const orgFormSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters.'),
});

const headingLineSchema = z.object({
  text: z.string().min(1, 'Required'),
  fontSize: z.coerce.number().min(6).max(72),
  isBold: z.boolean(),
  spacing: z.coerce.number().min(0).max(50),
  isArabic: z.boolean(),
  lineHeight: z.coerce.number().min(0).optional(),
});

const headingFormSchema = z.object({
  lines: z.array(headingLineSchema),
});

const categoryFormSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters.'),
    type: z.enum(['Income', 'Expense']),
    icon: z.string().min(1, 'Please select an icon.'),
    status: z.enum(['Active', 'Inactive']),
  });

const pdfFontFormSchema = z.object({
    headingFontSize: z.coerce.number().min(8).max(24),
    bodyFontSize: z.coerce.number().min(6).max(18),
});

type OrgFormValues = z.infer<typeof orgFormSchema>;
type HeadingFormValues = z.infer<typeof headingFormSchema>;
type CategoryFormValues = z.infer<typeof categoryFormSchema>;
type PdfFontFormValues = z.infer<typeof pdfFontFormSchema>;

const defaultPages = [
    { id: '/dashboard', label: 'Dashboard', icon: Home },
    { id: '/balance-sheet', label: 'Balance Sheet', icon: Sheet },
    { id: '/reports', label: 'Reports', icon: FileText },
    { id: '/reports/summary', label: 'Summary Report', icon: PieChart },
    { id: '/upload-file', label: 'Upload File', icon: UploadCloud },
    { id: '/audit-log', label: 'Audit Log', icon: Shield },
];

const availablePages = [
    { id: '/income', label: 'Income', icon: TrendingUp },
    { id: '/expenses', label: 'Expenses', icon: TrendingDown },
    { id: '/donations', label: 'Monthly Donations', icon: DollarSign },
    { id: '/salary', label: 'Monthly Salaries', icon: DollarSign },
    { id: '/student-fees', label: 'Student Fees', icon: Landmark },
    { id: '/bank-transactions', label: 'Bank Transactions', icon: Landmark },
    { id: '/liabilities', label: 'Liabilities', icon: ScrollText },
];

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

function ManageCategoriesDialog({
  isOpen,
  onOpenChange,
  organization,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organization: Organization | null;
}) {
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
      if (!firestore || !organization) return null;
      return query(collection(firestore, `organizations/${organization.id}/categories`));
    }, [firestore, organization]);
  
    const { data: categories, isLoading: loading } = useCollection<Category>(categoriesQuery);
  
    const confirmDelete = (id: string) => { setDeleteTargetId(id); setIsDeleteDialogOpen(true); };
    const handleDelete = async () => {
      if (!canDelete) {
          toast({ title: 'Permission Denied', description: 'You are not authorized to delete categories.', variant: 'destructive' });
          return;
      }
      if (!firestore || !organization || !deleteTargetId) return;
      const docRef = doc(firestore, `organizations/${organization.id}/categories`, deleteTargetId);
      await deleteDoc(docRef);
      toast({ title: 'Category deleted' });
      setIsDeleteDialogOpen(false);
    };
  
    const toggleStatus = async (category: Category) => {
      if (!canEdit) {
          toast({ title: 'Permission Denied', description: 'You are not authorized to edit categories.', variant: 'destructive' });
          return;
      }
      if (!firestore || !organization) return;
      const newStatus = (category.status || 'Active') === 'Active' ? 'Inactive' : 'Active';
      const docRef = doc(firestore, `organizations/${organization.id}/categories`, category.id);
      await updateDoc(docRef, { status: newStatus });
      toast({ title: `Category status updated to ${newStatus}` });
    };
  
    const onSubmit = async (values: CategoryFormValues) => {
      if (!firestore || !organization) return;
  
      if (dialogMode === 'add' && !canAdd) {
          toast({ title: 'Permission Denied', description: 'You are not authorized to add categories.', variant: 'destructive' });
          return;
      }
      if (dialogMode === 'edit' && !canEdit) {
          toast({ title: 'Permission Denied', description: 'You are not authorized to edit categories.', variant: 'destructive' });
          return;
      }
  
      const categoryData = { ...values, organizationId: organization.id };
      if (dialogMode === 'add') {
        await addDoc(collection(firestore, `organizations/${organization.id}/categories`), categoryData);
        toast({ title: 'Category added' });
      } else if (selectedCategory) {
        await updateDoc(doc(firestore, `organizations/${organization.id}/categories`, selectedCategory.id), categoryData);
        toast({ title: 'Category updated' });
      }
      setIsDialogOpen(false);
    };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" hideCloseButton={true}>
        <DialogHeader>
            <div className="flex items-center justify-between">
                <div>
                    <DialogTitle>Manage Categories for {organization?.name}</DialogTitle>
                    <DialogDescription>Organize your transactions.</DialogDescription>
                </div>
                {canAdd && <Button onClick={() => { setDialogMode('add'); setSelectedCategory(null); form.reset({ name: '', type: 'Expense', icon: 'Leaf', status: 'Active' }); setIsDialogOpen(true); }}><PlusCircle className="mr-2 h-4 w-4" /> Add Category</Button>}
            </div>
        </DialogHeader>
        {loading ? <div className="flex items-center justify-center h-64"><Loader2 className="animate-spin h-8 w-8 text-primary"/></div> : 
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
                            <TableCell><div className="bg-sidebar/30 p-2 rounded-md w-fit"><Icon className="h-4 w-4 text-primary" /></div></TableCell>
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
        </div>}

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
        
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManageHeadingDialog({
  isOpen,
  onOpenChange,
  organization,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organization: Organization | null;
}) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm<HeadingFormValues>({
    resolver: zodResolver(headingFormSchema),
    defaultValues: {
      lines: [],
    },
  });

  const { fields, append, remove, move } = useFieldArray({
    control: form.control,
    name: "lines",
  });

  useEffect(() => {
    if (organization?.reportHeadingLines && organization.reportHeadingLines.length > 0) {
      const linesWithDefaults = organization.reportHeadingLines.map(line => ({
        ...line,
        lineHeight: line.lineHeight ?? 1.15,
      }));
      form.reset({ lines: linesWithDefaults });
    } else {
      form.reset({
        lines: [
          { text: organization?.name || "", fontSize: 18, isBold: true, spacing: 5, isArabic: false, lineHeight: 1.15 },
        ],
      });
    }
  }, [organization, form]);

  const onSubmit = (data: HeadingFormValues) => {
    if (!firestore || !organization) return;
    updateDoc(doc(firestore, 'organizations', organization.id), { 
      reportHeadingLines: data.lines 
    })
      .then(() => {
        toast({ title: 'Heading Updated', description: 'Report heading settings saved.' });
        onOpenChange(false);
      });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Manage Report Heading</DialogTitle>
          <DialogDescription>Add and format lines for PDF reports.</DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto pr-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="space-y-4">
                {fields.map((field, index) => (
                  <Card key={field.id} className="relative group">
                    <CardContent className="p-4 pt-6">
                      <div className="grid gap-4">
                        <div className="flex items-start gap-2">
                          <div className="flex flex-col gap-1 mt-2">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={() => index > 0 && move(index, index - 1)}
                              disabled={index === 0}
                            >
                              <ArrowUpDown className="h-3 w-3" />
                            </Button>
                          </div>
                          <FormField
                            control={form.control}
                            name={`lines.${index}.text`}
                            render={({ field }) => (
                              <FormItem className="flex-1">
                                <FormControl>
                                  <Input 
                                    placeholder="Enter line text..." 
                                    {...field} 
                                    className={cn(form.watch(`lines.${index}.isArabic`) && "text-right font-serif")}
                                  />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive h-10 w-10"
                            onClick={() => remove(index)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-6 text-xs bg-muted/30 p-2 rounded-md">
                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Size</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.fontSize`}
                              render={({ field }) => (
                                <FormControl>
                                  <Input type="number" className="h-7 w-16 text-xs" {...field} />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Line Height</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.lineHeight`}
                              render={({ field }) => (
                                <FormControl>
                                  <Input type="number" step="0.1" className="h-7 w-24 text-xs" {...field} />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Bold</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.isBold`}
                              render={({ field }) => (
                                <FormControl>
                                  <Switch 
                                    checked={field.value} 
                                    onCheckedChange={field.onChange}
                                    className="scale-75"
                                  />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Space Below (mm)</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.spacing`}
                              render={({ field }) => (
                                <FormControl>
                                  <Input type="number" className="h-7 w-16 text-xs" {...field} />
                                </FormControl>
                              )}
                            />
                          </div>

                          <div className="flex items-center gap-2">
                            <Label className="text-[10px] uppercase font-bold text-muted-foreground">Arabic Font</Label>
                            <FormField
                              control={form.control}
                              name={`lines.${index}.isArabic`}
                              render={({ field }) => (
                                <FormControl>
                                  <Switch 
                                    checked={field.value} 
                                    onCheckedChange={field.onChange}
                                    className="scale-75"
                                  />
                                </FormControl>
                              )}
                            />
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full border-dashed"
                onClick={() => append({ text: "", fontSize: 12, isBold: false, spacing: 2, isArabic: false, lineHeight: 1.15 })}
              >
                <PlusCircle className="mr-2 h-4 w-4" /> Add Line
              </Button>

              <DialogFooter className="pt-4 sticky bottom-0 bg-background">
                <Button type="submit">Save All Heading Lines</Button>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ManagePagesDialog({
  isOpen,
  onOpenChange,
  organization,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  organization: Organization | null;
}) {
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm({
    defaultValues: {
      pages: [] as string[],
    },
  });

  useEffect(() => {
    if (organization) {
      form.reset({
        pages: organization.activePages || []
      });
    }
  }, [organization, form]);

  const onSubmit = (data: { pages: string[] }) => {
    if (!firestore || !organization) return;
    const orgDocRef = doc(firestore, 'organizations', organization.id);

    const defaultPageIds = defaultPages.map(p => p.id);
    const pagesToSave = [...new Set([...defaultPageIds, ...data.pages])];
    
    updateDoc(orgDocRef, { activePages: pagesToSave })
        .then(() => {
            toast({ title: 'Pages Updated', description: `Active pages for ${organization?.name} have been saved.` });
            onOpenChange(false);
        })
        .catch((err) => errorEmitter.emit('permission-error', new FirestorePermissionError({ path: orgDocRef.path, operation: 'update' })));
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Pages for {organization?.name}</DialogTitle>
          <DialogDescription>Select accessible pages.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {availablePages.map((item) => (
                <FormField key={item.id} control={form.control} name="pages" render={({ field }) => (
                  <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                    <div className="flex items-center space-x-3"><item.icon className="h-5 w-5 text-muted-foreground" /><FormLabel className="font-normal !mt-0">{item.label}</FormLabel></div>
                    <FormControl><Checkbox checked={field.value?.includes(item.id)} onCheckedChange={(checked) => checked ? field.onChange([...field.value, item.id]) : field.onChange(field.value.filter(v => v !== item.id))} /></FormControl>
                  </FormItem>
                )} />
              ))}
            </div>
            <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><Button type="submit">Save Changes</Button></DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function PdfReportSettingsCard({ organization }: { organization: Organization }) {
    const firestore = useFirestore();
    const { toast } = useToast();

    const pdfFontForm = useForm<PdfFontFormValues>({
        resolver: zodResolver(pdfFontFormSchema),
        defaultValues: {
            headingFontSize: 12,
            bodyFontSize: 10,
        },
    });

    useEffect(() => {
        if (organization.pdfFontSizes) {
            pdfFontForm.reset(organization.pdfFontSizes);
        } else {
            pdfFontForm.reset({ headingFontSize: 12, bodyFontSize: 10 });
        }
    }, [organization, pdfFontForm]);

    const onPdfFontSubmit = (data: PdfFontFormValues) => {
        if (!firestore || !organization) return;
        updateDoc(doc(firestore, 'organizations', organization.id), { pdfFontSizes: data })
            .then(() => {
                toast({ title: 'PDF Font Sizes Updated' });
            });
    };

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center gap-2">
                    <FileText className="h-5 w-5 text-primary" />
                    <CardTitle>PDF Report Settings</CardTitle>
                </div>
                <CardDescription>
                    Customize PDF report font sizes for <span className="font-semibold text-primary">{organization.name}</span>
                </CardDescription>
            </CardHeader>
            <CardContent>
                <Form {...pdfFontForm}>
                    <form onSubmit={pdfFontForm.handleSubmit(onPdfFontSubmit)} className="flex items-end gap-4">
                        <FormField control={pdfFontForm.control} name="headingFontSize" render={({ field }) => (
                            <FormItem><FormLabel>Heading Font Size</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <FormField control={pdfFontForm.control} name="bodyFontSize" render={({ field }) => (
                            <FormItem><FormLabel>Body Font Size</FormLabel><FormControl><Input type="number" {...field} /></FormControl><FormMessage /></FormItem>
                        )} />
                        <Button type="submit">Save PDF Fonts</Button>
                    </form>
                </Form>
            </CardContent>
        </Card>
    );
}

export default function OrganizationManagementPage() {
  const { user, userData, loading: userLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const router = useRouter();
  
  const userRole = userData?.role;
  const isGlobalAdmin = userRole === 'Global Admin';
  const isAdmin = userRole === 'Admin';
  const canAccess = isGlobalAdmin || isAdmin;

  useEffect(() => {
    if (!userLoading && !canAccess) {
      router.push('/');
    }
  }, [userLoading, canAccess, router]);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: loadingUsers } = useCollection<UserProfile>(usersQuery);

  const orgsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);
  const { data: organizations, isLoading: loadingOrgs } = useCollection<Organization>(orgsQuery);

  const sortedOrganizations = useMemo(() => {
    if (!organizations) return [];
    return [...organizations].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [organizations]);
  
  const activeOrganization = useMemo(() => {
    if (!organizations || !userData?.organizationId) return null;
    return organizations.find(org => org.id === userData.organizationId);
  }, [organizations, userData?.organizationId]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [pagesDialogOpen, setPagesDialogOpen] = useState(false);
  const [pagesDialogOrg, setPagesDialogOrg] = useState<Organization | null>(null);
  
  const [headingDialogOpen, setHeadingDialogOpen] = useState(false);
  const [headingDialogOrg, setHeadingDialogOrg] = useState<Organization | null>(null);

  const [categoriesDialogOpen, setCategoriesDialogOpen] = useState(false);
  const [categoriesDialogOrg, setCategoriesDialogOrg] = useState<Organization | null>(null);

  const form = useForm<OrgFormValues>({
    resolver: zodResolver(orgFormSchema),
    defaultValues: { name: '' },
  });

  useEffect(() => {
    if (dialogMode === 'edit' && currentOrganization) {
      form.reset({ name: currentOrganization.name });
    } else {
      form.reset({ name: '' });
    }
  }, [dialogMode, currentOrganization, form]);

  const handleAddNew = () => { setDialogMode('add'); setCurrentOrganization(null); setDialogOpen(true); };
  const handleEdit = (org: Organization) => { setDialogMode('edit'); setCurrentOrganization(org); setDialogOpen(true); };
  const handleDeleteConfirm = (org: Organization) => { setCurrentOrganization(org); setDeleteDialogOpen(true); };
  const handleManagePages = (org: Organization) => { setPagesDialogOrg(org); setPagesDialogOpen(true); };
  const handleManageHeading = (org: Organization) => { setHeadingDialogOrg(org); setHeadingDialogOpen(true); };
  const handleManageCategories = (org: Organization) => { setCategoriesDialogOrg(org); setCategoriesDialogOpen(true); };

  const handleReorder = async (orgId: string, direction: 'up' | 'down') => {
    if (!firestore || !organizations) return;

    const sorted = [...organizations].sort((a, b) => (a.order || 0) - (b.order || 0));
    const orgIndex = sorted.findIndex(o => o.id === orgId);

    if (orgIndex === -1) return;

    let newSorted = [...sorted];
    const [movedOrg] = newSorted.splice(orgIndex, 1);

    if (direction === 'up' && orgIndex > 0) {
        newSorted.splice(orgIndex - 1, 0, movedOrg);
    } else if (direction === 'down' && orgIndex < sorted.length -1) {
        newSorted.splice(orgIndex + 1, 0, movedOrg);
    } else {
      return; // Should not happen if buttons are disabled correctly
    }

    const batch = writeBatch(firestore);
    newSorted.forEach((org, index) => {
      const docRef = doc(firestore, 'organizations', org.id);
      batch.update(docRef, { order: index });
    });

    try {
        await batch.commit();
        toast({ title: 'Organizations reordered' });
    } catch (error) {
        console.error("Error reordering organizations: ", error);
        toast({ title: 'Error', description: 'Could not reorder organizations.', variant: 'destructive' });
    }
  };

  const onSubmit = (values: OrgFormValues) => {
    if (!firestore || !user) return;

    const maxOrder = organizations ? Math.max(-1, ...organizations.map(o => o.order || 0)) : -1;

    if (dialogMode === 'add') {
      const orgData = { 
        name: values.name, 
        logo: 'Landmark',
        activePages: defaultPages.map(p => p.id),
        members: { [user.uid]: 'Admin' },
        ownerUserId: user.uid,
        order: maxOrder + 1,
      };
      addDoc(collection(firestore, 'organizations'), orgData)
        .then(() => {
          toast({ title: 'Organization added', description: `${values.name} has been created.` });
        })
        .catch((serverError) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'organizations',
            operation: 'create',
            requestResourceData: orgData,
          }));
        });
    } else if (currentOrganization) {
      const docRef = doc(firestore, 'organizations', currentOrganization.id);
      const dataToSave = { name: values.name };
      updateDoc(docRef, dataToSave)
        .then(() => {
          toast({ title: 'Organization updated', description: 'Your changes have been saved.' });
        })
        .catch((serverError) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: dataToSave,
          }));
        });
    }
    setDialogOpen(false);
  };

  const handleRoleChange = async (userId: string, orgId: string, role: string) => {
    if (!firestore) return;
    const userRef = doc(firestore, 'users', userId);
    const newRole = { organizationId: orgId, role: role };

    const user = users?.find(u => u.id === userId);
    if (!user) return;

    let updatedRoles = user.organizationRoles ? [...user.organizationRoles] : [];
    const existingRoleIndex = updatedRoles.findIndex(r => r.organizationId === orgId);

    if (existingRoleIndex > -1) {
      if (role === 'none') {
        updatedRoles.splice(existingRoleIndex, 1);
      } else {
        updatedRoles[existingRoleIndex] = newRole;
      }
    } else if (role !== 'none') {
      updatedRoles.push(newRole);
    }
    
    await updateDoc(userRef, { organizationRoles: updatedRoles });
    toast({ title: 'User role updated successfully' });
  };

  const isLoading = userLoading || loadingUsers || loadingOrgs;

  if (isLoading || !canAccess) {
    return <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>;
  }

  return (
    <>
      <PageHeader title="Organization Management" description="Assign users to organizations and manage their roles." />
      <div className="space-y-6">
        <Card>
        <CardHeader>
            <CardTitle>User Role Management</CardTitle>
            <CardDescription>Assign and manage user roles for each organization.</CardDescription>
        </CardHeader>
          <CardContent className="pt-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><User className="h-4 w-4 inline-block mr-2" />User</TableHead>
                  {sortedOrganizations.map(org => (
                    <TableHead key={org.id}><Building className="h-4 w-4 inline-block mr-2" />{org.name}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {users?.map(user => {
                    const isUserGlobalAdmin = user.role === 'Global Admin';
                    return (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div className="flex items-center">
                            <Avatar className="h-8 w-8 mr-2">
                              <AvatarImage src={user.avatarUrl} />
                              <AvatarFallback>{user.name.charAt(0)}</AvatarFallback>
                            </Avatar>
                            <span className="font-medium">{user.name}</span>
                            {isUserGlobalAdmin && <Badge variant="outline" className="ml-2">Global Admin</Badge>}
                          </div>
                        </TableCell>
                        {sortedOrganizations.map(org => (
                          <TableCell key={org.id}>
                              {isUserGlobalAdmin ? (
                                  <Select value="Admin" disabled>
                                      <SelectTrigger>
                                          <div className="flex items-center gap-2">
                                              <Shield className="h-4 w-4 text-red-500" />
                                              Admin
                                          </div>
                                      </SelectTrigger>
                                  </Select>
                              ) : (
                                  <Select
                                      value={user.organizationRoles?.find(r => r.organizationId === org.id)?.role || 'none'}
                                      onValueChange={(value) => handleRoleChange(user.id, org.id, value)}
                                  >
                                      <SelectTrigger>
                                      <SelectValue placeholder="Select role" />
                                      </SelectTrigger>
                                      <SelectContent>
                                      <SelectItem value="none">None</SelectItem>
                                      <SelectItem value="Admin"><Shield className="h-4 w-4 inline-block mr-2 text-red-500" />Admin</SelectItem>
                                      <SelectItem value="Contributor">Contributor</SelectItem>
                                      <SelectItem value="Viewer">Viewer</SelectItem>
                                      </SelectContent>
                                  </Select>
                              )}
                          </TableCell>
                        ))}
                      </TableRow>
                    );
                  })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {isGlobalAdmin && (
          <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div><CardTitle>Manage Organization</CardTitle><CardDescription>Organization-specific settings.</CardDescription></div>
                    <Button onClick={handleAddNew}><PlusCircle className="mr-2 h-4 w-4" /> Add Organization</Button>
                </div>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead className="w-[80px]"></TableHead><TableHead>Organization Name</TableHead><TableHead className="text-right w-[400px]">Actions</TableHead></TableRow></TableHeader>
                <TableBody>
                  {loadingOrgs ? <TableRow><TableCell colSpan={3}>Loading...</TableCell></TableRow> : sortedOrganizations.map((org, index) => (
                    <TableRow key={org.id}>
                       <TableCell>
                        <div className="flex flex-col gap-1">
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleReorder(org.id, 'up')} disabled={index === 0}><ArrowUp className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleReorder(org.id, 'down')} disabled={index === sortedOrganizations.length - 1}><ArrowDown className="h-4 w-4" /></Button>
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold">{org.name}</TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center space-x-2">
                           <Button variant="outline" size="sm" onClick={() => handleManageCategories(org)}>
                            <Shapes className="mr-2 h-3 w-3" /> Manage Categories
                          </Button>
						  <Button variant="outline" size="sm" onClick={() => handleManageHeading(org)}>
                            <Settings2 className="mr-2 h-3 w-3" /> Manage Heading
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => handleManagePages(org)}>Manage Pages</Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end"><DropdownMenuItem onSelect={() => handleEdit(org)}>Edit</DropdownMenuItem><DropdownMenuItem className="text-destructive" onSelect={() => handleDeleteConfirm(org)}>Delete</DropdownMenuItem></DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}

        {activeOrganization && (
            <PdfReportSettingsCard organization={activeOrganization} />
        )}
      </div>
      
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add a new organization' : 'Edit organization'}</DialogTitle>
            <DialogDescription>{dialogMode === 'add' ? 'Enter a name for your new organization.' : `You are editing ${currentOrganization?.name}.`}</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>Organization Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. GreenByte Financial" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? 'Saving...' : 'Save Organization'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
      
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the organization "{currentOrganization?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (!firestore || !currentOrganization) return; deleteDoc(doc(firestore, 'organizations', currentOrganization.id)).then(() => toast({ title: 'Deleted' })); setDeleteDialogOpen(false); }} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ManagePagesDialog isOpen={pagesDialogOpen} onOpenChange={setPagesDialogOpen} organization={pagesDialogOrg} />
      <ManageHeadingDialog isOpen={headingDialogOpen} onOpenChange={setHeadingDialogOpen} organization={headingDialogOrg} />
      <ManageCategoriesDialog isOpen={categoriesDialogOpen} onOpenChange={setCategoriesDialogOpen} organization={categoriesDialogOrg} />
    </>
  );
}
