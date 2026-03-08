'use client';

import React, { useEffect, useState, useRef } from 'react';
import Uppy, { UppyFile } from '@uppy/core';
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
import { Copy, Eye, ShieldAlert } from 'lucide-react';
import { ProofViewerDialog } from '@/components/proof-viewer';

const NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;

interface UploadedFile {
  id: string;
  fileName?: string;
  uploadedFileName?: string;
  fileUrl: string;
  thumbnailUrl: string;
  uploadedAt: Timestamp;
}

export default function UploadFilePopup() {
  const { userData } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [copyFailedFor, setCopyFailedFor] = useState<string | null>(null);
  const uppyRef = useRef<Uppy | null>(null);
  const [viewingFile, setViewingFile] = useState<UploadedFile | null>(null);

  const userRole = userData?.role;
  const canUpload = userRole === 'Contributor' || userRole === 'Admin' || userRole === 'Global Admin';

  const uploadHistoryQuery = useMemoFirebase(() => {
    if (!firestore || !userData?.organizationId || !canUpload) return null;
    return query(
      collection(firestore, `organizations/${userData.organizationId}/upload_history`),
      orderBy('uploadedAt', 'desc'),
      limit(10)
    );
  }, [firestore, userData?.organizationId, canUpload]);

  const { data: uploadHistory, isLoading: historyLoading } = useCollection<UploadedFile>(uploadHistoryQuery);

  useEffect(() => {
    if (!canUpload) return;
    if (uppyRef.current) return;

    if (!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY) {
        console.error("ImageKit public key is not configured. Please check your .env file.");
        return;
    }

    const uppy = new Uppy({
      debug: true,
      autoProceed: false,
      restrictions: {
        maxFileSize: 50000000, // 50 MB
        allowedFileTypes: ['image/*', 'application/pdf'],
      },
    })
      .use(Dashboard, {
        inline: true,
        target: '#uppyDashboardPopup',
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
        publicKey: NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
        metaFields: ['name', 'folder'],
      });

      uppy.on('complete', (result) => {
        if (firestore && userData?.organizationId && result.successful.length > 0) {
          const historyCollection = collection(firestore, `organizations/${userData.organizationId}/upload_history`);
          result.successful.forEach((file: UppyFile<any, any>) => {
            const fileData = {
              fileName: file.name,
              uploadedFileName: file.response?.body?.name ?? file.name,
              fileUrl: file.uploadURL ?? '',
              thumbnailUrl: file.response?.body?.thumbnailUrl ?? '',
              uploadedAt: Timestamp.now(),
            };
            addDoc(historyCollection, fileData);
          });
        }
      });
  
      uppy.on('upload-error', (file, error, response) => {
          console.error('Upload error:', { file, error, response });
          toast({
              title: 'Upload Failed',
              description: `File ${file?.name} could not be uploaded. ${error.message}` ,
              variant: 'destructive',
          });
      });

    uppyRef.current = uppy;

    return () => {
      uppy.destroy();
      uppyRef.current = null;
    };
  }, [firestore, userData, toast, canUpload]);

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
  
  const handleView = (file: UploadedFile) => {
    setViewingFile(file);
  };

  if (!canUpload) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4">
        <ShieldAlert className="h-16 w-16 text-destructive opacity-50" />
        <h2 className="text-xl font-bold">Access Denied</h2>
        <p className="text-muted-foreground text-center max-w-xs">
          You do not have permission to upload or view files.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-8 p-4">
        <div id="uppyDashboardPopup"></div>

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
                      <TableCell className="text-right space-x-2">
                        <Button variant="outline" size="sm" onClick={() => handleView(file)}>
                          <Eye className="mr-2 h-4 w-4" /> View
                        </Button>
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

      {viewingFile && (
        <ProofViewerDialog
          isOpen={!!viewingFile}
          onOpenChange={() => setViewingFile(null)}
          url={viewingFile.fileUrl}
          title={viewingFile.uploadedFileName || viewingFile.fileName}
        />
      )}
    </>
  );
}
