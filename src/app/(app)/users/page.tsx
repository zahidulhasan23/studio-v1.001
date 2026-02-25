import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="Users"
        description="Manage users, roles, and permissions."
      />
      <Card>
        <CardHeader>
          <CardTitle>User Management</CardTitle>
          <CardDescription>
            Invite new users and manage their access levels.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            User management will be available here soon.
          </p>
        </CardContent>
      </Card>
    </>
  );
}
