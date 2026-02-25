'use client';

import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MoreHorizontal, PlusCircle } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const organizations = [
  { name: 'GreenByte Financial' },
  { name: 'Community Builders Inc.' },
];

export default function ManageOrganizationsPage() {
  return (
    <>
      <PageHeader
        title="Manage Organizations"
        description="Add, edit, and manage your organizations."
      >
        <Button>
          <PlusCircle className="mr-2 h-4 w-4" />
          Add Organization
        </Button>
      </PageHeader>
      <div className="space-y-4">
        {organizations.map((org, index) => (
          <Card key={index}>
            <CardContent className="flex items-center justify-between p-6">
              <div className="font-semibold text-lg">{org.name}</div>
              <div className="flex items-center space-x-2">
                <Button variant="outline">Manage Heading</Button>
                <Button variant="outline">Manage Pages</Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button aria-haspopup="true" size="icon" variant="ghost">
                      <MoreHorizontal className="h-4 w-4" />
                      <span className="sr-only">Toggle menu</span>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuItem>Edit</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive">
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
