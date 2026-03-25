'use client';

import { useState } from 'react';
import { useUser } from '@/firebase';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Cloud, LogIn } from 'lucide-react';
import { getFunctions, httpsCallable } from 'firebase/functions';

export function GoogleDriveBackupCard() {
  const { userData } = useUser();
  const { toast } = useToast();
  const [isConnecting, setIsConnecting] = useState(false);

  const handleConnect = async () => {
    if (!userData?.organizationId) {
      toast({ title: 'Error', description: 'Organization not found.', variant: 'destructive' });
      return;
    }
    setIsConnecting(true);
    toast({ title: 'Connecting to Google Drive', description: 'Please follow the prompts.' });

    const functions = getFunctions();
    const getGoogleDriveAuthUrl = httpsCallable(functions, 'getGoogleDriveAuthUrl');
    
    try {
        const res = await getGoogleDriveAuthUrl({ organizationId: userData.organizationId });
        const authUrl = (res.data as any).authUrl;
        window.location.href = authUrl;
    } catch (error) {
        console.error('Error getting auth URL:', error);
        toast({ title: 'Error', description: 'Could not connect to Google Drive.', variant: 'destructive' });
        setIsConnecting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
            <Cloud className="h-5 w-5 text-primary" />
            <CardTitle>Google Drive Backup</CardTitle>
        </div>
        <CardDescription>Automatically back up your data to Google Drive daily.</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          Connect your Google account to enable automatic daily backups. A backup of all your financial data will be created and uploaded to a folder in your Google Drive.
        </p>
        <Button onClick={handleConnect} disabled={isConnecting}>
          {isConnecting ? (
            <>Please wait...</>
          ) : (
            <><LogIn className="mr-2 h-4 w-4" /> Connect to Google Drive</>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}
