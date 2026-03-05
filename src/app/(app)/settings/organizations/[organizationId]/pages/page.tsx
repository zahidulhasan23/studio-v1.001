'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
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
  MoreHorizontal,
  PlusCircle,
  Home,
  TrendingUp,
  TrendingDown,
  DollarSign,
  FileText,
  Shapes,
  Trash2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Checkbox } from '@/components/ui/checkbox';
import { useCollection, useFirestore, useMemoFirebase, useAuth, useIsGlobalAdmin } from '@/firebase';
import { collection, addDoc, updateDoc, deleteDoc, doc, query, where, or } from 'firebase/firestore';
import type { Organization, HeadingLine } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const orgFormSchema = z.object({
  name: z.string().min(2, 'Organization name must be at least 2 characters.'),
});

type OrgFormValues = z.infer<typeof orgFormSchema>;

const availablePageIds = [
    '/dashboard',
    '/income',
    '/expenses',
    '/donations',
    '/reports',
    '/categories',
  ];

const availablePages = [
  { id: '/dashboard', label: 'Dashboard', icon: Home },
  { id: '/income', label: 'Income', icon: TrendingUp },
  { id: '/expenses', label: 'Expenses', icon: TrendingDown },
  { id: '/donations', label: 'Monthly Donations', icon: DollarSign },
  { id: '/reports', label: 'Reports', icon: FileText },
  { id: '/categories', label: 'Categories', icon: Shapes },
];

const pagesFormSchema = z.object({
  pages: z.array(z.string()).refine((value) => value.length > 0, {
    message: 'You have to select at least one page.',
  }),
});

type PagesFormValues = z.infer<typeof pagesFormSchema>;

const headingLineSchema = z.object({
  text: z.string().min(1, 'Line text cannot be empty.'),
  fontSize: z.coerce.number().min(6, 'Font size must be at least 6.'),
  isBold: z.boolean(),
  spacing: z.coerce.number().min(0, 'Spacing must be a positive number.'),
  isArabic: z.boolean(),
  lineHeight: z.coerce.number().min(0, 'Line height must be a positive number.').optional(),
});

const headingFormSchema = z.object({
  lines: z.array(headingLineSchema),
});

