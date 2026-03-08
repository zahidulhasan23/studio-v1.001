
'use client';

import { useState, useMemo } from 'react';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  History,
  Loader2,
  Trash2,
  ShieldCheck,
  CalendarClock,
  UserCircle,
} from 'lucide-react';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, where, Timestamp } from 'firebase/firestore';
import type { AuditLog } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { moveToTrash } from '@/lib/trash-utils';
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
import { Checkbox } from "@/components/ui/checkbox";
import { AuditLogFilters } from './components/audit-log-filters';

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

export default function AuditLogPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('All');
  const [entityFilter, setEntityFilter] = useState('All');
  const [userFilter, setUserFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
  const isAdmin = userData?.role === 'Admin' || isGlobalAdmin;

  const logsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId || !isAdmin) return null;
    
    let q = query(
      collection(firestore, `organizations/${userData.organizationId}/auditLogs`)
    );

    if (actionFilter !== 'All') {
      q = query(q, where('action', '==', actionFilter));
    }
    if (entityFilter !== 'All') {
      q = query(q, where('entityType', '==', entityFilter));
    }
    if (userFilter !== 'All') {
      q = query(q, where('userName', '==', userFilter));
    }

    return query(q, orderBy('timestamp', 'desc'));

  }, [firestore, userData?.organizationId, isAdmin, actionFilter, entityFilter, userFilter]);

  const { data: logs, isLoading: loading } = useCollection<AuditLog>(logsQuery);

  const searchedLogs = useMemo(() => {
    if (!logs) return [];
    if (!searchTerm) return logs;
    const lower = searchTerm.toLowerCase();
    return logs.filter(log => 
      log.details.toLowerCase().includes(lower) ||
      log.entityId.toLowerCase().includes(lower)
    );
  }, [logs, searchTerm]);

  const uniqueUsers = useMemo(() => {
    if (!logs) return [];
    const userNames = logs.map(log => log.userName);
    return ['All', ...Array.from(new Set(userNames))];
  }, [logs]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <ShieldCheck className="h-16 w-16 text-muted-foreground opacity-20" />
        <h2 className="text-xl font-bold">Unauthorized</h2>
        <p className="text-muted-foreground">Only administrators can access the Audit Log.</p>
      </div>
    );
  }

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedIds(searchedLogs.map(log => log.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleDeleteLogs = async () => {
    if (!firestore || selectedIds.length === 0 || !user || !userData?.organizationId) return;

    const logsToDelete = logs?.filter(log => selectedIds.includes(log.id)) || [];

    try {
      for (const log of logsToDelete) {
        const path = `organizations/${userData.organizationId}/auditLogs/${log.id}`;
        await moveToTrash(
          firestore,
          path,
          'AuditLog',
          log,
          user.uid,
          userData.name || user.email || 'Admin'
        );
      }
      toast({ title: `${logsToDelete.length} log(s) moved to trash` });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete logs.' });
    } finally {
      setIsDeleteDialogOpen(false);
      setSelectedIds([]);
    }
  };

  return (
    <>
      <PageHeader
        title="Audit Log"
        description="Chronological record of all system activities and modifications."
      >
        {selectedIds.length > 0 && (
            <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4">
                <Button variant="destructive" onClick={() => setIsDeleteDialogOpen(true)}>
                    <Trash2 className="mr-2 h-4 w-4"/>
                    Delete ({selectedIds.length})
                </Button>
            </div>
        )}
      </PageHeader>

      <div className="space-y-6">
        <Card>
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <History className="h-5 w-5 text-primary" />
                  System Activity
                </CardTitle>
                <CardDescription>Track who changed what and when.</CardDescription>
              </div>
              <AuditLogFilters
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                actionFilter={actionFilter}
                setActionFilter={setActionFilter}
                entityFilter={entityFilter}
                setEntityFilter={setEntityFilter}
                userFilter={userFilter}
                setUserFilter={setUserFilter}
                uniqueUsers={uniqueUsers}
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto border-t">
              {loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
              ) : (
                <Table className="text-xs">
                  <TableHeader>
                    <TableRow className="bg-muted/30">
                      <TableHead className="w-[50px] px-4">
                        <Checkbox 
                          checked={searchedLogs.length > 0 && selectedIds.length === searchedLogs.length}
                          onCheckedChange={handleSelectAll}
                        />
                      </TableHead>
                      <TableHead className="w-[180px]">Timestamp</TableHead>
                      <TableHead className="w-[150px]">User</TableHead>
                      <TableHead className="w-[100px]">Action</TableHead>
                      <TableHead className="w-[120px]">Entity</TableHead>
                      <TableHead>Details</TableHead>
                      {isGlobalAdmin && <TableHead className="w-[50px] text-right px-4"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {searchedLogs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="px-4">
                          <Checkbox 
                            checked={selectedIds.includes(log.id)}
                            onCheckedChange={(checked) => {
                              setSelectedIds(prev => checked === true ? [...prev, log.id] : prev.filter(id => id !== log.id));
                            }}
                          />
                        </TableCell>
                        <TableCell className="text-muted-foreground whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <CalendarClock className="h-3.5 w-3.5" />
                            {formatDate(log.timestamp instanceof Timestamp ? log.timestamp.toDate() : new Date(log.timestamp))}
                            <span className="text-[10px] ml-1 opacity-50">
                              {(log.timestamp instanceof Timestamp ? log.timestamp.toDate() : new Date(log.timestamp)).toLocaleTimeString()}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="font-semibold">
                          <div className="flex items-center gap-2">
                            <UserCircle className="h-3.5 w-3.5 text-muted-foreground" />
                            {log.userName}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest ${
                            log.action === 'Create' ? 'bg-green-100 text-green-700' :
                            log.action === 'Update' ? 'bg-blue-100 text-blue-700' :
                            log.action === 'Delete' ? 'bg-red-100 text-red-700' :
                            'bg-orange-100 text-orange-700'
                          }`}>
                            {log.action}
                          </span>
                        </TableCell>
                        <TableCell className="font-medium text-muted-foreground">
                          {log.entityType}
                        </TableCell>
                        <TableCell className="max-w-[400px]">
                          <div className="flex flex-col gap-0.5">
                            <span className="truncate">{log.details}</span>
                            <span className="text-[9px] font-mono text-muted-foreground opacity-50">ID: {log.entityId}</span>
                          </div>
                        </TableCell>
                        {isGlobalAdmin && (
                          <TableCell className="text-right px-4">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-7 w-7 text-destructive"
                              onClick={() => { setSelectedIds([log.id]); setIsDeleteDialogOpen(true); }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                    {searchedLogs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={isGlobalAdmin ? 7 : 6} className="text-center py-20 text-muted-foreground italic">
                          No audit logs found matching your criteria.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Log Entries?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected logs will be moved to the Trash for 30 days. This action is restricted to the Global Administrator.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLogs} className="bg-destructive text-destructive-foreground">Delete Logs</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
