'use client';

import React, { useEffect } from 'react';
import Uppy from '@uppy/core';
import Dashboard from '@uppy/dashboard';
import ProgressBar from '@uppy/progress-bar';
import ImageKitUppyPlugin from 'imagekit-uppy-plugin';

import '@uppy/core/dist/style.min.css';
import '@uppy/dashboard/dist/style.min.css';
import '@uppy/progress-bar/dist/style.min.css';

import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

// IMPORTANT: You need to add these values to your .env.local file
// You can find them in your ImageKit dashboard: https://imagekit.io/dashboard/developer/api-keys
const NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY;
const NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT;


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
  } catch (error) {
    console.error("Authentication request failed:", error);
    // This error will be displayed in the Uppy dashboard.
    throw error;
  }
};


export default function UploadFilePage() {
  // We use a ref to memoize the Uppy instance.
  const uppyRef = React.useRef<Uppy | null>(null);

  useEffect(() => {
    // Avoid re-initializing Uppy on every render.
    if (uppyRef.current) return;

    if (!NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY || !NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT) {
        console.error("ImageKit public key or URL endpoint is not configured. Please check your .env.local file.");
        return;
    }

    uppyRef.current = new Uppy({
      debug: true,
      autoProceed: false,
      restrictions: {
        maxFileSize: 50000000, // 50 MB
        allowedFileTypes: ['image/*'],
      },
    })
    .use(Dashboard, {
        inline: true,
        target: '#uppy-dashboard-container',
        proudlyDisplayPoweredByUppy: false,
        note: 'Images only, up to 50 MB',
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
        target: '#uppy-progress-bar-container',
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
        // The `urlEndpoint` is automatically derived from the publicKey.
    });

    uppyRef.current.on('complete', (result) => {
        console.log('Upload complete!', result.successful);
    });

    // The cleanup function will run when the component unmounts.
    return () => {
      if (uppyRef.current) {
        uppyRef.current.close({ reason: 'unmount' });
        uppyRef.current = null;
      }
    };
  }, []); // The empty dependency array ensures this runs only once.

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
                        Please add your ImageKit Public Key and URL Endpoint to your <code>.env.local</code> file to enable uploads.
                    </p>
                </div>
            ) : (
                <div>
                  <div id="uppy-progress-bar-container" className="pb-4" />
                  <div id="uppy-dashboard-container" />
                </div>
            )}
        </CardContent>
      </Card>
    </>
  );
}
