'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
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
import type { Organization } from '@/lib/types';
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

export default function SettingsPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [pagesDialogOpen, setPagesDialogOpen] = useState(false);
  const [pagesDialogOrg, setPagesDialogOrg] = useState<Organization | null>(null);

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
                        <Button variant="outline" disabled>Manage Heading</Button>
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
    </>
  );
}
