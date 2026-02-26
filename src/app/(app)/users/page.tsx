'use client';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useCollection, useFirestore, useUser } from '@/firebase';
import { useMemoFirebase } from '@/hooks/use-memo-firebase';
import { collection, query, where } from 'firebase/firestore';
import type { UserProfile } from '@/lib/types';
import { PlusCircle, CircleUser, Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';

export default function UsersPage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const usersQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, 'users'), 
      where('organizationId', '==', userData.organizationId)
    );
  }, [firestore, userData?.organizationId]);

  const { data: users, loading } = useCollection<UserProfile>(usersQuery);

  const handleInviteUser = () => {
    toast({
      title: 'Feature Coming Soon',
      description: 'The user invitation system is currently under development.',
    });
  };
  
  return (
    <>
      <PageHeader
        title="Users"
        description="Manage your organization's members and their access levels."
      >
        <Button onClick={handleInviteUser}>
            <PlusCircle className="mr-2 h-4 w-4" />
            Invite Member
        </Button>
      </PageHeader>
      <Card>
        <CardHeader>
          <CardTitle>Organization Members</CardTitle>
          <CardDescription>
            A list of all users who have access to this organization.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !users || users.length === 0 ? (
            <p className="text-center py-10 text-muted-foreground">No members found in your organization.</p>
          ) : (
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="w-[80px]">Member</TableHead>
                        <TableHead>Name</TableHead>
                        <TableHead>Email</TableHead>
                        <TableHead>Role</TableHead>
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
                            <TableCell className="font-medium">{u.name}</TableCell>
                            <TableCell className="text-muted-foreground">{u.email}</TableCell>
                            <TableCell>
                                <Badge variant={u.role === 'Admin' ? 'default' : 'secondary'}>
                                  {u.role}
                                </Badge>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
