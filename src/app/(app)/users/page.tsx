
'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, where, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { UserProfile, Organization } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2, Pencil, MoreHorizontal, Trash2 } from 'lucide-react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const memberFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  role: z.enum(['Admin', 'Contributor', 'Viewer']),
  organizationIds: z.array(z.string()).min(1, 'Please select at least one organization.'),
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
      organizationIds: [],
    },
  });

  const orgsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);
  const { data: organizations } = useCollection<Organization>(orgsQuery);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore || !userData) return null;
    // Global admin sees everyone
    if (isGlobalAdmin) {
      return collection(firestore, 'users');
    }
    // Regular admins see people in their current org
    return query(
      collection(firestore, 'users'),
      where('organizationIds', 'array-contains', userData.organizationId)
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
      organizationIds: userData?.organizationId ? [userData.organizationId] : [],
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
      organizationIds: userToEdit.organizationIds || (userToEdit.organizationId ? [userToEdit.organizationId] : []),
    });
    setIsDialogOpen(true);
  };

  const onSubmit = (values: MemberFormValues) => {
    if (!firestore) return;

    const profileData = {
      ...values,
      organizationId: values.organizationIds[0], // Primary org
      avatarUrl: selectedUser?.avatarUrl || '',
    };

    if (dialogMode === 'add') {
      const newUserRef = doc(collection(firestore, 'users'));
      setDoc(newUserRef, profileData)
        .then(() => {
          toast({ title: 'Member added', description: `${values.name} has been added.` });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: 'users',
            operation: 'create',
            requestResourceData: profileData,
          }));
        });
    } else if (selectedUser) {
      const userRef = doc(firestore, 'users', selectedUser.id);
      updateDoc(userRef, profileData)
        .then(() => {
          toast({ title: 'Profile updated', description: 'Changes saved successfully.' });
          setIsDialogOpen(false);
        })
        .catch((err) => {
          errorEmitter.emit('permission-error', new FirestorePermissionError({
            path: userRef.path,
            operation: 'update',
            requestResourceData: profileData,
          }));
        });
    }
  };

  const handleDelete = (userId: string) => {
    if (!firestore) return;
    const userRef = doc(firestore, 'users', userId);
    deleteDoc(userRef)
      .then(() => toast({ title: 'User removed' }))
      .catch(err => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: userRef.path,
          operation: 'delete',
        }));
      });
  };

  const getOrgNames = (orgIds: string[]) => {
    if (!orgIds || !organizations) return 'None';
    return orgIds
      .map(id => organizations.find(o => o.id === id)?.name || 'Unknown')
      .join(', ');
  };

  const canManageUser = (targetUser: UserProfile) => {
    // Cannot manage global admin unless you ARE global admin
    if (targetUser.email.toLowerCase() === GLOBAL_ADMIN_EMAIL) {
      return false; 
    }
    // Global admin can manage anyone else
    if (isGlobalAdmin) return true;
    // Org admins can manage their own org's users
    return userData?.role === 'Admin' && targetUser.organizationIds?.includes(userData.organizationId);
  };

  return (
    <>
      <PageHeader
        title="Users"
        description={isGlobalAdmin ? "System-wide member management." : "Manage your organization's members."}
      >
        <Button onClick={handleOpenAdd}>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Member
        </Button>
      </PageHeader>

      <Card>
        <CardHeader>
          <CardTitle>{isGlobalAdmin ? "All Registered Users" : "Organization Members"}</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Avatar</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Organizations</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell>
                      <Avatar>
                        <AvatarImage src={u.avatarUrl} />
                        <AvatarFallback><CircleUser className="h-5 w-5" /></AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium whitespace-nowrap">
                      {u.name}
                      {u.email.toLowerCase() === GLOBAL_ADMIN_EMAIL && (
                        <Badge variant="outline" className="ml-2 bg-primary/10 text-primary border-primary/20">Global Admin</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell className="text-xs max-w-[200px] truncate">
                      {getOrgNames(u.organizationIds || [u.organizationId])}
                    </TableCell>
                    <TableCell>
                      <Badge variant={u.role === 'Admin' ? 'default' : 'secondary'}>{u.role}</Badge>
                    </TableCell>
                    <TableCell>
                      {canManageUser(u) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => handleOpenEdit(u)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(u.id)}>
                              <Trash2 className="mr-2 h-4 w-4" /> Delete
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
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{dialogMode === 'add' ? 'Add System Member' : 'Edit Member'}</DialogTitle>
            <DialogDescription>Assign roles and organization memberships.</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Full Name</FormLabel>
                      <FormControl><Input placeholder="John Doe" {...field} /></FormControl>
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
                      <FormControl><Input placeholder="john@example.com" {...field} disabled={dialogMode === 'edit'} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>System Role</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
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
                name="organizationIds"
                render={() => (
                  <FormItem>
                    <div className="mb-4">
                      <FormLabel className="text-base">Assigned Organizations</FormLabel>
                      <FormDescription>Select which organizations this member can access.</FormDescription>
                    </div>
                    <div className="grid grid-cols-2 gap-2 max-h-[200px] overflow-y-auto border p-4 rounded-md bg-accent/20">
                      {organizations?.map((org) => (
                        <FormField
                          key={org.id}
                          control={form.control}
                          name="organizationIds"
                          render={({ field }) => (
                            <FormItem className="flex flex-row items-center space-x-3 space-y-0 p-1">
                              <FormControl>
                                <Checkbox
                                  checked={field.value?.includes(org.id)}
                                  onCheckedChange={(checked) => {
                                    return checked
                                      ? field.onChange([...field.value, org.id])
                                      : field.onChange(field.value?.filter((value) => value !== org.id))
                                  }}
                                />
                              </FormControl>
                              <FormLabel className="font-normal cursor-pointer">{org.name}</FormLabel>
                            </FormItem>
                          )}
                        />
                      ))}
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {dialogMode === 'add' ? 'Create Member' : 'Save Changes'}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
