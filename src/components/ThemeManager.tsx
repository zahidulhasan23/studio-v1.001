'use client';

import { useEffect } from 'react';
import { useUser } from '@/firebase';

type Palette = {
  background: string;
  card: string;
  primary: string;
};

const colorPalettes: Record<string, Palette> = {
  green: {
    background: '145 23% 94%',
    card: '145 23% 98%',
    primary: '145 52% 25%',
  },
  blue: {
    background: '210 40% 96%',
    card: '210 40% 100%',
    primary: '221 83% 53%',
  },
  purple: {
    background: '262 30% 96%',
    card: '262 30% 100%',
    primary: '262 83% 58%',
  },
  orange: {
    background: '24 30% 96%',
    card: '24 30% 100%',
    primary: '24 95% 53%',
  },
  rose: {
    background: '346 30% 96%',
    card: '346 30% 100%',
    primary: '346 84% 61%',
  },
  slate: {
    background: '215 15% 95%',
    card: '215 15% 98%',
    primary: '215 25% 27%',
  },
  midnight: {
    background: '222 47% 11%',
    card: '222 47% 15%',
    primary: '217 91% 60%',
  },
};

const fontMap: Record<string, string> = {
  inter: "'Inter', sans-serif",
  roboto: "'Roboto', sans-serif",
  montserrat: "'Montserrat', sans-serif",
  playfair: "'Playfair Display', serif",
  fira: "'Fira Code', monospace",
  poppins: "'Poppins', sans-serif",
  nunito: "'Nunito', sans-serif",
  merriweather: "'Merriweather', serif",
  oswald: "'Oswald', sans-serif",
  lato: "'Lato', sans-serif",
};

export function ThemeManager() {
  const { userData } = useUser();

  useEffect(() => {
    if (!userData?.appearance) return;

    const { font, color } = userData.appearance;
    const root = document.documentElement;

    // Apply Fonts
    if (font && fontMap[font]) {
      root.style.setProperty('--font-body', fontMap[font]);
      root.style.setProperty('--font-headline', fontMap[font]);
    }

    // Apply 3-Color Palette
    if (color && colorPalettes[color]) {
      const palette = colorPalettes[color];
      
      // Global Background
      root.style.setProperty('--background', palette.background);
      
      // Surface Colors (Cards, Sidebar, Popovers)
      root.style.setProperty('--card', palette.card);
      root.style.setProperty('--popover', palette.card);
      root.style.setProperty('--sidebar-background', palette.card);
      
      // Brand/Action Colors
      root.style.setProperty('--primary', palette.primary);
      root.style.setProperty('--ring', palette.primary);
      root.style.setProperty('--sidebar-primary', palette.primary);
      
      // Update charts to reflect theme
      root.style.setProperty('--chart-1', palette.primary);

      // Handle dark mode variations if needed (simplified for now)
      if (color === 'midnight') {
        root.style.setProperty('--foreground', '210 40% 98%');
        root.style.setProperty('--card-foreground', '210 40% 98%');
        root.style.setProperty('--muted-foreground', '215 20% 65%');
        root.style.setProperty('--sidebar-foreground', '210 40% 98%');
        root.style.setProperty('--border', '217 32% 17%');
        root.style.setProperty('--input', '217 32% 17%');
      } else {
        root.style.setProperty('--foreground', '224 71% 4%');
        root.style.setProperty('--card-foreground', '224 71% 4%');
        root.style.setProperty('--muted-foreground', '145 15% 55%');
        root.style.setProperty('--sidebar-foreground', '224 71% 4%');
        root.style.setProperty('--border', '145 20% 80%');
        root.style.setProperty('--input', '145 20% 86%');
      }
    }
  }, [userData]);

  return null;
}