type HeadingFormValues = z.infer<typeof headingFormSchema>;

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

  const form = useForm<PagesFormValues>({
    resolver: zodResolver(pagesFormSchema),
    defaultValues: {
      pages: [],
    },
  });

  useEffect(() => {
    if (organization) {
      form.reset({
        pages: organization.activePages || availablePages.map(p => p.id)
      });
    }
  }, [organization, form]);

  const onSubmit = (data: PagesFormValues) => {
    if (!firestore || !organization) return;
    const orgDocRef = doc(firestore, 'organizations', organization.id);
    
    const dataToSave = { activePages: data.pages };

    updateDoc(orgDocRef, dataToSave)
        .then(() => {
            toast({
                title: 'Pages Updated',
                description: `Active pages for ${organization?.name} have been saved.`,
            });
            onOpenChange(false);
        })
        .catch((serverError) => {
            const permissionError = new FirestorePermissionError({
                path: orgDocRef.path,
                operation: 'update',
                requestResourceData: dataToSave,
            });
            errorEmitter.emit('permission-error', permissionError);
        });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Manage Pages for {organization?.name}</DialogTitle>
          <DialogDescription>
            Select which pages are accessible for this organization.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <FormField
              control={form.control}
              name="pages"
              render={({ field }) => (
                <FormItem>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {availablePages.map((item) => (
                      <FormItem
                        key={item.id}
                        className="flex flex-row items-center justify-between rounded-lg border p-4"
                      >
                        <div className="flex items-center space-x-3">
                          <item.icon className="h-5 w-5 text-muted-foreground" />
                          <FormLabel className="font-normal !mt-0">
                            {item.label}
                          </FormLabel>
                        </div>
                        <FormControl>
                          <Checkbox
                            checked={field.value?.includes(item.id)}
                            onCheckedChange={(checked) => {
                              return checked
                                ? field.onChange([...(field.value || []), item.id])
                                : field.onChange(
                                    (field.value || []).filter(
                                      (value) => value !== item.id
                                    )
                                  )
                            }}
                          />
                        </FormControl>
                      </FormItem>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
               <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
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
    if (organization) {
      form.reset({
        lines: organization.reportHeadingLines || [],
      });
    }
  }, [organization, form]);

  const onSubmit = (data: HeadingFormValues) => {
    if (!firestore || !organization) return;
    const orgDocRef = doc(firestore, 'organizations', organization.id);

    const dataToSave = { reportHeadingLines: data.lines };

    updateDoc(orgDocRef, dataToSave)
      .then(() => {
        toast({
          title: 'Heading Updated',
          description: `Report heading for ${organization?.name} has been saved.`,
        });
        onOpenChange(false);
      })
      .catch((serverError) => {
        const permissionError = new FirestorePermissionError({
          path: orgDocRef.path,
          operation: 'update',
          requestResourceData: dataToSave,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Manage Report Heading for {organization?.name}</DialogTitle>
          <DialogDescription>
            Customize the heading that appears on your PDF reports.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-2">
              {fields.map((field, index) => (
                <div key={field.id} className="p-4 border rounded-lg space-y-4">
                   <FormField
                    control={form.control}
                    name={`lines.${index}.text`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Line {index + 1} Text</FormLabel>
                        <FormControl>
                          <Input placeholder="Enter heading text" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <FormField
                      control={form.control}
                      name={`lines.${index}.fontSize`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Font Size</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lines.${index}.spacing`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Spacing (mm)</FormLabel>
                          <FormControl>
                            <Input type="number" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name={`lines.${index}.lineHeight`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Line Height</FormLabel>
                          <FormControl>
                            <Input type="number" step="0.1" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="flex items-end space-x-4 pb-1">
                        <FormField
                        control={form.control}
                        name={`lines.${index}.isBold`}
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center space-x-2">
                            <FormControl>
                                <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                />
                            </FormControl>
                            <FormLabel className="!mt-0 font-normal">Bold</FormLabel>
                            </FormItem>
                        )}
                        />
                        <FormField
                        control={form.control}
                        name={`lines.${index}.isArabic`}
                        render={({ field }) => (
                            <FormItem className="flex flex-row items-center space-x-2">
                            <FormControl>
                                <Checkbox
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                />
                            </FormControl>
                            <FormLabel className="!mt-0 font-normal">Arabic</FormLabel>
                            </FormItem>
                        )}
                        />
                    </div>
                  </div>
                  <div className="flex justify-end items-center gap-2 pt-2 border-t">
                    <Button size="icon" variant="ghost" onClick={() => move(index, index - 1)} disabled={index === 0}>
                        <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="ghost" onClick={() => move(index, index + 1)} disabled={index === fields.length - 1}>
                        <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="destructive-ghost" onClick={() => remove(index)}>
                        <Trash2 className="h-4 w-4"/>
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            <Button 
              type="button"
              variant="outline"
              onClick={() => append({ text: '', fontSize: 12, isBold: false, spacing: 5, isArabic: false, lineHeight: 1 })}
            >
              <PlusCircle className="mr-2 h-4 w-4" /> Add Line
            </Button>

            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancel</Button>
              </DialogClose>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Saving...' : 'Save Heading'}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function SettingsPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [pagesDialogOpen, setPagesDialogOpen] = useState(false);
  const [pagesDialogOrg, setPagesDialogOrg] = useState<Organization | null>(null);
  const [headingDialogOpen, setHeadingDialogOpen] = useState(false);
  const [headingDialogOrg, setHeadingDialogOrg] = useState<Organization | null>(null);

  const firestore = useFirestore();
  const auth = useAuth();
  const { isGlobalAdmin, isLoadingGlobalAdmin } = useIsGlobalAdmin();
  const { toast } = useToast();

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore || !auth.currentUser || isLoadingGlobalAdmin) return null;

    const orgCollectionRef = collection(firestore, 'organizations');

    if (isGlobalAdmin) {
      return orgCollectionRef;
    } else {
      // For non-global admins, fetch organizations where the user is an owner or a member
      return query(
        orgCollectionRef,
        or(
          where('ownerUserId', '==', auth.currentUser.uid),
          where('members', 'array-contains', auth.currentUser.uid)
        )
      );
    }
  }, [firestore, auth.currentUser, isGlobalAdmin, isLoadingGlobalAdmin]);

  const { data: organizations, isLoading: loading } = useCollection<Organization>(organizationsQuery);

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

  const handleAddNew = () => {
    setDialogMode('add');
    setCurrentOrganization(null);
    setDialogOpen(true);
  };

  const handleEdit = (org: Organization) => {
    setDialogMode('edit');
    setCurrentOrganization(org);
    setDialogOpen(true);
  };

  const handleDeleteConfirm = (org: Organization) => {
    setCurrentOrganization(org);
    setDeleteDialogOpen(true);
  };

  const handleManagePages = (org: Organization) => {
    setPagesDialogOrg(org);
    setPagesDialogOpen(true);
  };

  const handleManageHeading = (org: Organization) => {
    setHeadingDialogOrg(org);
    setHeadingDialogOpen(true);
  };
  
  const onSubmit = (values: OrgFormValues) => {
    if (!firestore || !auth.currentUser) return;

    if (dialogMode === 'add') {
      const dataToSave = { 
        name: values.name, 
        logo: 'Landmark',
        activePages: availablePageIds,
        ownerUserId: auth.currentUser.uid, // Set the ownerUserId on creation
        members: [], // Initialize with an empty members array
     };
      addDoc(collection(firestore, 'organizations'), dataToSave)
        .then(() => {
          toast({ title: 'Organization added', description: `${values.name} has been created.` });
        })
        .catch((serverError) => {
          const permissionError = new FirestorePermissionError({
            path: 'organizations',
            operation: 'create',
            requestResourceData: dataToSave,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    } else if (currentOrganization) {
      const docRef = doc(firestore, 'organizations', currentOrganization.id);
      const dataToSave = { name: values.name };
      updateDoc(docRef, dataToSave)
        .then(() => {
          toast({ title: 'Organization updated', description: 'Your changes have been saved.' });
        })
        .catch((serverError) => {
          const permissionError = new FirestorePermissionError({
            path: docRef.path,
            operation: 'update',
            requestResourceData: dataToSave,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    }
    setDialogOpen(false);
  };

  const handleDelete = () => {
    if (!firestore || !currentOrganization) return;
    const docRef = doc(firestore, 'organizations', currentOrganization.id);
    deleteDoc(docRef)
      .then(() => {
        toast({ title: 'Organization deleted', description: `${currentOrganization.name} has been removed.`, variant: 'destructive' });
      })
      .catch((serverError) => {
        const permissionError = new FirestorePermissionError({
          path: docRef.path,
          operation: 'delete',
        });
        errorEmitter.emit('permission-error', permissionError);
      });
    setDeleteDialogOpen(false);
  };

  const handleSetFirstAsActive = () => {
    if (!firestore || !auth.currentUser || !organizations || organizations.length === 0) {
      toast({
        title: 'Could not set active organization',
        description: 'There are no organizations available to set.',
        variant: 'destructive',
      });
      return;
    }

    const firstOrg = organizations[0];
    const userDocRef = doc(firestore, 'users', auth.currentUser.uid);
    const dataToSave = { organizationId: firstOrg.id };

    updateDoc(userDocRef, dataToSave)
      .then(() => {
        toast({
          title: 'Active organization set',
          description: `You are now working in ${firstOrg.name}.`,
        });
      })
      .catch((serverError) => {
        const permissionError = new FirestorePermissionError({
          path: userDocRef.path,
          operation: 'update',
          requestResourceData: dataToSave,
        });
        errorEmitter.emit('permission-error', permissionError);
      });
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your account and organization settings."
      />
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Manage Organizations</CardTitle>
              <CardDescription>
                Add, edit, and manage your organizations.
              </CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Button onClick={handleSetFirstAsActive} variant="outline">
                Set First as Active
              </Button>
              <Button onClick={handleAddNew}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Organization
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Organization Name</TableHead>
                <TableHead className="text-right w-[400px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading || isLoadingGlobalAdmin ? (
                <TableRow>
                  <TableCell colSpan={2}>Loading organizations...</TableCell>
                </TableRow>
              ) : (
                organizations?.map((org) => (
                  <TableRow key={org.id}>
                    <TableCell className="font-semibold">{org.name}</TableCell>
                    <TableCell className="text-right">
                      <div className="inline-flex items-center space-x-2">
                        <Button variant="outline" onClick={() => handleManageHeading(org)}>Manage Heading</Button>
                        <Button variant="outline" onClick={() => handleManagePages(org)}>
                          Manage Pages
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              aria-haspopup="true"
                              size="icon"
                              variant="ghost"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                              <span className="sr-only">Toggle menu</span>
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onSelect={() => handleEdit(org)}>
                              Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onSelect={() => handleDeleteConfirm(org)}
                            >
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add a new organization' : 'Edit organization'}</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add' ? 'Enter a name for your new organization.' : `You are editing ${currentOrganization?.name}.`}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Organization Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. GreenByte Financial" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ManagePagesDialog 
        isOpen={pagesDialogOpen}
        onOpenChange={setPagesDialogOpen}
        organization={pagesDialogOrg}
      />

      <ManageHeadingDialog
        isOpen={headingDialogOpen}
        onOpenChange={setHeadingDialogOpen}
        organization={headingDialogOrg}
      />
    </>
  );
}
