'use client';

import React, { useState, useRef, forwardRef, useImperativeHandle } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ExternalLink, ZoomIn, ZoomOut, RotateCcw, Trash2 } from 'lucide-react';

export type ProofViewerHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  reset: () => void;
};

interface ProofViewerProps {
  url: string;
}

export const ProofViewer = forwardRef<ProofViewerHandle, ProofViewerProps>(({ url }, ref) => {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [startPos, setStartPos] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  const isPdf = url.toLowerCase().includes('.pdf');

  useImperativeHandle(ref, () => ({
    zoomIn: () => setScale((s) => Math.min(s + 0.2, 5)),
    zoomOut: () => setScale((s) => Math.max(s - 0.2, 0.5)),
    reset: () => {
      setScale(1);
      setOffset({ x: 0, y: 0 });
    },
  }));

  const handleWheel = (e: React.WheelEvent) => {
    if (isPdf) return;
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setScale((prev) => Math.min(Math.max(prev + delta, 0.5), 5));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isPdf) return;
    setIsDragging(true);
    setStartPos({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || isPdf) return;
    setOffset({ x: e.clientX - startPos.x, y: e.clientY - startPos.y });
  };

  const handleMouseUp = () => setIsDragging(false);

  if (isPdf) {
    const viewerUrl = `https://docs.google.com/viewer?url=${encodeURIComponent(url)}&embedded=true`;
    return (
      <div className="w-full h-full bg-muted">
        <iframe src={viewerUrl} className="w-full h-full border-none" title="Proof PDF" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-hidden flex items-center justify-center cursor-move select-none relative bg-muted"
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      <div
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transition: isDragging ? 'none' : 'transform 0.1s ease-out',
        }}
        className="flex items-center justify-center w-full h-full"
      >
        <img src={url} alt="Proof" className="max-w-full max-h-full object-contain pointer-events-none" draggable={false} />
      </div>
    </div>
  );
});

ProofViewer.displayName = 'ProofViewer';

interface ProofViewerDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  url?: string;
  title?: string;
  onDelete?: () => void;
}

export function ProofViewerDialog({ isOpen, onOpenChange, url, title = "View Proof", onDelete }: ProofViewerDialogProps) {
  const viewerRef = useRef<ProofViewerHandle>(null);
  if (!url) return null;

  const isPdf = url.toLowerCase().includes('.pdf');

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] max-h-[95vh] w-full h-[95vh] p-0 flex flex-col z-[100]">
        <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-semibold">{title}</DialogTitle>
        </DialogHeader>
        <div className="flex-1 overflow-hidden bg-muted">
          <ProofViewer ref={viewerRef} url={url} />
        </div>
        <div className="p-4 border-t flex justify-between items-center bg-background">
          <div className="flex items-center gap-2">
            {onDelete && (
              <Button 
                variant="ghost" 
                size="icon" 
                className="text-destructive h-9 w-9 hover:bg-destructive/10" 
                onClick={() => {
                  if (window.confirm("Are you sure you want to remove this proof attachment?")) {
                    onDelete();
                  }
                }}
              >
                <Trash2 className="h-5 w-5" />
                <span className="sr-only">Remove Proof</span>
              </Button>
            )}
            {!isPdf && (
              <div className="flex items-center gap-1 border-l pl-2 ml-1">
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => viewerRef.current?.zoomIn()}>
                  <ZoomIn className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => viewerRef.current?.zoomOut()}>
                  <ZoomOut className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => viewerRef.current?.reset()}>
                  <RotateCcw className="h-5 w-5" />
                </Button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.open(url, '_blank')}>
              <ExternalLink className="mr-2 h-4 w-4" /> New Tab
            </Button>
            <Button size="sm" onClick={() => onOpenChange(false)}>Close</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
