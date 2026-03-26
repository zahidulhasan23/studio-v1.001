'use client';

import { useState, useMemo, useRef } from 'react';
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
  Filter,
  Search,
  RotateCcw,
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
import { ScrollButtons } from '@/components/ScrollButtons';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const actionTypes = ['All', 'Create', 'Update', 'Delete', 'Login', 'Logout'];
const entityTypes = ['All', 'Income', 'Expense', 'Student', 'Student Fee', 'Monthly Donor', 'Monthly Salary', 'Liability', 'Liability Payment', 'Bank Account', 'User'];

export default function AuditLogPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollableRef = useRef<HTMLDivElement>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [actionFilter, setActionFilter] = useState('All');
  const [entityFilter, setEntityFilter] = useState('All');
  const [userFilter, setUserFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const isGlobalAdmin = userData?.role === 'Global Admin';

  const logsQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId || !isGlobalAdmin) return null;
    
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

  }, [firestore, userData?.organizationId, isGlobalAdmin, actionFilter, entityFilter, userFilter]);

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

  const handleResetFilters = () => {
      setSearchTerm('');
      setActionFilter('All');
      setEntityFilter('All');
      setUserFilter('All');
  };

  if (!isGlobalAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <ShieldCheck className="h-16 w-16 text-muted-foreground opacity-20" />
        <h2 className="text-xl font-bold">Unauthorized</h2>
        <p className="text-muted-foreground">Only the Global Administrator can access the Audit Log.</p>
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
          { ...log, name: log.details },
          user.uid,
          userData.name || user.email || 'Global Admin'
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
    <div className="flex flex-col h-[calc(93dvh-0px)] gap-4 w-full min-w-0">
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

      <Card className="flex flex-col flex-1 w-full max-w-full overflow-hidden">
        <div className="sticky top-0 z-20 bg-background">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                    <History className="h-5 w-5 text-primary" />
                    System Activity
                    </CardTitle>
                    <CardDescription>Track who changed what and when.</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                    <div className="relative w-full md:w-[300px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="Search details, entity ID..." className="pl-9 h-9 text-sm" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                    </div>
                    <Button variant="outline" onClick={() => setShowFilters(!showFilters)}>
                        <Filter className="mr-2 h-4 w-4" />
                        Filter
                    </Button>
                </div>
            </div>
            <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showFilters ? 'max-h-40 opacity-100' : 'max-h-0 opacity-0'}`}>
                <div className="flex flex-wrap items-end gap-2 pt-4">
                    <div className="grid gap-2 w-full sm:grid-cols-2 md:grid-cols-3 lg:w-auto lg:flex lg:items-center">
                        <div className="flex-grow min-w-[150px]">
                            <label className='text-sm font-medium'>Action Type</label>
                            <Select value={actionFilter} onValueChange={setActionFilter}>
                                <SelectTrigger><SelectValue placeholder="Action" /></SelectTrigger>
                                <SelectContent>
                                    {actionTypes.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex-grow min-w-[150px]">
                            <label className='text-sm font-medium'>Entity Type</label>
                            <Select value={entityFilter} onValueChange={setEntityFilter}>
                                <SelectTrigger><SelectValue placeholder="Entity" /></SelectTrigger>
                                <SelectContent>
                                    {entityTypes.map(type => <SelectItem key={type} value={type}>{type}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex-grow min-w-[150px]">
                            <label className='text-sm font-medium'>User</label>
                            <Select value={userFilter} onValueChange={setUserFilter}>
                                <SelectTrigger><SelectValue placeholder="User" /></SelectTrigger>
                                <SelectContent>
                                    {uniqueUsers.map(user => <SelectItem key={user} value={user}>{user}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <Button variant="ghost" onClick={handleResetFilters} className="h-9">
                        <RotateCcw className="mr-2 h-4 w-4" />
                        Reset
                    </Button>
                </div>
            </div>
          </CardHeader>
        </div>
        <CardContent className="flex-1 p-0 overflow-hidden relative">
          <div ref={scrollableRef} className="overflow-auto w-full h-full border-t">
            {loading ? (
              <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
            ) : (
              <Table className="text-xs">
                <TableHeader className="sticky top-0 z-10 bg-background shadow-sm">
                  <TableRow className="bg-muted/30">
                    <TableHead className="w-[50px] px-4 bg-background">
                      <Checkbox 
                        checked={searchedLogs.length > 0 && selectedIds.length === searchedLogs.length}
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead className="w-[180px] bg-background">Timestamp</TableHead>
                    <TableHead className="w-[150px] bg-background">User</TableHead>
                    <TableHead className="w-[100px] bg-background">Action</TableHead>
                    <TableHead className="w-[120px] bg-background">Entity</TableHead>
                    <TableHead className="bg-background">Details</TableHead>
                    <TableHead className="w-[50px] text-right px-4 bg-background"></TableHead>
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
                    </TableRow>
                  ))}
                  {searchedLogs.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-20 text-muted-foreground italic">
                        No audit logs found matching your criteria.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            )}
          </div>
          <ScrollButtons scrollableRef={scrollableRef} />
        </CardContent>
      </Card>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Log Entries?</AlertDialogTitle>
            <AlertDialogDescription>
              The selected logs will be moved to the Trash. This action can be reversed within 30 days from the Trash page.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteLogs} className="bg-destructive text-destructive-foreground">Delete Logs</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
