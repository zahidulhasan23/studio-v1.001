'use client';

import { useEffect } from 'react';
import { useUser } from '@/firebase';

type Palette = {
  background: string;
  card: string;
  primary: string;
  primaryForeground: string;
};

const colorPalettes: Record<string, Palette> = {
  green: { background: '145 23% 94%', card: '0 0% 100%', primary: '145 52% 25%', primaryForeground: '145 25% 95%' },
  blue: { background: '210 40% 96%', card: '0 0% 100%', primary: '221 83% 53%', primaryForeground: '210 40% 98%' },
  purple: { background: '262 30% 96%', card: '0 0% 100%', primary: '262 83% 58%', primaryForeground: '262 30% 98%' },
  orange: { background: '24 30% 96%', card: '0 0% 100%', primary: '24 95% 53%', primaryForeground: '24 30% 98%' },
  rose: { background: '346 30% 96%', card: '0 0% 100%', primary: '346 84% 61%', primaryForeground: '346 30% 98%' },
  slate: { background: '215 15% 95%', card: '0 0% 100%', primary: '215 25% 27%', primaryForeground: '215 15% 95%' },
  midnight: { background: '222 47% 11%', card: '222 47% 15%', primary: '217 91% 60%', primaryForeground: '222 47% 98%' },
  'forest-deep': { background: '160 30% 8%', card: '160 30% 12%', primary: '160 60% 30%', primaryForeground: '160 30% 95%' },
  'oceania': { background: '195 30% 10%', card: '195 30% 14%', primary: '195 80% 40%', primaryForeground: '195 30% 98%' },
  'nordic': { background: '210 20% 96%', card: '0 0% 100%', primary: '210 40% 40%', primaryForeground: '210 20% 98%' },
  'crimson': { background: '0 10% 10%', card: '0 10% 14%', primary: '0 70% 45%', primaryForeground: '0 10% 95%' },
  'earth': { background: '30 20% 94%', card: '0 0% 100%', primary: '30 40% 30%', primaryForeground: '30 20% 95%' },
  'lavender': { background: '270 20% 96%', card: '0 0% 100%', primary: '270 40% 55%', primaryForeground: '270 20% 98%' },
  'sage': { background: '120 15% 95%', card: '0 0% 100%', primary: '120 25% 35%', primaryForeground: '120 15% 95%' },
  'solar': { background: '45 30% 96%', card: '0 0% 100%', primary: '45 80% 45%', primaryForeground: '45 30% 98%' },
  'cyber': { background: '230 40% 6%', card: '230 40% 10%', primary: '180 100% 45%', primaryForeground: '230 40% 98%' },
  'coffee': { background: '20 25% 12%', card: '20 25% 16%', primary: '20 40% 40%', primaryForeground: '20 25% 95%' },
  'ghost': { background: '0 0% 98%', card: '0 0% 100%', primary: '0 0% 15%', primaryForeground: '0 0% 100%' },
  'royal': { background: '220 40% 10%', card: '220 40% 14%', primary: '45 70% 50%', primaryForeground: '220 40% 10%' },
  'indigo': { background: '240 20% 96%', card: '0 0% 100%', primary: '240 60% 50%', primaryForeground: '240 20% 98%' },
  'apple-light': { background: '0 0% 98%', card: '0 0% 100%', primary: '0 0% 0%', primaryForeground: '0 0% 100%' },
  'apple-dark': { background: '0 0% 5%', card: '0 0% 10%', primary: '0 0% 95%', primaryForeground: '0 0% 5%' },
  'windows-light': { background: '210 20% 98%', card: '0 0% 100%', primary: '210 100% 40%', primaryForeground: '0 0% 100%' },
  'windows-dark': { background: '210 20% 10%', card: '210 20% 15%', primary: '210 100% 60%', primaryForeground: '0 0% 5%' },
  'pixel-light': { background: '30 20% 98%', card: '0 0% 100%', primary: '12 80% 50%', primaryForeground: '0 0% 100%' },
  'pixel-dark': { background: '30 10% 10%', card: '30 10% 15%', primary: '12 80% 70%', primaryForeground: '0 0% 5%' },
  'material-deep': { background: '260 20% 8%', card: '260 20% 12%', primary: '260 80% 60%', primaryForeground: '0 0% 100%' },
  'titanium': { background: '0 0% 15%', card: '0 0% 20%', primary: '0 0% 85%', primaryForeground: '0 0% 10%' },
  'midnight-oled': { background: '0 0% 0%', card: '0 0% 4%', primary: '217 91% 60%', primaryForeground: '0 0% 100%' },
  'nordic-night': { background: '220 20% 12%', card: '220 20% 16%', primary: '190 60% 50%', primaryForeground: '0 0% 100%' },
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
  opensans: "'Open Sans', sans-serif",
  quicksand: "'Quicksand', sans-serif",
  raleway: "'Raleway', sans-serif",
  librebaskerville: "'Libre Baskerville', serif",
  ubuntu: "'Ubuntu', sans-serif",
  lora: "'Lora', serif",
};

