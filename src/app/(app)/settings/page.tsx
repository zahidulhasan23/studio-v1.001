
'use client';

import { useState, useEffect } from 'react';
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
  UploadCloud,
  Landmark,
  ScrollText,
  Sheet,
  PieChart,
  AlertTriangle,
  Eye,
  EyeOff,
  Trash2,
  Loader2,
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
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { 
  collection, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  doc, 
  getDocs, 
  writeBatch 
} from 'firebase/firestore';
import type { Organization, UserProfile } from '@/lib/types';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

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
    '/reports/summary',
    '/categories',
    '/upload-file',
    '/bank-transactions',
    '/liabilities',
    '/balance-sheet',
  ];

const availablePages = [
  { id: '/dashboard', label: 'Dashboard', icon: Home },
  { id: '/income', label: 'Income', icon: TrendingUp },
  { id: '/expenses', label: 'Expenses', icon: TrendingDown },
  { id: '/donations', label: 'Monthly Donations', icon: DollarSign },
  { id: '/reports', label: 'Reports', icon: FileText },
  { id: '/reports/summary', label: 'Summary Report', icon: PieChart },
  { id: '/categories', label: 'Categories', icon: Shapes },
  { id: '/upload-file', label: 'Upload File', icon: UploadCloud },
  { id: '/bank-transactions', label: 'Bank Transactions', icon: Landmark },
  { id: '/liabilities', label: 'Liabilities', icon: ScrollText },
  { id: '/balance-sheet', label: 'Balance Sheet', icon: Sheet },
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
  const { user } = useUser();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [currentOrganization, setCurrentOrganization] = useState<Organization | null>(null);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [pagesDialogOpen, setPagesDialogOpen] = useState(false);
  const [pagesDialogOrg, setPagesDialogOrg] = useState<Organization | null>(null);

  // Danger Zone States
  const [isDangerZoneVisible, setIsDangerZoneVisible] = useState(false);
  const [isResetButtonVisible, setIsResetButtonVisible] = useState(false);
  const [showDangerConfirm, setShowDangerConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  const firestore = useFirestore();
  const { toast } = useToast();

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const organizationsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);

  const { data: organizations, loading } = useCollection<Organization>(organizationsQuery);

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
    if (!firestore) return;

    if (dialogMode === 'add') {
      const dataToSave = { 
        name: values.name, 
        logo: 'Landmark',
        activePages: availablePageIds,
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

  const handleFactoryReset = async () => {
    if (!firestore || !isGlobalAdmin) return;
    setIsResetting(true);
    
    try {
      // 1. Clear Organizations and all subcollections
      const orgsSnap = await getDocs(collection(firestore, 'organizations'));
      for (const orgDoc of orgsSnap.docs) {
        const orgId = orgDoc.id;
        const subcollections = [
          'income', 'expenses', 'donors', 'categories', 
          'bankAccounts', 'liabilities', 'userOrganizationRoles'
        ];

        for (const sub of subcollections) {
          const snap = await getDocs(collection(firestore, `organizations/${orgId}/${sub}`));
          for (const d of snap.docs) {
            // Nested sub-subcollections (like liability payments)
            if (sub === 'liabilities') {
                const paymentsSnap = await getDocs(collection(firestore, `organizations/${orgId}/liabilities/${d.id}/payments`));
                for (const p of paymentsSnap.docs) await deleteDoc(p.ref);
            }
            if (sub === 'bankAccounts') {
                const transSnap = await getDocs(collection(firestore, `organizations/${orgId}/bankAccounts/${d.id}/transactions`));
                for (const t of transSnap.docs) await deleteDoc(t.ref);
            }
            await deleteDoc(d.ref);
          }
        }
        await deleteDoc(orgDoc.ref);
      }

      // 2. Clear Users except global admin
      const usersSnap = await getDocs(collection(firestore, 'users'));
      for (const uDoc of usersSnap.docs) {
        if (uDoc.data().email?.toLowerCase() !== GLOBAL_ADMIN_EMAIL) {
          await deleteDoc(uDoc.ref);
        }
      }

      toast({
        title: 'Factory Reset Complete',
        description: 'The database has been wiped. Please refresh to start fresh.',
      });
      window.location.reload();
    } catch (err) {
      console.error("Factory reset failed:", err);
      toast({
        variant: 'destructive',
        title: 'Reset Failed',
        description: 'An error occurred during the reset process.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Settings"
        description="Manage your account and organization settings."
      />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Manage Organizations</CardTitle>
                <CardDescription>
                  Add, edit, and manage your organizations.
                </CardDescription>
              </div>
              <Button onClick={handleAddNew}>
                <PlusCircle className="mr-2 h-4 w-4" />
                Add Organization
              </Button>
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
                {loading ? (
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

        {isGlobalAdmin && (
          <div className="pt-10 border-t">
            <div className="flex justify-start">
              <Button 
                variant={isDangerZoneVisible ? "outline" : "destructive"} 
                onClick={() => isDangerZoneVisible ? setIsDangerZoneVisible(false) : setShowDangerConfirm(true)}
                className="font-bold"
              >
                {isDangerZoneVisible ? (
                  <><EyeOff className="mr-2 h-4 w-4" /> HIDE DANGER ZONE</>
                ) : (
                  <><AlertTriangle className="mr-2 h-4 w-4" /> DANGER</>
                )}
              </Button>
            </div>

            {isDangerZoneVisible && (
              <Card className="mt-6 border-destructive bg-destructive/5">
                <CardHeader>
                  <CardTitle className="text-destructive flex items-center gap-2">
                    <AlertTriangle className="h-6 w-6" /> Danger Zone
                  </CardTitle>
                  <CardDescription>
                    Irreversible administrative actions that affect the entire system.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex flex-col space-y-2">
                    <h3 className="text-lg font-bold">Factory Reset</h3>
                    <p className="text-sm text-muted-foreground">
                      This will permanently delete all financial data, organizations, categories, and users (except you).
                      This action cannot be undone and will reset the system to its initial state.
                    </p>
                    
                    <div className="pt-4">
                      {!isResetButtonVisible ? (
                        <Button 
                          variant="link" 
                          className="text-muted-foreground p-0 h-auto" 
                          onClick={() => setIsResetButtonVisible(true)}
                        >
                          <Eye className="mr-1 h-3 w-3" /> Show Reset Button
                        </Button>
                      ) : (
                        <div className="flex flex-col items-start gap-4">
                           <Button 
                            variant="destructive" 
                            size="lg"
                            className="font-black px-10 animate-pulse hover:animate-none"
                            onClick={handleFactoryReset}
                            disabled={isResetting}
                          >
                            {isResetting ? (
                              <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> WIPING DATABASE...</>
                            ) : (
                              <><Trash2 className="mr-2 h-5 w-5" /> PERFORM FACTORY RESET</>
                            )}
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => setIsResetButtonVisible(false)}
                          >
                            Hide Reset Button
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>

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

      <AlertDialog open={showDangerConfirm} onOpenChange={setShowDangerConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive">Enter Danger Zone?</AlertDialogTitle>
            <AlertDialogDescription>
              You are about to access sensitive system administrative tools. 
              Be extremely careful while performing actions in this section.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => { setIsDangerZoneVisible(true); setShowDangerConfirm(false); }}
              className="bg-destructive hover:bg-destructive/90"
            >
              Enter Zone
            </AlertDialogAction>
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
