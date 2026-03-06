'use client';

import { PageHeader } from '@/components/page-header';
import React, { useEffect, useState } from 'react';
import Uppy from '@uppy/core';
import Dashboard from '@uppy/dashboard';
import ImageKitUppyPlugin from 'imagekit-uppy-plugin';
import '@uppy/core/css/style.min.css';
import '@uppy/dashboard/css/style.min.css';
import { useCollection, useUser, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, orderBy, limit, addDoc, Timestamp } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy } from 'lucide-react';

interface UploadedFile {
  id: string;
  fileName?: string; // Optional: original file name
  uploadedFileName?: string; // The renamed file name from ImageKit
  fileUrl: string;
  thumbnailUrl: string;
  uploadedAt: Timestamp;
}

export default function UploadFilePage() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [copyFailedFor, setCopyFailedFor] = useState<string | null>(null);

  const uploadHistoryQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/upload_history`),
      orderBy('uploadedAt', 'desc'),
      limit(10)
    );
  }, [firestore, userData?.organizationId]);

  const { data: uploadHistory, isLoading: historyLoading } = useCollection<UploadedFile>(uploadHistoryQuery);

  useEffect(() => {
    const uppy = new Uppy({
        autoProceed: false,
        restrictions: {
            allowedFileTypes: ['image/*', 'application/pdf', 'application/x-pdf', 'application/acrobat', 'applications/vnd.pdf', 'text/pdf', 'text/x-pdf'],
        },
    })
      .use(Dashboard, {
        inline: true,
        target: '#uppyDashboard',
        proudlyDisplayPoweredByUppy: false,
        metaFields: [
          { id: 'name', name: 'File name', placeholder: 'Enter the file name' },
          {
            id: 'folder',
            name: 'Folder path',
            placeholder: 'The destination path e.g. /website-assets',
          },
        ],
      })
      .use(ImageKitUppyPlugin, {
        id: 'ImageKit',
        authenticationEndpoint: '/api/imagekit-auth',
        publicKey: 'public_fCwdh24Q+3XsC//9vKRZqGnuYJY=',
        metaFields: [
          'useUniqueFileName',
          'tags',
          'folder',
          'isPrivateFile',
          'customCoordinates',
          'responseFields',
        ],
      });

    uppy.on('complete', (result) => {
      if (firestore && userData?.organizationId && result.successful && result.successful.length > 0) {
        const historyCollection = collection(firestore, `organizations/${userData.organizationId}/upload_history`);
        result.successful.forEach(file => {
          const fileData = {
            fileName: file.name,
            uploadedFileName: file.response?.body?.name,
            fileUrl: file.uploadURL,
            uploadedAt: Timestamp.now(),
            thumbnailUrl: file.response?.body?.thumbnailUrl
          };
          addDoc(historyCollection, fileData);
        });
      }
    });

    uppy.on('upload-error', (file, error, response) => {
        console.error('Upload error:', { file, error, response });
        toast({
            title: 'Upload Failed',
            description: `File ${file?.name} could not be uploaded. ${error.message}`,
            variant: 'destructive',
        });
    });

    return () => {
      uppy.destroy();
    };
  }, [firestore, userData, toast]);

  const handleCopy = async (url: string, id: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copied to clipboard!' });
      setCopyFailedFor(null);
    } catch (error) {
      const textArea = document.createElement("textarea");
      textArea.value = url;
      textArea.style.position = "fixed";
      textArea.style.left = "-9999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        const successful = document.execCommand('copy');
        if (successful) {
            toast({ title: 'Link copied to clipboard!' });
            setCopyFailedFor(null);
        } else {
            setCopyFailedFor(id);
            toast({
                title: 'Failed to copy link',
                description: 'You can manually copy the link from the input field.',
                variant: 'destructive',
            });
        }
      } catch (err) {
        setCopyFailedFor(id);
        toast({
            title: 'Failed to copy link',
            description: 'You can manually copy the link from the input field.',
            variant: 'destructive',
        });
      }
      document.body.removeChild(textArea);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader title="Upload File" description="Upload files to your ImageKit media library." />
      
      <div id="uppyDashboard"></div>

      <Card>
        <CardHeader>
          <CardTitle>Upload History</CardTitle>
        </CardHeader>
        <CardContent>
          {historyLoading ? (
            <p>Loading history...</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File Name</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {uploadHistory?.map((file) => (
                  <TableRow key={file.id}>
                    <TableCell>{file.uploadedFileName || file.fileName}</TableCell>
                    <TableCell className="text-right">
                      {copyFailedFor === file.id ? (
                        <Input
                          type="text"
                          value={file.fileUrl}
                          readOnly
                          className="w-full bg-secondary text-secondary-foreground p-2 rounded"
                        />
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => handleCopy(file.fileUrl, file.id)}>
                          <Copy className="mr-2 h-4 w-4" /> Copy Link
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