export function ThemeManager() {
  const { userData } = useUser();

  useEffect(() => {
    if (!userData?.appearance) return;

    const { font, color, texture } = userData.appearance;
    const root = document.documentElement;

    // Apply Fonts
    if (font && fontMap[font]) {
      root.style.setProperty('--font-body', fontMap[font]);
      root.style.setProperty('--font-headline', fontMap[font]);
    }

    // Apply Color Palette
    if (color && colorPalettes[color]) {
      const palette = colorPalettes[color];
      
      root.style.setProperty('--background', palette.background);
      root.style.setProperty('--card', palette.card);
      root.style.setProperty('--popover', palette.card);
      root.style.setProperty('--primary', palette.primary);
      root.style.setProperty('--ring', palette.primary);
      root.style.setProperty('--chart-1', palette.primary);

      root.style.setProperty('--sidebar-background', palette.primary);
      root.style.setProperty('--sidebar-foreground', palette.primaryForeground);
      root.style.setProperty('--sidebar-primary', palette.primaryForeground);
      root.style.setProperty('--sidebar-primary-foreground', palette.primary);
      root.style.setProperty('--sidebar-accent', '0 0% 100% / 0.12');
      root.style.setProperty('--sidebar-accent-foreground', '0 0% 100%');
      root.style.setProperty('--sidebar-border', '0 0% 100% / 0.1');
      root.style.setProperty('--sidebar-ring', palette.primaryForeground);

      const parts = palette.background.split(' ');
      const lightness = parseInt(parts[2].replace('%', ''));
      
      if (lightness < 50) {
        root.style.setProperty('--foreground', '210 40% 98%');
        root.style.setProperty('--card-foreground', '210 40% 98%');
        root.style.setProperty('--muted-foreground', '215 20% 65%');
        root.style.setProperty('--border', '217 32% 17%');
        root.style.setProperty('--input', '217 32% 17%');
        root.style.setProperty('--texture-opacity', '0.08');
        root.style.setProperty('--texture-invert', '1'); // Invert textures for dark backgrounds
      } else {
        root.style.setProperty('--foreground', '224 71% 4%');
        root.style.setProperty('--card-foreground', '224 71% 4%');
        root.style.setProperty('--muted-foreground', '145 15% 55%');
        root.style.setProperty('--border', '145 20% 80%');
        root.style.setProperty('--input', '145 20% 86%');
        root.style.setProperty('--texture-opacity', '0.05');
        root.style.setProperty('--texture-invert', '0'); // Keep black textures for light backgrounds
      }
    }

    // Apply Texture
    if (texture) {
      root.setAttribute('data-texture', texture);
    } else {
      root.removeAttribute('data-texture');
    }
  }, [userData]);

  return null;
}