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
  Trash2,
  RotateCcw,
  Loader2,
  ShieldAlert,
  Search,
  AlertTriangle,
  History,
  CalendarClock,
  UserCircle,
} from 'lucide-react';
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
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, Timestamp } from 'firebase/firestore';
import type { TrashItem } from '@/lib/types';
import { formatDate } from '@/lib/utils';
import { restoreFromTrash, permanentlyDelete } from '@/lib/trash-utils';
import { useToast } from '@/hooks/use-toast';

export default function TrashPage() {
  const { user, userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isErasing, setIsErasing] = useState(false);
  const [actioningId, setActioningId] = useState<string | null>(null);

  const isGlobalAdmin = userData?.role === 'Global Admin';

  const trashQuery = useMemoFirebase(() => {
    if (!firestore || !isGlobalAdmin) return null;
    return query(collection(firestore, 'trashItems'), orderBy('deletedAt', 'desc'));
  }, [firestore, isGlobalAdmin]);

  const { data: trashItems, isLoading: loading } = useCollection<TrashItem>(trashQuery);

  const filteredItems = useMemo(() => {
    if (!trashItems) return [];
    if (!searchTerm) return trashItems;
    const lower = searchTerm.toLowerCase();
    return trashItems.filter(i => 
      i.entityType.toLowerCase().includes(lower) || 
      i.deletedByUserName?.toLowerCase().includes(lower) ||
      (i.data.name || i.data.description || '').toLowerCase().includes(lower)
    );
  }, [trashItems, searchTerm]);

  if (userData === undefined) {
    return (
      <div className="flex justify-center items-center h-64">
        <Loader2 className="animate-spin h-8 w-8 text-primary" />
      </div>
    );
  }

  if (!isGlobalAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <ShieldAlert className="h-16 w-16 text-destructive opacity-50" />
        <h2 className="text-xl font-bold">Access Denied</h2>
        <p className="text-muted-foreground text-center max-w-xs">
          The Trash repository is highly restricted and only accessible to the Global Administrator.
        </p>
      </div>
    );
  }

  const handleSelectAll = (checked: boolean | 'indeterminate') => {
    if (checked === true) {
      setSelectedIds(filteredItems.map(i => i.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleRestore = async (ids: string[]) => {
    if (!firestore || ids.length === 0) return;
    setIsRestoring(true);
    const toRestore = trashItems?.filter(i => ids.includes(i.id)) || [];
    try {
      await Promise.all(toRestore.map(i => restoreFromTrash(firestore, i.id, i.originalPath, { ...i.data })));
      toast({ title: 'Items Restored', description: `${ids.length} item(s) have been moved back.` });
      setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
    } catch (err) {
      toast({ variant: 'destructive', title: 'Restore Failed' });
    } finally {
      setIsRestoring(false);
      setActioningId(null);
    }
  }

  const handlePermanentlyDelete = async (ids: string[]) => {
    if (!firestore || ids.length === 0) return;
    setIsErasing(true);
    try {
      await Promise.all(ids.map(id => permanentlyDelete(firestore, id)));
      toast({ title: 'Items Erased', description: `Selected item(s) have been permanently deleted.` });
      setSelectedIds(prev => prev.filter(id => !ids.includes(id)));
      setIsDeleteDialogOpen(false);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Erase Failed' });
    } finally {
      setIsErasing(false);
      setActioningId(null);
    }
  }

  const getItemDisplayName = (item: TrashItem) => {
    const d = item.data;
    return d.name || d.lenderName || d.donorName || d.accountName || d.studentId || d.description || item.id;
  };

  return (
    <>
      <PageHeader
        title="Trash Bin"
        description="Review and manage deleted data. Items are erased after 30 days."
      >
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-2 animate-in fade-in slide-in-from-right-4">
            <Button variant="outline" size="sm" onClick={() => handleRestore(selectedIds)} disabled={isRestoring}>
              {isRestoring && !actioningId ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RotateCcw className="h-4 w-4 mr-2" />}
              Restore ({selectedIds.length})
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setIsDeleteDialogOpen(true)} disabled={isErasing}>
              <Trash2 className="h-4 w-4 mr-2" />
              Erase ({selectedIds.length})
            </Button>
          </div>
        )}
      </PageHeader>

      <div className="space-y-6">
        <Card className="border-destructive/20 shadow-lg">
          <CardHeader className="pb-4">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <CardTitle className="text-lg flex items-center gap-2">
                  <History className="h-5 w-5 text-muted-foreground" />
                  Logical History
                </CardTitle>
                <CardDescription>A complete log of logically deleted system entities.</CardDescription>
              </div>
              <div className="relative w-full md:w-[300px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Search trash..." 
                  className="pl-9 h-9 text-sm" 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto border-t">
              {loading ? (
                <div className="flex justify-center py-20"><Loader2 className="animate-spin h-8 w-8 text-primary" /></div>
              ) : (
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableHead className="w-[50px] px-4">
                        <Checkbox 
                          checked={filteredItems.length > 0 && selectedIds.length === filteredItems.length}
                          onCheckedChange={handleSelectAll}
                        />
                      </TableHead>
                      <TableHead>Entity Type</TableHead>
                      <TableHead>Identifier</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Deleted By</TableHead>
                      <TableHead>Deleted At</TableHead>
                      <TableHead>Expires At</TableHead>
                      <TableHead className="text-right px-4">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="px-4">
                          <Checkbox 
                            checked={selectedIds.includes(item.id)}
                            onCheckedChange={(checked) => {
                              setSelectedIds(prev => checked === true ? [...prev, item.id] : prev.filter(id => id !== item.id));
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-widest text-black"
                            style={{ backgroundColor: 'hsl(145 20% 80%)' }}
                          >
                            {item.entityType}
                          </span>
                        </TableCell>
                        <TableCell className="font-semibold" style={{ whiteSpace: 'normal', wordWrap: 'break-word', maxWidth: '300px' }}>
                          {getItemDisplayName(item)}
                        </TableCell>
                        <TableCell>
                          {item.data.category || item.entityType}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <UserCircle className="h-3 w-3 text-muted-foreground" />
                            <span className="text-xs">{item.deletedByUserName}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <CalendarClock className="h-3 w-3" />
                            {formatDate(item.deletedAt instanceof Timestamp ? item.deletedAt.toDate() : new Date(item.deletedAt))}
                          </div>
                        </TableCell>
                        <TableCell className="text-destructive font-medium">
                          {formatDate(item.expiresAt instanceof Timestamp ? item.expiresAt.toDate() : new Date(item.expiresAt))}
                        </TableCell>
                        <TableCell className="text-right px-4">
                          <div className="flex justify-end gap-1">
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-primary" 
                              onClick={() => { setActioningId(item.id); handleRestore([item.id]); }}
                              disabled={isRestoring}
                            >
                              {isRestoring && actioningId === item.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                            </Button>
                            <Button 
                              variant="ghost" 
                              size="icon" 
                              className="h-8 w-8 text-destructive" 
                              onClick={() => {
                                setSelectedIds([item.id]);
                                setIsDeleteDialogOpen(true);
                              }}
                              disabled={isErasing}
                            >
                              {isErasing && selectedIds.includes(item.id) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                    {filteredItems.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-20 text-muted-foreground italic">
                          No items in the trash. Everything is in its right place.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center gap-2 p-4 bg-muted/50 rounded-lg border border-dashed text-xs text-muted-foreground">
          <AlertTriangle className="h-4 w-4 text-orange-500" />
          Restoring an item will place it back in its original organization and collection immediately. Erasing an item is irreversible.
        </div>
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="border-destructive/50">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-5 w-5" />
              Confirm Permanent Erasure
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are about to permanently delete {selectedIds.length} item(s). This bypasses the 30-day safety window. This action <strong>cannot be undone</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={() => handlePermanentlyDelete(selectedIds)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isErasing ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Permanently Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
