'use client';

import React, { useEffect, useState, useRef } from 'react';
import Uppy from '@uppy/core';
import Dashboard from '@uppy/dashboard';
import ProgressBar from '@uppy/progress-bar';
import ImageKitUppyPlugin from 'imagekit-uppy-plugin';

import '@uppy/core/dist/style.min.css';
import '@uppy/dashboard/dist/style.min.css';
import '@uppy/progress-bar/dist/style.min.css';

import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Copy, FileText } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

// IMPORTANT: You need to add these values to your .env file
// You can find them in your ImageKit dashboard: https://imagekit.io/dashboard/developer/api-keys
const NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;
const NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;

const UPLOAD_HISTORY_KEY = 'imagekit-upload-history';

// This function fetches authentication parameters from our server-side API route.
const authenticator = async () => {
  try {
    const response = await fetch('/api/imagekit-auth');

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Authentication request failed with status ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    const { signature, expire, token } = data;
    return { signature, expire, token };
  } catch (error: any) {
    console.error("Authentication request failed:", error);
    // This error will be displayed in the Uppy dashboard.
    throw new Error("Authentication request failed: " + error.message);
  }
};

type UploadHistoryItem = {
    name: string;
    url: string;
    type: string;
}

export default function UploadFilePage() {
  const uppyRef = useRef<Uppy | null>(null);
  const [uploadHistory, setUploadHistory] = useState<UploadHistoryItem[]>([]);
  const { toast } = useToast();

  // Load history from localStorage on mount
  useEffect(() => {
    try {
        const storedHistory = localStorage.getItem(UPLOAD_HISTORY_KEY);
        if (storedHistory) {
          setUploadHistory(JSON.parse(storedHistory));
        }
    } catch (error) {
        console.error("Failed to parse upload history from localStorage", error);
        localStorage.removeItem(UPLOAD_HISTORY_KEY);
    }
  }, []);

  useEffect(() => {
    // Avoid re-initializing Uppy on every render.
    if (uppyRef.current) return;

    if (!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT) {
        console.error("ImageKit public key or URL endpoint is not configured. Please check your .env.local file.");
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
        id: 'UppyDashboard',
        inline: true,
        target: '#uppy-dashboard-container',
        proudlyDisplayPoweredByUppy: false,
        note: 'Images and PDFs only, up to 50 MB',
        height: 470,
        metaFields : [
            {
                id: 'name', name: 'File name', placeholder: 'Enter the file name'
            },
            {
                id: 'folder', name: 'Folder path', placeholder: 'The destination path e.g. /website-assets'
            }
        ]
    })
    .use(ProgressBar, {
        target: Dashboard,
        hideAfterFinish: false,
      })
    .use(ImageKitUppyPlugin, {
        id: 'ImageKit',
        authenticator,
        publicKey: NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY,
        metaFields: [
            "useUniqueFileName",
            "tags",
            "folder",
            "isPrivateFile",
            "customCoordinates",
            "responseFields"
        ],
    });

    uppy.on('complete', (result) => {
        console.log('Upload complete!', result.successful);
        
        const newUploads: UploadHistoryItem[] = result.successful.map(file => ({
            name: file.name,
            url: file.uploadURL,
            type: file.type || '',
        }));
        
        // Update history state and localStorage
        setUploadHistory(prevHistory => {
            const updatedHistory = [...newUploads, ...prevHistory].slice(0, 10);
            localStorage.setItem(UPLOAD_HISTORY_KEY, JSON.stringify(updatedHistory));
            return updatedHistory;
        });
    });

    uppyRef.current = uppy;

    // The cleanup function will run when the component unmounts.
    return () => {
      if (uppyRef.current) {
        uppyRef.current.close({ reason: 'unmount' });
        uppyRef.current = null;
      }
    };
  }, []); // The empty dependency array ensures this runs only once.

  const handleCopy = (url: string) => {
    navigator.clipboard.writeText(url).then(() => {
        toast({
            title: 'Link Copied!',
            description: 'The file URL has been copied to your clipboard.',
        });
    }).catch(err => {
        console.error('Failed to copy text: ', err);
        toast({
            variant: 'destructive',
            title: 'Copy Failed',
            description: 'Could not copy the link to the clipboard.',
        });
    });
  };


  return (
    <>
      <PageHeader
        title="Upload File"
        description="Upload and process your financial documents."
      />
      <Card>
        <CardHeader>
          <CardTitle>File Upload</CardTitle>
        </CardHeader>
        <CardContent>
            {!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ? (
                 <div className="p-6 text-center bg-destructive/10 rounded-lg">
                    <p className="font-medium text-destructive">
                        ImageKit is not configured.
                    </p>
                    <p className="mt-2 text-muted-foreground">
                        Please add your ImageKit Public Key and URL Endpoint to your <code>.env</code> file to enable uploads.
                    </p>
                </div>
            ) : (
                <div id="uppy-dashboard-container" />
            )}
        </CardContent>
      </Card>
      
      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Upload History</CardTitle>
          <CardDescription>Your 10 most recent uploads.</CardDescription>
        </CardHeader>
        <CardContent>
          {uploadHistory.length > 0 ? (
            <ul className="space-y-4">
              {uploadHistory.map((file, index) => (
                <li key={index} className="flex items-center justify-between gap-4 p-3 border rounded-lg bg-card">
                  <div className="flex items-center gap-4 min-w-0">
                    {file.type && file.type.startsWith('image/') ? (
                      <img src={file.url} alt={file.name} className="w-12 h-12 object-cover rounded-md bg-muted" />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-md bg-muted flex-shrink-0">
                        <FileText className="h-6 w-6 text-muted-foreground" />
                      </div>
                    )}
                    <span className="font-medium truncate">{file.name}</span>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Input readOnly value={file.url} className="hidden lg:block w-72" />
                    <Button variant="outline" size="icon" onClick={() => handleCopy(file.url)}>
                      <Copy className="h-4 w-4" />
                      <span className="sr-only">Copy link</span>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">
                No uploads yet. Your recent files will appear here.
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}
