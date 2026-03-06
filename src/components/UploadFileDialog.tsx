'use client';

import React from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import UploadFilePopup from '@/components/UploadFilePopup';

interface UploadFileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UploadFileDialog({ open, onOpenChange }: UploadFileDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Upload File</DialogTitle>
          <DialogDescription>
            Upload files to your ImageKit media library.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-grow overflow-auto">
          <UploadFilePopup />
        </div>
      </DialogContent>
    </Dialog>
  );
}
