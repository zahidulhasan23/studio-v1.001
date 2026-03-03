
'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import type { Organization, UserProfile } from '@/lib/types';
import { Loader2, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Badge } from '@/components/ui/badge';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

export default function SettingsPage() {
  const { user } = useUser();
  const firestore = useFirestore();

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;

  const orgsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'organizations');
  }, [firestore]);
  const { data: organizations, isLoading: loadingOrgs } = useCollection<Organization>(orgsQuery);

  const usersQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'users');
  }, [firestore]);
  const { data: users, isLoading: loadingUsers } = useCollection<UserProfile>(usersQuery);

  const [search, setSearch] = useState('');
  const [selectedUsers, setSelectedUsers] = useState<UserProfile[]>([]);

  const handleAssignUser = async (orgId: string, userId: string) => {
    if (!firestore) return;
    const userDocRef = doc(firestore, 'users', userId);
    await updateDoc(userDocRef, { organizationIds: arrayUnion(orgId) });
  };

  const handleUnassignUser = async (orgId: string, userId: string) => {
    if (!firestore) return;
    const userDocRef = doc(firestore, 'users', userId);
    await updateDoc(userDocRef, { organizationIds: arrayRemove(orgId) });
  };

  if (loadingOrgs || loadingUsers) {
    return <div className="flex justify-center py-10"><Loader2 className="animate-spin" /></div>;
  }

  if (!isGlobalAdmin) {
    return <div>You do not have permission to view this page.</div>;
  }

  const filteredUsers = users?.filter(u => u.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <PageHeader title="Settings" description="Manage your application settings." />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Organization Management</CardTitle>
          </CardHeader>
          <CardContent>
            {organizations?.map(org => (
              <div key={org.id} className="mb-4 p-4 border rounded-lg">
                <h3 className="font-bold mb-2">{org.name}</h3>
                <div className="flex flex-wrap gap-2">
                  {users?.filter(u => u.organizationIds?.includes(org.id)).map(u => (
                    <Badge key={u.id} variant="secondary">
                      {u.name}
                      <button onClick={() => handleUnassignUser(org.id, u.id)} className="ml-2">
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
                <Command className="mt-4">
                  <CommandInput placeholder="Find user..." value={search} onValueChange={setSearch} />
                  <CommandList>
                    {search && filteredUsers?.map(u => (
                      <CommandItem key={u.id} onSelect={() => {
                        handleAssignUser(org.id, u.id);
                        setSearch('');
                      }}>
                        {u.name}
                      </CommandItem>
                    ))}
                  </CommandList>
                </Command>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
