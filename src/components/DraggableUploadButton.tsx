'use client';

import { useState, useRef, useEffect, MouseEvent as ReactMouseEvent } from 'react';
import { Button } from '@/components/ui/button';
import { UploadCloud } from 'lucide-react';
import { useUser } from '@/firebase';

type DraggableUploadButtonProps = {
    setUploadOpen: (isOpen: boolean) => void;
};

export function DraggableUploadButton({ setUploadOpen }: DraggableUploadButtonProps) {
    const { userData } = useUser();
    
    const btnRef = useRef<HTMLButtonElement>(null);
    const [position, setPosition] = useState<{ x: number, y: number } | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const dragStartOffset = useRef({ x: 0, y: 0 });
    const wasDragged = useRef(false);

    useEffect(() => {
        if (btnRef.current && position === null) {
            const screenPadding = 20;
            const initialX = screenPadding; // Left side
            const initialY = window.innerHeight - btnRef.current.offsetHeight - screenPadding; // Bottom
            setPosition({ x: initialX, y: initialY });
        }
    }, [position]);


    const onDragStart = (e: ReactMouseEvent<HTMLButtonElement>) => {
        if (btnRef.current) {
            setIsDragging(true);
            wasDragged.current = false;
            const rect = btnRef.current.getBoundingClientRect();
            dragStartOffset.current = {
                x: e.clientX - rect.left,
                y: e.clientY - rect.top,
            };
        }
    };

    useEffect(() => {
        const onDragging = (e: MouseEvent) => {
            if (!isDragging) return;
            if (!wasDragged.current) wasDragged.current = true;
            let newX = e.clientX - dragStartOffset.current.x;
            let newY = e.clientY - dragStartOffset.current.y;
            
            if (btnRef.current) {
                const { offsetWidth, offsetHeight } = btnRef.current;
                newX = Math.max(0, Math.min(newX, window.innerWidth - offsetWidth));
                newY = Math.max(0, Math.min(newY, window.innerHeight - offsetHeight));
            }
            setPosition({ x: newX, y: newY });
        };

        const onDragEnd = () => setIsDragging(false);

        if (isDragging) {
            window.addEventListener('mousemove', onDragging);
            window.addEventListener('mouseup', onDragEnd);
        }

        return () => {
            window.removeEventListener('mousemove', onDragging);
            window.removeEventListener('mouseup', onDragEnd);
        };
    }, [isDragging]);

    if (userData?.role === 'Viewer') {
        return null;
    }

    return (
        <Button
            ref={btnRef}
            size="icon"
            className="h-8 w-8 fixed z-50 shadow-lg rounded-full hidden lg:flex items-center justify-center bg-background border text-foreground hover:bg-accent"
            style={position ? { left: `${position.x}px`, top: `${position.y}px`, cursor: isDragging ? 'grabbing' : 'pointer' } : { opacity: 0 }}
            onMouseDown={onDragStart}
            onClick={() => {
                if (!wasDragged.current) {
                    setUploadOpen(true);
                }
            }}
        >
            <UploadCloud size={16} />
        </Button>
    );
}
