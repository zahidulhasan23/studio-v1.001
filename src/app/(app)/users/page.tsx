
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
import { useAuth, useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc, addDoc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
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
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { createUserWithEmailAndPassword } from 'firebase/auth';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const memberFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').optional(),
  role: z.enum(['Admin', 'Contributor', 'Viewer']),
});

type MemberFormValues = z.infer<typeof memberFormSchema>;

export default function UsersPage() {
  const { user } = useUser();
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
    defaultValues: { name: '', email: '', role: 'Viewer' },
  });

  const usersQuery = useMemoFirebase(() => { 
    if (!firestore) return null;
    return collection(firestore, 'users'); 
  }, [firestore]);
  const { data: users, isLoading: loading } = useCollection<UserProfile>(usersQuery);

  const isFirstUser = users && users.length === 0;
  const canAccess = isGlobalAdmin || (users && users.length === 0);
  
  const globalAdminProfile = users?.find(u => u.email.toLowerCase() === GLOBAL_ADMIN_EMAIL);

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

  const handleCreateGlobalAdmin = async () => {
    if (!firestore || !auth) {
      toast({ title: 'Error', description: 'Firebase not initialized.', variant: 'destructive' });
      return;
    }

    if (globalAdminProfile) {
        toast({ title: 'Info', description: 'Global Admin user already exists.' });
        return;
    }

    const tempPassword = Math.random().toString(36).substring(2, 10);

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, GLOBAL_ADMIN_EMAIL, tempPassword);
      const user = userCredential.user;

      const orgCollectionRef = collection(firestore, 'organizations');
      const orgData = {
        name: 'Default Organization',
        logo: 'Landmark',
        activePages: [
            '/dashboard',
            '/income',
            '/expenses',
            '/donations',
            '/student-fees',
            '/reports',
            '/reports/summary',
            '/categories',
            '/upload-file',
            '/bank-transactions',
            '/liabilities',
            '/balance-sheet',
            '/audit-log',
        ],
        members: { [user.uid]: 'Admin' }
      };
      const orgDocRef = await addDoc(orgCollectionRef, orgData);

      const userDocRef = doc(firestore, 'users', user.uid);
      const userProfileData: Omit<UserProfile, 'id'> = {
        name: 'Global Admin',
        email: GLOBAL_ADMIN_EMAIL,
        role: 'Admin',
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${GLOBAL_ADMIN_EMAIL}`,
        organizationId: orgDocRef.id,
        organizationIds: [orgDocRef.id],
        organizationRoles: [{ organizationId: orgDocRef.id, role: 'Admin' }]
      };
      await setDoc(userDocRef, userProfileData);

      toast({
        title: 'Global Admin Created Successfully!',
        description: `Password: ${tempPassword}. Please save it securely.`,
        duration: 30000,
      });

    } catch (error: any) {
      console.error("Error creating global admin:", error);
      if (error.code === 'auth/email-already-in-use') {
         toast({
            title: 'Admin Already Exists',
            description: 'The global admin user already exists in the authentication system.',
            variant: 'destructive'
        });
      } else {
        toast({ title: 'Error', description: error.message, variant: 'destructive' });
      }
    }
  };

  const onSubmit = async (values: MemberFormValues) => {
    if (!firestore || !auth) return;

    if (dialogMode === 'add') {
      if (!values.password) {
        form.setError('password', { type: 'manual', message: 'Password is required for new users' });
        return;
      }
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, values.email, values.password);
        const { password, ...profileData } = values;
        const finalProfileData: Partial<UserProfile> = { ...profileData, avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${values.email}` };
        
        await setDoc(doc(firestore, 'users', userCredential.user.uid), finalProfileData);
        toast({ title: 'Member added' });
        setIsDialogOpen(false);
      } catch (error: any) {
        errorEmitter.emit('error', new FirestorePermissionError(error.message));
      }
    } else if (selectedUser) {
        const { password, ...profileData } = values;
        const finalProfileData = { ...profileData, avatarUrl: selectedUser.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${values.email}` };
      await updateDoc(doc(firestore, 'users', selectedUser.id), finalProfileData);
      toast({ title: 'Profile updated' });
      setIsDialogOpen(false);
    }
  };

  return (
    <>
      <PageHeader title="Users" description={isFirstUser ? "Create the first user for this application. This user will be the Global Admin." : "Manage system-wide access."}>
          {isFirstUser ? (
            <Button onClick={handleCreateGlobalAdmin}>
                <PlusCircle className="mr-2 h-4 w-4" /> Create Global Admin
            </Button>
        ) : (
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
          {loading ? <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div> : (
            <Table>
              <TableHeader><TableRow><TableHead className="w-[80px]">Avatar</TableHead><TableHead>Name</TableHead><TableHead>Email</TableHead><TableHead>System Role</TableHead><TableHead className="w-[80px]"></TableHead></TableRow></TableHeader>
              <TableBody>
                {globalAdminProfile && (
                    <TableRow key={globalAdminProfile.id}>
                        <TableCell><Avatar><AvatarImage src={globalAdminProfile.avatarUrl} /><AvatarFallback><CircleUser /></AvatarFallback></Avatar></TableCell>
                        <TableCell className="font-medium">{globalAdminProfile.name}<Badge variant="outline" className="ml-2">Global Admin</Badge></TableCell>
                        <TableCell className="text-muted-foreground">{globalAdminProfile.email}</TableCell>
                        <TableCell><Badge variant={globalAdminProfile.role === 'Admin' ? 'default' : 'secondary'}>{globalAdminProfile.role}</Badge></TableCell>
                        <TableCell></TableCell>
                    </TableRow>
                )}
                {users?.filter(u => u.email.toLowerCase() !== GLOBAL_ADMIN_EMAIL).map((u) => (
                  <TableRow key={u.id}>
                    <TableCell><Avatar><AvatarImage src={u.avatarUrl} /><AvatarFallback><CircleUser /></AvatarFallback></Avatar></TableCell>
                    <TableCell className="font-medium">{u.name}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell><Badge variant={u.role === 'Admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => { setDialogMode('edit'); setSelectedUser(u); form.reset({ name: u.name, email: u.email, role: u.role }); setIsDialogOpen(true); }}><Pencil className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => confirmDelete(u.id)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
                <FormField control={form.control} name="email" render={({ field }) => ( <FormItem><FormLabel>Email</FormLabel><FormControl><Input {...field} disabled={dialogMode === 'edit'} /></FormControl><FormMessage /></FormItem> )} />
              </div>
              {dialogMode === 'add' && (
                <FormField control={form.control} name="password" render={({ field }) => ( <FormItem><FormLabel>Password</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem> )} />
              )}
              <FormField control={form.control} name="role" render={({ field }) => ( <FormItem><FormLabel>Role</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="Admin">Admin</SelectItem><SelectItem value="Contributor">Contributor</SelectItem><SelectItem value="Viewer">Viewer</SelectItem></SelectContent></Select></FormItem> )} />
              
              <DialogFooter><Button type="submit">Save Changes</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Remove User?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
