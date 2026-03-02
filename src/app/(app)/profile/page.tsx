
'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { useUser, useFirestore, useIsGlobalAdmin } from '@/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';

const profileFormSchema = z.object({
  name: z.string().min(2, { message: 'Name must be at least 2 characters.' }),
  email: z.string().email(),
  phone: z.string().optional(),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

export default function ProfilePage() {
  const { user, userData, loading } = useUser();
  const { isGlobalAdmin, isLoadingGlobalAdmin } = useIsGlobalAdmin();
  const firestore = useFirestore();
  const { toast } = useToast();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
    },
  });

  useEffect(() => {
    if (userData) {
      form.reset({
        name: userData.name || '',
        email: userData.email || '',
        phone: userData.phone || '',
      });
    }
  }, [userData, form]);

  const onSubmit = (data: ProfileFormValues) => {
    if (!firestore || !user) return;

    const userDocRef = doc(firestore, 'users', user.uid);
    const dataToSave = { name: data.name, phone: data.phone };
    
    setDoc(userDocRef, dataToSave, { merge: true })
        .then(() => {
            toast({
                title: 'Profile Updated',
                description: 'Your changes have been saved.',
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

  if (loading || isLoadingGlobalAdmin) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <>
      <PageHeader
        title="Profile"
        description="Manage your personal settings and organizational identity."
      />
      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div>
                <CardTitle>Personal Information</CardTitle>
                <CardDescription>
                  Update your contact details and display name.
                </CardDescription>
              </div>
              <div className="flex items-center space-x-2">
                {isGlobalAdmin && (
                  <Badge variant="destructive" className="px-3 py-1">
                    Global Admin
                  </Badge>
                )}
                <Badge variant="secondary" className="px-3 py-1">
                  Role: {userData?.role || 'User'}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Display Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Your full name" {...field} />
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
                          <Input placeholder="Your email" {...field} disabled />
                        </FormControl>
                        <FormDescription>Account email is fixed.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl>
                        <Input placeholder="+880..." {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" disabled={form.formState.isSubmitting}>
                  {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Access & Permissions</CardTitle>
            <CardDescription>
              Overview of your organizational access levels.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between p-4 border rounded-lg bg-accent/10">
              <div className="space-y-1">
                <p className="text-sm font-medium leading-none">System Permissions</p>
                <p className="text-sm text-muted-foreground">
                  Your role is currently set to <strong>{userData?.role}</strong>.
                </p>
              </div>
              <Badge variant={userData?.role === 'Admin' ? 'default' : 'outline'}>
                {userData?.role}
              </Badge>
            </div>
            {isGlobalAdmin && (
              <div className="flex items-center justify-between p-4 border rounded-lg bg-destructive/10">
                <div className="space-y-1">
                  <p className="text-sm font-medium leading-none" style={{ color: 'hsl(224 71% 4%)' }}>Global Administrator</p>
                  <p className="text-sm" style={{ color: 'hsl(145 15% 55%)' }}>
                    You have unrestricted access to all system features.
                  </p>
                </div>
                <Badge variant="destructive">Global Admin</Badge>
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Permissions are managed at the organization level. If you believe your role should be different, please contact your administrator.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
