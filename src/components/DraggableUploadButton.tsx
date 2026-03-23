'use client';

import { Button } from '@/components/ui/button';
import { UploadCloud } from 'lucide-react';
import { useUser } from '@/firebase';

type DraggableUploadButtonProps = {
    setUploadOpen: (isOpen: boolean) => void;
};

export function DraggableUploadButton({ setUploadOpen }: DraggableUploadButtonProps) {
    const { userData } = useUser();

    if (userData?.role === 'Viewer') {
        return null;
    }

    return (
        <Button
            size="icon"
            className="h-10 w-10 fixed bottom-7 right-1 z-50 shadow-lg rounded-full hidden lg:flex items-center justify-center bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            onClick={() => setUploadOpen(true)}
        >
            <UploadCloud size={32} />
        </Button>
    );
}
