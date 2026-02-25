'use client';

import { useParams, useRouter } from 'next/navigation';
import { useDoc, useFirestore } from '@/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import type { Organization } from '@/lib/types';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useToast } from '@/hooks/use-toast';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';
import { useEffect } from 'react';
import { Home, TrendingUp, TrendingDown, DollarSign, FileText, Shapes } from 'lucide-react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';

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

export default function ManagePagesPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const firestore = useFirestore();
  const organizationId = params.organizationId as string;

  const orgDocRef = useMemoFirebase(() => {
    if (!firestore || !organizationId) return null;
    return doc(firestore, 'organizations', organizationId);
  }, [firestore, organizationId]);

  const { data: organization, loading } = useDoc<Organization>(orgDocRef);
  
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
    if (!orgDocRef) return;
    
    const dataToSave = { activePages: data.pages };

    updateDoc(orgDocRef, dataToSave)
        .then(() => {
            toast({
                title: 'Pages Updated',
                description: `Active pages for ${organization?.name} have been saved.`,
            });
            router.push('/settings');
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

  if (loading) {
    return (
        <>
            <PageHeader title="Manage Pages" description="Loading organization details..." />
            <p>Loading...</p>
        </>
    );
  }

  if (!organization) {
    return (
        <>
            <PageHeader title="Manage Pages" description="Could not find organization." />
             <Button asChild variant="outline" className="mt-4">
                <Link href="/settings">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back to Settings
                </Link>
            </Button>
            <p className="mt-4">Organization not found.</p>
        </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Manage Pages for ${organization.name}`}
        description="Select which pages are accessible for this organization."
      >
        <Button asChild variant="outline">
            <Link href="/settings">
                <ArrowLeft className="mr-2 h-4 w-4" />
                Back to Settings
            </Link>
        </Button>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>Available Pages</CardTitle>
          <CardDescription>
            Choose the pages that members of this organization can see and use.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
              <FormField
                control={form.control}
                name="pages"
                render={({ field }) => (
                  <FormItem>
                    <div className="space-y-2">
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
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </form>
          </Form>
        </CardContent>
      </Card>
    </>
  );
}
