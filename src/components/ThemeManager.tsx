'use client';

import { useEffect } from 'react';
import { useUser } from '@/firebase';

const colorMap: Record<string, string> = {
  green: '145 52% 25%',
  blue: '221 83% 53%',
  purple: '262 83% 58%',
  orange: '24 95% 53%',
  rose: '346 84% 61%',
  slate: '215 25% 27%',
};

const fontMap: Record<string, string> = {
  inter: "'Inter', sans-serif",
  roboto: "'Roboto', sans-serif",
  montserrat: "'Montserrat', sans-serif",
  playfair: "'Playfair Display', serif",
  fira: "'Fira Code', monospace",
};

export function ThemeManager() {
  const { userData } = useUser();

  useEffect(() => {
    if (!userData?.appearance) return;

    const { font, color } = userData.appearance;
    const root = document.documentElement;

    if (font && fontMap[font]) {
      root.style.setProperty('--font-body', fontMap[font]);
      root.style.setProperty('--font-headline', fontMap[font]);
    }

    if (color && colorMap[color]) {
      const hsl = colorMap[color];
      root.style.setProperty('--primary', hsl);
      root.style.setProperty('--ring', hsl);
      root.style.setProperty('--sidebar-primary', hsl);
      
      // Update charts to reflect theme
      root.style.setProperty('--chart-1', hsl);
    }
  }, [userData]);

  return null;
}
