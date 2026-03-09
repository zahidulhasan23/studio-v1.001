'use client';

import { useState } from 'react';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useUser, useFirestore } from '@/firebase';
import { collection, writeBatch, getDocs, doc } from 'firebase/firestore';
import { Download, Upload, Loader2, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useIsGlobalAdmin } from '@/firebase/auth/use-is-global-admin';

const collectionsToBackup = [
  'income',
  'expenses',
  'donations',
  'donors',
  'salary',
  'employees',
  'studentFees',
  'students',
  'bankTransactions',
  'bankAccounts',
  'liabilities',
  'liabilityPayments',
  'ledger',
  'categories',
];

export default function BackupRestorePage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [fileToRestore, setFileToRestore] = useState<File | null>(null);
  const isGlobalAdmin = useIsGlobalAdmin();

  const handleBackup = async () => {
    if (!firestore || !userData?.organizationId) {
      toast({ title: 'Error', description: 'Not authenticated or organization not found.', variant: 'destructive' });
      return;
    }

    setIsLoading(true);
    toast({ title: 'Starting Backup', description: 'This may take a moment.' });

    const backupData: Record<string, any[]> = {};
    try {
      for (const collectionName of collectionsToBackup) {
        const orgCollectionRef = collection(firestore, `organizations/${userData.organizationId}/${collectionName}`);
        const querySnapshot = await getDocs(orgCollectionRef);
        backupData[collectionName] = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      }

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup-${userData.organizationId}-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast({ title: 'Success', description: 'Backup downloaded successfully.' });
    } catch (error) {
      console.error('Backup failed:', error);
      toast({ title: 'Backup Failed', description: 'See console for details.', variant: 'destructive' });
    }

    setIsLoading(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFileToRestore(e.target.files[0]);
      setIsConfirming(true);
    }
  };

  const handleRestore = async () => {
    if (!fileToRestore || !firestore || !userData?.organizationId) {
      toast({ title: 'Error', description: 'No file selected or user/organization not available.', variant: 'destructive' });
      return;
    }

    setIsRestoring(true);
    toast({ title: 'Starting Restore', description: 'Do not navigate away from this page.', variant: 'destructive' });

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const backupData = JSON.parse(event.target?.result as string);
        const batch = writeBatch(firestore);

        for (const collectionName of collectionsToBackup) {
          const orgCollectionRef = collection(firestore, `organizations/${userData.organizationId}/${collectionName}`);
          const querySnapshot = await getDocs(orgCollectionRef);
          querySnapshot.forEach(doc => {
            batch.delete(doc.ref);
          });
        }

        for (const collectionName in backupData) {
          if (Object.prototype.hasOwnProperty.call(backupData, collectionName)) {
            const collectionData = backupData[collectionName];
            for (const item of collectionData) {
              const { id, ...data } = item;
              const docRef = doc(firestore, `organizations/${userData.organizationId}/${collectionName}`, id);
              batch.set(docRef, data);
            }
          }
        }
        
        await batch.commit();
        toast({ title: 'Success', description: 'Restore completed successfully!' });

      } catch (error) {
        console.error('Restore failed:', error);
        toast({ title: 'Restore Failed', description: 'Check the backup file format and console for details.', variant: 'destructive' });
      } finally {
        setIsRestoring(false);
        setIsConfirming(false);
        setFileToRestore(null);
      }
    };

    reader.readAsText(fileToRestore);
  };

  if (!isGlobalAdmin) {
    return (
      <PageHeader
        title="Access Denied"
        description="You do not have permission to view this page."
      />
    );
  }

  return (
    <>
      <PageHeader title="Backup & Restore" description="Download all your data for safekeeping or restore it from a backup file." />

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Create a Backup</CardTitle>
            <CardDescription>Download a JSON file containing all your financial data.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              This will download a single JSON file with all records from income, expenses, donations, bank accounts, and more.
              Keep this file in a safe place.
            </p>
            <Button onClick={handleBackup} disabled={isLoading}>
              {isLoading ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Please wait...</>
              ) : (
                <><Download className="mr-2 h-4 w-4" /> Download Backup</>
              )}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Restore from Backup</CardTitle>
            <CardDescription>Upload a JSON backup file to restore your data.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center p-4 mb-4 bg-destructive/10 border border-destructive/30 rounded-lg">
                <AlertTriangle className="h-6 w-6 mr-3 text-destructive" />
                <p className="text-sm text-destructive">
                  <strong>Warning:</strong> Restoring from a backup will first <strong>delete all existing data</strong> and replace it with the data from the file. This action cannot be undone.
                </p>
            </div>

            {!isConfirming ? (
              <Label htmlFor="restore-file-input" className="w-full">
                  <Button asChild className="w-full cursor-pointer">
                    <span>
                      <Upload className="mr-2 h-4 w-4" />
                      Choose Backup File
                    </span>
                  </Button>
                  <Input id="restore-file-input" type="file" accept=".json" onChange={handleFileChange} className="hidden" />
              </Label>
            ) : (
              <div className="space-y-4">
                <p className="text-sm font-medium">
                  You are about to restore from: <span className="font-bold text-primary">{fileToRestore?.name}</span>
                </p>
                <p className="text-sm">Are you absolutely sure you want to proceed? All current data will be overwritten.</p>
                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => { setIsConfirming(false); setFileToRestore(null); }}>Cancel</Button>
                  <Button variant="destructive" onClick={handleRestore} disabled={isRestoring}>
                    {isRestoring ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Restoring...</>
                    ) : (
                      'Yes, Overwrite and Restore'
                    )}
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
