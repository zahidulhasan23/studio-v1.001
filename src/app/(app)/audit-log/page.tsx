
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
  Search,
  Loader2,
  Trash2,
  ShieldCheck,
  Filter,
  UserCircle,
  CalendarClock,
  ExternalLink,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, Timestamp } from 'firebase/firestore';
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

const GLOBAL_ADMIN_EMAIL = 'zahidulhasan23@gmail.com';

export default function AuditLogPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('All');
  const [entityFilter, setEntityFilter] = useState('All');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [logToDelete, setLogToDelete] = useState<AuditLog | null>(null);

  const isGlobalAdmin = user?.email?.toLowerCase() === GLOBAL_ADMIN_EMAIL;
  const isAdmin = userData?.role === 'Admin' || isGlobalAdmin;

  const logsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId || !isAdmin) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/auditLogs`),
      orderBy('timestamp', 'desc')
    );
  }, [firestore, userData?.organizationId, isAdmin]);

  const { data: logs, isLoading: loading } = useCollection<AuditLog>(logsQuery);

  const filteredLogs = useMemo(() => {
    if (!logs) return [];
    let result = [...logs];

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(log => 
        log.userName.toLowerCase().includes(lower) || 
        log.details.toLowerCase().includes(lower) ||
        log.entityId.toLowerCase().includes(lower)
      );
    }

    if (actionFilter !== 'All') {
      result = result.filter(log => log.action === actionFilter);
    }

    if (entityFilter !== 'All') {
      result = result.filter(log => log.entityType === entityFilter);
    }

    return result;
  }, [logs, searchTerm, actionFilter, entityFilter]);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <ShieldCheck className="h-16 w-16 text-muted-foreground opacity-20" />
        <h2 className="text-xl font-bold">Unauthorized</h2>
        <p className="text-muted-foreground">Only administrators can access the Audit Log.</p>
      </div>
    );
  }

  const handleDeleteLog = async () => {
    if (!firestore || !logToDelete || !user || !userData?.organizationId) return;

    const path = `organizations/${userData.organizationId}/auditLogs/${logToDelete.id}`;
    
    try {
      await moveToTrash(
        firestore,
        path,
        'AuditLog',
        logToDelete,
        user.uid,
        userData.name || user.email || 'Admin'
      );
      toast({ title: 'Log moved to trash' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to delete log.' });
    } finally {
      setIsDeleteDialogOpen(false);
      setLogToDelete(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Audit Log"
        description="Chronological record of all system activities and modifications."
      />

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
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
                <div className="relative w-full md:w-[250px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input 
                    placeholder="Search logs..." 
                    className="pl-9 h-9 text-sm" 
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <Select value={actionFilter} onValueChange={setActionFilter}>
                  <SelectTrigger className="h-9 w-[120px] text-xs">
                    <Filter className="mr-2 h-3 w-3" />
                    <SelectValue placeholder="Action" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Actions</SelectItem>
                    <SelectItem value="Create">Create</SelectItem>
                    <SelectItem value="Update">Update</SelectItem>
                    <SelectItem value="Delete">Delete</SelectItem>
                    <SelectItem value="Restore">Restore</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={entityFilter} onValueChange={setEntityFilter}>
                  <SelectTrigger className="h-9 w-[140px] text-xs">
                    <SelectValue placeholder="Entity Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Entities</SelectItem>
                    <SelectItem value="Income">Income</SelectItem>
                    <SelectItem value="Expense">Expense</SelectItem>
                    <SelectItem value="Donor">Donor</SelectItem>
                    <SelectItem value="Student">Student</SelectItem>
                    <SelectItem value="BankTransaction">Bank Transaction</SelectItem>
                    <SelectItem value="Liability">Liability</SelectItem>
                    <SelectItem value="LiabilityPayment">Liability Payment</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
                      <TableHead className="w-[180px]">Timestamp</TableHead>
                      <TableHead className="w-[150px]">User</TableHead>
                      <TableHead className="w-[100px]">Action</TableHead>
                      <TableHead className="w-[120px]">Entity</TableHead>
                      <TableHead>Details</TableHead>
                      {isGlobalAdmin && <TableHead className="w-[50px] text-right px-4"></TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredLogs.map((log) => (
                      <TableRow key={log.id} className="group">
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
                              className="h-7 w-7 text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={() => { setLogToDelete(log); setIsDeleteDialogOpen(true); }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                    {filteredLogs.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={isGlobalAdmin ? 6 : 5} className="text-center py-20 text-muted-foreground italic">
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
            <AlertDialogTitle>Delete Log Entry?</AlertDialogTitle>
            <AlertDialogDescription>
              This log will be moved to the Trash for 30 days. This action is restricted to the Global Administrator.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLog} className="bg-destructive text-destructive-foreground">Delete Log</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
