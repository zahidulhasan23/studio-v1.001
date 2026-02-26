'use client';

import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, where, doc, setDoc, updateDoc, addDoc } from 'firebase/firestore';
import type { UserProfile, Organization, Role } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2, Pencil, MoreHorizontal } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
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
  FormDescription,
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
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const memberFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  role: z.enum(['Admin', 'Contributor', 'Viewer']),
  organizationId: z.string().min(1, 'Please select an organization.'),
});

type MemberFormValues = z.infer<typeof memberFormSchema>;

export default function UsersPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: {
      name: '',
      email: '',
      role: 'Viewer',
      organizationId: '',
    },
  });

  // Fetch all organizations for the dropdown (needed by Global Admin)
  const orgsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);
  const { data: organizations } = useCollection<Organization>(orgsQuery);

  // Fetch users based on role
  const usersQuery = useMemoFirebase(() => {
    if (!firestore || !userData) return null;
    if (isGlobalAdmin) {
      return collection(firestore, 'users');
    }
    return query(
      collection(firestore, 'users'),
      where('organizationId', '==', userData.organizationId)
    );
  }, [firestore, userData, isGlobalAdmin]);

  const { data: users, loading } = useCollection<UserProfile>(usersQuery);

  const handleOpenAdd = () => {
    setDialogMode('add');
    setSelectedUser(null);
    form.reset({
      name: '',
      email: '',
      role: 'Viewer',
      organizationId: userData?.organizationId || '',
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (userToEdit: UserProfile) => {
    setDialogMode('edit');
    setSelectedUser(userToEdit);
    form.reset({
      name: userToEdit.name,
      email: userToEdit.email,
      role: userToEdit.role,
      organizationId: userToEdit.organizationId,
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (values: MemberFormValues) => {
    if (!firestore) return;

    const profileData = {
      ...values,
      avatarUrl: selectedUser?.avatarUrl || '',
    };

    if (dialogMode === 'add') {
      // For client-side only, we create the Firestore profile. 
      // The user will still need to sign up with this email to access it.
      // In a real app, this would trigger an Admin SDK invitation flow.
      const newUserRef = doc(collection(firestore, 'users'));
      setDoc(newUserRef, profileData)
        .then(() => {
          toast({ title: 'Member added', description: `${values.name} has been added to the system.` });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: 'users',
            operation: 'create',
            requestResourceData: profileData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    } else if (selectedUser) {
      const userRef = doc(firestore, 'users', selectedUser.id);
      updateDoc(userRef, profileData)
        .then(() => {
          toast({ title: 'Profile updated', description: 'User changes saved successfully.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          const permissionError = new FirestorePermissionError({
            path: userRef.path,
            operation: 'update',
            requestResourceData: profileData,
          });
          errorEmitter.emit('permission-error', permissionError);
        });
    }
  };

  const getOrgName = (orgId: string) => {
    return organizations?.find(o => o.id === orgId)?.name || 'Unknown Org';
  };

  return (
    <>
      <PageHeader
        title="Users"
        description={isGlobalAdmin ? "Manage all members across all organizations." : "Manage your organization's members."}
      >
        <Button onClick={handleOpenAdd}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Member
        </Button>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>{isGlobalAdmin ? "All System Users" : "Organization Members"}</CardTitle>
          <CardDescription>
            View and manage user roles and organization assignments.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !users || users.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">No users found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Member</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  {isGlobalAdmin && <TableHead>Organization</TableHead>}
                  <TableHead>Role</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <Avatar>
                        <AvatarImage src={u.avatarUrl} />
                        <AvatarFallback>
                          <CircleUser className="h-5 w-5" />
                        </AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">
                      {u.name}
                      {u.email.toLowerCase() === GLOBAL_ADMIN_EMAIL && (
                        <Badge variant="outline" className="ml-2 bg-primary/10 text-primary border-primary/20">System Admin</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    {isGlobalAdmin && (
                      <TableCell className="text-xs">{getOrgName(u.organizationId)}</TableCell>
                    )}
                    <TableCell>
                      <Badge variant={u.role === 'Admin' ? 'default' : 'secondary'}>
                        {u.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {(isGlobalAdmin || (userData?.role === 'Admin' && u.organizationId === userData.organizationId)) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => handleOpenEdit(u)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit Role
                            </DropdownMenuItem>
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
            <DialogTitle>
              {dialogMode === 'add' ? 'Add Member' : 'Edit Member'}
            </DialogTitle>
            <DialogDescription>
              {dialogMode === 'add' 
                ? 'Create a profile for a new user. They must sign in with this email to access it.'
                : 'Update roles or organization settings for this user.'}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input placeholder="John Doe" {...field} />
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
                    <FormLabel>Email Address</FormLabel>
                    <FormControl>
                      <Input placeholder="john@example.com" {...field} disabled={dialogMode === 'edit'} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="role"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Role</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select role" />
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
                <FormField
                  control={form.control}
                  name="organizationId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Organization</FormLabel>
                      <Select 
                        onValueChange={field.onChange} 
                        value={field.value}
                        disabled={!isGlobalAdmin}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder="Select org" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {organizations?.map((org) => (
                            <SelectItem key={org.id} value={org.id}>
                              {org.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                      {!isGlobalAdmin && (
                        <FormDescription className="text-[10px]">Only global admin can change organizations.</FormDescription>
                      )}
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsDialogOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {dialogMode === 'add' ? 'Add Member' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}