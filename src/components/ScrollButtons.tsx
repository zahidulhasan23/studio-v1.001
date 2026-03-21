'use client';

import { useEffect, useState, RefObject } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';

import { Button } from '@/components/ui/button';

interface ScrollButtonsProps {
  scrollableRef: RefObject<HTMLElement>;
}

export const ScrollButtons = ({ scrollableRef }: ScrollButtonsProps) => {
  const [showUp, setShowUp] = useState(false);
  const [showDown, setShowDown] = useState(false);

  const handleScroll = () => {
    const element = scrollableRef.current;
    if (element) {
      const { scrollTop, scrollHeight, clientHeight } = element;
      setShowUp(scrollTop > 200);
      const isAtBottom = scrollHeight - scrollTop - clientHeight < 1;
      setShowDown(!isAtBottom);
    }
  };

  useEffect(() => {
    const element = scrollableRef.current;
    if (element) {
      // Initial check
      handleScroll();
      element.addEventListener('scroll', handleScroll, { passive: true });
      return () => {
        element.removeEventListener('scroll', handleScroll);
      };
    }
  }, [scrollableRef]);

  const scrollToTop = () => {
    scrollableRef.current?.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  const scrollToBottom = () => {
    scrollableRef.current?.scrollTo({
      top: scrollableRef.current.scrollHeight,
      behavior: 'smooth',
    });
  };

  if (!showUp && !showDown) {
    return null;
  }

  return (
    <div className="absolute bottom-4 right-4 z-10 flex flex-col gap-2">
      {showDown && (
        <Button
          variant="outline"
          size="icon"
          className="bg-background"
          onClick={scrollToBottom}
        >
          <ArrowDown className="h-4 w-4" />
        </Button>
      )}
      {showUp && (
        <Button
          variant="outline"
          size="icon"
          className="bg-background"
          onClick={scrollToTop}
        >
          <ArrowUp className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
};