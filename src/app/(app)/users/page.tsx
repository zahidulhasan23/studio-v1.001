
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
import { useAuth, useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { UserProfile, Organization } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2, Pencil, MoreHorizontal, Trash2, Lock } from 'lucide-react';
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
import { createUserWithEmailAndPassword } from 'firebase/auth';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const memberFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  role: z.enum(['Admin', 'Contributor', 'Viewer']),
  organizationIds: z.array(z.string()),
});

type MemberFormValues = z.infer<typeof memberFormSchema>;

export default function UsersPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const auth = useAuth();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<'add' | 'edit'>('add');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const form = useForm<MemberFormValues>({
    resolver: zodResolver(memberFormSchema),
    defaultValues: { name: '', email: '', role: 'Viewer', organizationIds: [] },
  });

  const orgsQuery = useMemoFirebase(() => { 
    if (!firestore || !user) return null; 
    return collection(firestore, 'organizations'); 
  }, [firestore, user]);
  const { data: organizations } = useCollection<Organization>(orgsQuery);
  
  const usersQuery = useMemoFirebase(() => { 
    if (!firestore) return null;
    return collection(firestore, 'users'); 
  }, [firestore]);
  const { data: users, isLoading: loading } = useCollection<UserProfile>(usersQuery);

  const isFirstUser = users && users.length === 0;
  const canAccess = isGlobalAdmin || (users && users.length === 0);

  if (loading) {
      return <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>;
  }

  if (!canAccess && !loading) return <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4"><Lock className="h-12 w-12 text-muted-foreground" /><h2 className="text-xl font-semibold">Access Restricted</h2><p className="text-muted-foreground">Only the Global Admin can manage system members.</p></div>;


  const confirmDelete = (id: string) => { setDeleteTargetId(id); setIsDeleteDialogOpen(true); };
  const handleDelete = () => {
    if (!firestore || !deleteTargetId) return;
    deleteDoc(doc(firestore, 'users', deleteTargetId)).then(() => toast({ title: 'User removed' }));
    setIsDeleteDialogOpen(false);
  };

  const onSubmit = async (values: MemberFormValues) => {
    if (!firestore || !auth) return;

    if (dialogMode === 'add' && isFirstUser && values.email.toLowerCase() !== GLOBAL_ADMIN_EMAIL) {
        form.setError('email', { message: 'The first user must be the Global Admin: ' + GLOBAL_ADMIN_EMAIL });
        return;
    }

    if (dialogMode === 'add') {
      if (!values.password) {
        form.setError('password', { type: 'manual', message: 'Password is required for new users' });
        return;
      }
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, values.email, values.password);
        const { password, ...profileData } = values;
        const finalProfileData = { ...profileData, organizationId: values.organizationIds[0], avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${values.email}` };
        await setDoc(doc(firestore, 'users', userCredential.user.uid), finalProfileData);
        toast({ title: 'Member added' });
        setIsDialogOpen(false);
      } catch (error: any) {
        errorEmitter.emit('error', new FirestorePermissionError(error.message));
      }
    } else if (selectedUser) {
        const { password, ...profileData } = values;
        const finalProfileData = { ...profileData, organizationId: selectedUser.organizationId, organizationIds: selectedUser.organizationIds, avatarUrl: selectedUser.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${values.email}` };
      await updateDoc(doc(firestore, 'users', selectedUser.id), finalProfileData);
      toast({ title: 'Profile updated' });
      setIsDialogOpen(false);
    }
  };
  
  const handleOpenDialog = () => {
    setDialogMode('add'); 
    setSelectedUser(null); 
    
    let defaultValues: MemberFormValues = { name: '', email: '', role: 'Viewer', organizationIds: userData?.organizationId ? [userData.organizationId] : [] };

    if (isFirstUser) {
        defaultValues.email = GLOBAL_ADMIN_EMAIL;
        defaultValues.role = 'Admin';
    }

    form.reset(defaultValues); 
    setIsDialogOpen(true);
  }

  return (
    <>
      <PageHeader title="Users" description={isFirstUser ? "Create the first user for this application. This user will be the Global Admin." : "Manage system-wide access."}>
          <Button onClick={handleOpenDialog}><PlusCircle className="mr-2 h-4 w-4" /> Add Member</Button>
      </PageHeader>
      <Card>
        <CardContent className="pt-6 text-sm">
          {loading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div> : (
            <Table>
              <TableHeader><TableRow><TableHead className="w-[80px]">Avatar</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>Role</TableHead><TableHead className="w-[80px]"></TableHead></TableRow></TableHeader>
              <TableBody>
                {users?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell><Avatar><AvatarImage src={u.avatarUrl} /><AvatarFallback><CircleUser /></AvatarFallback></Avatar></TableCell>
                    <TableCell className="font-medium">{u.name}{u.email.toLowerCase() === GLOBAL_ADMIN_EMAIL && <Badge variant="outline" className="ml-2">Global Admin</Badge>}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell><Badge variant={u.role === 'Admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                    <TableCell>
                      {u.email.toLowerCase() !== GLOBAL_ADMIN_EMAIL && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setDialogMode('edit'); setSelectedUser(u); form.reset({ name: u.name, email: u.email, role: u.role, organizationIds: u.organizationIds || [u.organizationId] }); setIsDialogOpen(true); }}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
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
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>{dialogMode === 'add' ? 'Add' : 'Edit'} Member</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField control={form.control} name="name" render={({ field }) => ( <FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem> )} />
                <FormField control={form.control} name="email" render={({ field }) => ( <FormItem><FormLabel>Email</FormLabel><FormControl><Input {...field} disabled={dialogMode === 'edit' || isFirstUser} /></FormControl><FormMessage /></FormItem> )} />
              </div>
              {dialogMode === 'add' && (
                <FormField control={form.control} name="password" render={({ field }) => ( <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem> )} />
              )}
              <FormField control={form.control} name="role" render={({ field }) => ( <FormItem><FormLabel>Role</FormLabel><Select onValueChange={field.onChange} value={field.value} disabled={isFirstUser}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Admin">Admin</SelectItem><SelectItem value="Contributor">Contributor</SelectItem><SelectItem value="Viewer">Viewer</SelectItem></SelectContent></Select></FormItem> )} />
              
              {!isFirstUser && organizations && organizations.length > 0 && <FormField control={form.control} name="organizationIds" render={() => ( <FormItem><FormLabel>Organizations</FormLabel><div className="grid grid-cols-2 gap-2 border p-4 rounded-md bg-accent/10">{organizations?.map(org => <FormField key={org.id} control={form.control} name="organizationIds" render={({ field }) => ( <FormItem className="flex items-center space-x-3 space-y-0"><FormControl><Checkbox checked={field.value?.includes(org.id)} onCheckedChange={(checked) => checked ? field.onChange([...(field.value || []), org.id]) : field.onChange(field.value?.filter(v => v !== org.id))} /></FormControl><FormLabel className="font-normal cursor-pointer">{org.name}</FormLabel></FormItem> )} />)}</div></FormItem> )} />}
              {isFirstUser && <FormDescription>The first user will be assigned to a new default organization.</FormDescription>}

              <DialogFooter><Button type="submit">Save Changes</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove User?</AlertDialogTitle><AlertDialogDescription>This will revoke their access to all assigned organizations.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
