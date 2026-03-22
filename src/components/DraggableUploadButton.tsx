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
            className="h-8 w-8 fixed top-[15px] right-[10px] z-50 shadow-lg rounded-full hidden lg:flex items-center justify-center bg-sidebar border text-white hover:text-black hover:bg-[#939ca8] transition-colors"
            onClick={() => setUploadOpen(true)}
        >
            <UploadCloud size={16} />
        </Button>
    );
}
