'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useUser, useMemoFirebase, useFirebaseApp } from '@/firebase';
import { collection, doc, deleteDoc, setDoc, updateDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import type { UserProfile } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2, Pencil, MoreHorizontal, Trash2, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { createUser, updateUserPassword, deleteUser } from '@/app/actions/add-user';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useIsGlobalAdmin } from '@/firebase/auth/use-is-global-admin';

const memberFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  role: z.enum(['Admin', 'Contributor', 'Viewer']),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional().or(z.literal('')),
});

type MemberFormValues = z.infer<typeof memberFormSchema>;

export default function UsersPage() {
  const { user, userData, loading: userLoading } = useUser();
  const { toast } = useToast();
  const { isGlobalAdmin, isLoadingGlobalAdmin } = useIsGlobalAdmin();
  const app = useFirebaseApp();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: { name: '', email: '', role: 'Viewer' },
  });

  const firestore = useFirestore();
  const usersQuery = useMemoFirebase(() => { 
    if (!firestore || !userData?.organizationId) return null;
    return collection(firestore, 'users');
  }, [firestore, userData]);
  const { data: users, isLoading: usersLoading } = useCollection<UserProfile>(usersQuery);

  const loading = userLoading || (!!user && !userData) || usersLoading || isLoadingGlobalAdmin;
  const canManageUsers = userData?.role === 'Admin' || userData?.role === 'Global Admin';

  const confirmDelete = (id: string) => { setDeleteTargetId(id); setIsDeleteDialogOpen(true); };

  const handleDelete = async () => {
    if (!firestore || !deleteTargetId) return;
    try {
        const result = await deleteUser(deleteTargetId);
        if (!result.success) {
            toast({ title: 'Error removing user from Auth', description: result.error, variant: 'destructive' });
            setIsDeleteDialogOpen(false);
            return;
        }

        await deleteDoc(doc(firestore, 'users', deleteTargetId));
        toast({ title: 'User removed' });
        window.location.reload();
    } catch (error: any) {
        toast({ title: 'Error removing user', description: error.message, variant: 'destructive' });
    }
    setIsDeleteDialogOpen(false);
  };

  const onSubmit = async (values: MemberFormValues) => {
    setIsSubmitting(true);
    if (dialogMode === 'add') {
      if (!values.password) {
        form.setError('password', { type: 'manual', message: 'Password is required.' });
        setIsSubmitting(false);
        return;
      }
      const result = await createUser(values.email, values.name, values.password);
      if (result.success && result.uid) {
        if (firestore && userData?.organizationId) {
            const newUserDocRef = doc(firestore, 'users', result.uid);
            const orgDocRef = doc(firestore, 'organizations', userData.organizationId);

            const newUserProfile = {
                name: values.name,
                email: values.email,
                role: values.role,
                avatarUrl: 'https://assets.dev.symmath.app/images/symbol.png',
                organizationId: userData.organizationId,
                organizationIds: [userData.organizationId],
            };

            await setDoc(newUserDocRef, newUserProfile);
            await updateDoc(orgDocRef, { [`members.${result.uid}`]: values.role });
        }
        toast({ title: 'User Created', description: 'They can now log in with the password you set.' });
        window.location.reload();
      } else {
        toast({ title: 'Creation Failed', description: result.error, variant: 'destructive' });
      }
    } else if (selectedUser && firestore) {
        try {
            const { password, role, name } = values;
            
            if (password) {
                const passUpdateResult = await updateUserPassword(selectedUser.id, password);
                if (!passUpdateResult.success) {
                    toast({ title: 'Password Update Failed', description: passUpdateResult.error, variant: 'destructive' });
                    setIsSubmitting(false);
                    return;
                }
            }
            
            const functions = getFunctions(app);
            const setUserRole = httpsCallable(functions, 'setUserRole');
            await setUserRole({ userId: selectedUser.id, role: role, organizationId: userData.organizationId });

            if (name !== selectedUser.name) {
              await updateDoc(doc(firestore, 'users', selectedUser.id), { name });
            }

            toast({ title: 'Profile updated' });
            window.location.reload();
        } catch (error: any) {
            toast({ title: 'Error updating profile', description: error.message, variant: 'destructive' });
        }
    }
    setIsSubmitting(false);
  };

  if (loading) {
      return <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>;
  }

  if (!canManageUsers) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
            <Lock className="h-12 w-12 text-muted-foreground" />
            <h2 className="text-xl font-semibold">Access Restricted</h2>
            <p className="text-muted-foreground">You do not have permission to manage users.</p>
        </div>
      );
  }

  return (
    <>
      <PageHeader 
        title="Users"
        description="Manage user access for your organization."
      >
        {isGlobalAdmin && (
             <Button onClick={() => { 
                 setDialogMode('add'); 
                 setSelectedUser(null); 
                 form.reset({ name: '', email: '', role: 'Viewer' }); 
                 setIsDialogOpen(true); 
             }}>
                <PlusCircle className="mr-2 h-4 w-4" /> Add Member
            </Button>
        )}
      </PageHeader>
      <Card>
        <CardContent className="pt-6 text-sm">
            {(!users || users.length === 0) ? (
                 <div className="text-center text-muted-foreground py-12">
                    <CircleUser className="mx-auto h-12 w-12" />
                    <p className="mt-4">No users found in your organization.</p>
                    {isGlobalAdmin && <p>Click &quot;Add Member&quot; to create the first user.</p>}
                </div>
            ) : (
                <Table>
                <TableHeader><TableRow><TableHead className="w-[80px]">Avatar</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead className="w-[80px]"></TableHead></TableRow></TableHeader>
                <TableBody>
                    {users.map((u) => (
                    <TableRow key={u.id}>
                        <TableCell><Avatar><AvatarImage src="https://assets.dev.symmath.app/images/symbol.png" /><AvatarFallback><CircleUser /></AvatarFallback></Avatar></TableCell>
                        <TableCell className="font-medium">
                        {u.name}
                        {u.role === 'Global Admin' && <Badge variant="outline" className="ml-2">Global Admin</Badge>}
                        </TableCell>
                        <TableCell className="text-muted-foreground">{u.email}</TableCell>
                        <TableCell><Badge variant={u.role === 'Admin' || u.role === 'Global Admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                        <TableCell>
                        {u.role !== 'Global Admin' && (
                            <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => { setDialogMode('edit'); setSelectedUser(u); form.reset({ name: u.name, email: u.email, role: u.role, password: '' }); setIsDialogOpen(true); }}><Pencil className="mr-2 h-4 w-4" /> Edit User</DropdownMenuItem>
                                <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(u.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                            </DropdownMenu>
                        )}
                        </TableCell>
                    </TableRow>
                ))}
                </TableBody>
                </Table>
            )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add New Member' : 'Edit User'}</DialogTitle>
            <DialogDescription>
              {dialogMode === 'add'
                ? 'Create a new user and assign them a role.'
                : 'Modify the details of an existing user.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="e.g. John Doe" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} disabled={dialogMode === 'edit'} placeholder="e.g. name@example.com" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" {...field} placeholder={dialogMode === 'edit' ? 'Leave blank to keep current password' : 'Required'} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="Admin">Admin</SelectItem>
                        <SelectItem value="Contributor">Contributor</SelectItem>
                        <SelectItem value="Viewer">Viewer</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? <Loader2 className="animate-spin" /> : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove User?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the user from your organization and revoke their access.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
