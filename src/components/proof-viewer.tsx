
'use client';

import React, { useState, useRef, forwardRef, useImperativeHandle } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ExternalLink, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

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
  const [initialPinch, setInitialPinch] = useState<{ distance: number; scale: number } | null>(null);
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

  const getDistance = (touches: React.TouchList) => {
    const [touch1, touch2] = [touches[0], touches[1]];
    return Math.sqrt(Math.pow(touch2.clientX - touch1.clientX, 2) + Math.pow(touch2.clientY - touch1.clientY, 2));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (isPdf) return;
    if (e.touches.length === 2) {
      e.preventDefault();
      setInitialPinch({ distance: getDistance(e.touches), scale });
      setIsDragging(false);
    } else if (e.touches.length === 1) {
      const touch = e.touches[0];
      setIsDragging(true);
      setStartPos({ x: touch.clientX - offset.x, y: touch.clientY - offset.y });
      setInitialPinch(null);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isPdf) return;
    if (e.touches.length === 2 && initialPinch) {
      e.preventDefault();
      const newDistance = getDistance(e.touches);
      const newScale = initialPinch.scale * (newDistance / initialPinch.distance);
      setScale(Math.min(Math.max(newScale, 0.5), 5));
    } else if (e.touches.length === 1 && isDragging) {
      e.preventDefault();
      const touch = e.touches[0];
      setOffset({ x: touch.clientX - startPos.x, y: touch.clientY - startPos.y });
    }
  };

  const handleTouchEnd = () => {
    if (isPdf) return;
    setIsDragging(false);
    setInitialPinch(null);
  };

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
      className={`w-full h-full overflow-hidden flex items-center justify-center select-none relative bg-muted ${!isPdf && (isDragging ? 'cursor-grabbing' : 'cursor-grab')}`}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      style={{ touchAction: 'none' }}
    >
      <div
        style={{
          transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
          transition: isDragging || initialPinch ? 'none' : 'transform 0.1s ease-out',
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
}

export function ProofViewerDialog({ isOpen, onOpenChange, url, title = "View Proof" }: ProofViewerDialogProps) {
  const viewerRef = useRef<ProofViewerHandle>(null);
  if (!url) return null;

  const isPdf = url.toLowerCase().includes('.pdf');

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[90vw] max-w-[90vw] h-[90vh] p-0 flex flex-col z-[100]">
        <DialogHeader className="p-4 border-b flex flex-row items-center justify-between">
          <DialogTitle className="text-sm font-semibold">{title}</DialogTitle>
          <DialogDescription className="sr-only">
            A dialog for viewing proof documents. You can zoom in, zoom out, and open the document in a new tab.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-hidden bg-muted touch-none">
          <ProofViewer ref={viewerRef} url={url} />
        </div>
        <div className="p-4 border-t flex justify-between items-center bg-background">
          <div className="flex items-center gap-2">
            {!isPdf && (
              <div className="flex items-center gap-1 pl-2 ml-1">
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
