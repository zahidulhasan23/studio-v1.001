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
import { collection, doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2, Pencil, MoreHorizontal, Trash2, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import {
  Dialog,
  DialogContent,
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
} from '@/components/ui/dropdown-menu';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { Switch } from '@/components/ui/switch';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

const systemUserFormSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters.'),
  email: z.string().email('Invalid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
  isGlobalAdmin: z.boolean().default(false),
});

type SystemUserFormValues = z.infer<typeof systemUserFormSchema>;

export default function SystemUsersPage() {
  const { user } = useUser();
  const firestore = useFirestore();
  const auth = useAuth();
  const { toast } = useToast();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserProfile | null>(null);

  const form = useForm<SystemUserFormValues>({
    resolver: zodResolver(systemUserFormSchema),
    defaultValues: { name: '', email: '', password: '', isGlobalAdmin: false },
  });

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: loading } = useCollection<UserProfile>(usersQuery);

  const onSubmit = async (values: SystemUserFormValues) => {
    if (!firestore || !auth) return;

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, values.email, values.password);
      const { password, ...profileData } = values;
      const finalProfileData = {
        ...profileData,
        role: values.isGlobalAdmin ? 'Global Admin' : 'Viewer',
        organizationId: null,
        organizationIds: [],
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${values.email}`,
      };

      await setDoc(doc(firestore, 'users', userCredential.user.uid), finalProfileData);
      toast({ title: 'System User Added' });
      setIsDialogOpen(false);
      form.reset();
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  const handleDelete = async () => {
    if (!firestore || !deleteTarget) return;
    
    // Note: Deleting a user from Firebase Auth is a privileged operation
    // and cannot be done directly from the client-side for security reasons.
    // This will only delete the user's profile from Firestore.
    try {
      await deleteDoc(doc(firestore, 'users', deleteTarget.id));
      toast({ title: 'User Profile Deleted' });
      setDeleteTarget(null);
    } catch (error: any) {
      toast({ variant: 'destructive', title: 'Error', description: error.message });
    }
  };

  return (
    <>
      <PageHeader title="System Users" description="Manage users with system-level access.">
        <Button onClick={() => setIsDialogOpen(true)}><PlusCircle className="mr-2 h-4 w-4" /> Add System User</Button>
      </PageHeader>
      <Card>
        <CardContent className="pt-6 text-sm">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Avatar</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="w-[80px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell><Avatar><AvatarImage src={u.avatarUrl} /><AvatarFallback><CircleUser /></AvatarFallback></Avatar></TableCell>
                    <TableCell className="font-medium">{u.name}</TableCell>
                    <TableCell className="text-muted-foreground">{u.email}</TableCell>
                    <TableCell>
                      {u.email.toLowerCase() === GLOBAL_ADMIN_EMAIL ? (
                        <Badge variant="default" className="bg-green-600"><ShieldCheck className="mr-2 h-3 w-3" />Global Admin</Badge>
                      ) : (
                        <Badge variant="secondary">{u.role}</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {u.email.toLowerCase() !== user?.email?.toLowerCase() && (
                        <DropdownMenu>
                          <DropdownMenuContent>
                            <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(u)}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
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
          <DialogHeader><DialogTitle>Add System User</DialogTitle></DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField control={form.control} name="name" render={({ field }) => (<FormItem><FormLabel>Name</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="email" render={({ field }) => (<FormItem><FormLabel>Email</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="password" render={({ field }) => (<FormItem><FormLabel>Password</FormLabel><FormControl><Input type="password" {...field} /></FormControl><FormMessage /></FormItem>)} />
              <FormField control={form.control} name="isGlobalAdmin" render={({ field }) => (<FormItem className="flex flex-row items-center justify-between rounded-lg border p-3 shadow-sm"><FormLabel>Global Admin</FormLabel><FormControl><Switch checked={field.value} onCheckedChange={field.onChange} /></FormControl></FormItem>)} />
              <DialogFooter><Button type="submit">Add User</Button></DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete User Profile?</AlertDialogTitle><AlertDialogDescription>This will remove the user's profile from the database, but it will not delete their authentication account. Are you sure you want to proceed?</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}