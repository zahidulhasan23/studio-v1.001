'use client';

import { useEffect, useMemo } from 'react';
import { useUser } from '@/firebase';
import { hexToHslString, getContrastColorHsl } from '@/lib/utils';

type Palette = {
  background: string;
  card: string;
  primary: string;
  primaryForeground: string;
  foreground: string;
  mutedForeground: string;
};

const presetPalettes: Record<string, Omit<Palette, 'foreground' | 'mutedForeground'> & { foreground?: string, mutedForeground?: string }> = {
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

const fontMap: Record<string, { body: string; headline: string; code: string }> = {
  inter: { body: 'Inter', headline: 'Inter', code: 'Fira Code' },
  roboto: { body: 'Roboto', headline: 'Roboto', code: 'Fira Code' },
  poppins: { body: 'Poppins', headline: 'Poppins', code: 'Fira Code' },
  nunito: { body: 'Nunito', headline: 'Nunito', code: 'Fira Code' },
  montserrat: { body: 'Montserrat', headline: 'Montserrat', code: 'Fira Code' },
  lato: { body: 'Lato', headline: 'Lato', code: 'Fira Code' },
  opensans: { body: 'Open Sans', headline: 'Open Sans', code: 'Fira Code' },
  quicksand: { body: 'Quicksand', headline: 'Quicksand', code: 'Fira Code' },
  raleway: { body: 'Raleway', headline: 'Raleway', code: 'Fira Code' },
  oswald: { body: 'Oswald', headline: 'Oswald', code: 'Fira Code' },
  merriweather: { body: 'Merriweather', headline: 'Merriweather', code: 'Fira Code' },
  playfair: { body: 'Playfair Display', headline: 'Playfair Display', code: 'Fira Code' },
  librebaskerville: { body: 'Libre Baskerville', headline: 'Libre Baskerville', code: 'Fira Code' },
  ubuntu: { body: 'Ubuntu', headline: 'Ubuntu', code: 'Fira Code' },
  lora: { body: 'Lora', headline: 'Lora', code: 'Fira Code' },
  fira: { body: 'Fira Code', headline: 'Fira Code', code: 'Fira Code' },
  notosans: { body: 'Noto Sans', headline: 'Noto Sans', code: 'Fira Code' },
  'source-sans-pro': { body: 'Source Sans Pro', headline: 'Source Sans Pro', code: 'Fira Code' },
  'pt-sans': { body: 'PT Sans', headline: 'PT Sans', code: 'Fira Code' },
  'work-sans': { body: 'Work Sans', headline: 'Work Sans', code: 'Fira Code' },
  'space-grotesk': { body: 'Space Grotesk', headline: 'Space Grotesk', code: 'Fira Code' },
  'roboto-mono': { body: 'Roboto Mono', headline: 'Roboto Mono', code: 'Fira Code' },
  'inconsolata': { body: 'Inconsolata', headline: 'Inconsolata', code: 'Fira Code' },
  'ibm-plex-sans': { body: 'IBM Plex Sans', headline: 'IBM Plex Sans', code: 'Fira Code' },
  'karla': { body: 'Karla', headline: 'Karla', code: 'Fira Code' },
  'arvo': { body: 'Arvo', headline: 'Arvo', code: 'Fira Code' },
  'cormorant-garamond': { body: 'Cormorant Garamond', headline: 'Cormorant Garamond', code: 'Fira Code' },
  'eb-garamond': { body: 'EB Garamond', headline: 'EB Garamond', code: 'Fira Code' },
  'spectral': { body: 'Spectral', headline: 'Spectral', code: 'Fira Code' },
  'rubik': { body: 'Rubik', headline: 'Rubik', code: 'Fira Code' },
  'biorhyme': { body: 'BioRhyme', headline: 'BioRhyme', code: 'Fira Code' },
  'cabin': { body: 'Cabin', headline: 'Cabin', code: 'Fira Code' },
};


// This function generates full palettes with foreground colors based on background lightness.
const finalPalettes: Record<string, Palette> = Object.entries(presetPalettes).reduce((acc, [name, palette]) => {
  const bgParts = palette.background.split(' ');
  const hue = bgParts[0];
  const lightness = parseInt(bgParts[2]);

  if (lightness > 50) { // Light theme
    acc[name] = {
      ...palette,
      foreground: `224 71% 4%`,
      mutedForeground: `145 15% 55%`,
    };
  } else { // Dark theme
    acc[name] = {
      ...palette,
      foreground: `210 40% 98%`,
      mutedForeground: `215 20% 65%`,
    };
  }
  return acc;
}, {} as Record<string, Palette>);


export function ThemeManager() {
  const { userData } = useUser();

  const activePalette = useMemo((): Palette | null => {
    if (!userData?.appearance?.color) return null;
    
    const colorId = userData.appearance.color;
    const custom = userData.appearance.customPalettes?.find(p => p.id === colorId);

    if (custom) {
      const backgroundHsl = hexToHslString(custom.background);
      const bgParts = backgroundHsl.split(' ');
      const lightness = parseInt(bgParts[2]);

      let foreground: string;
      let mutedForeground: string;

      if (lightness > 50) { // Light theme
        foreground = `224 71% 4%`;
        mutedForeground = `145 15% 55%`;
      } else { // Dark theme
        foreground = `210 40% 98%`;
        mutedForeground = `215 20% 65%`;
      }

      return {
        background: backgroundHsl,
        card: hexToHslString(custom.card),
        primary: hexToHslString(custom.primary),
        primaryForeground: getContrastColorHsl(custom.primary),
        foreground,
        mutedForeground,
      };
    }
    
    return finalPalettes[colorId] || null;
  }, [userData?.appearance?.color, userData?.appearance?.customPalettes]);

  useEffect(() => {
    if (!userData?.appearance) return;

    const root = document.documentElement;

    // Handle font change
    const fontChoice = userData.appearance.font || 'inter';
    const selectedFont = fontMap[fontChoice] || fontMap.inter;
    root.style.setProperty('--font-body', selectedFont.body);
    root.style.setProperty('--font-headline', selectedFont.headline);
    root.style.setProperty('--font-code', selectedFont.code);


    if (activePalette) {
      root.style.setProperty('--background', activePalette.background);
      root.style.setProperty('--card', activePalette.card);
      root.style.setProperty('--popover', activePalette.card);
      root.style.setProperty('--primary', activePalette.primary);
      root.style.setProperty('--ring', activePalette.primary);

      // Apply dynamic foreground colors
      root.style.setProperty('--foreground', activePalette.foreground);
      root.style.setProperty('--card-foreground', activePalette.foreground);
      root.style.setProperty('--popover-foreground', activePalette.foreground);
      root.style.setProperty('--muted-foreground', activePalette.mutedForeground);
      
      // Sidebar colors
      root.style.setProperty('--sidebar-background', activePalette.primary);
      root.style.setProperty('--sidebar-foreground', activePalette.primaryForeground);
      root.style.setProperty('--sidebar-primary', activePalette.primaryForeground);
      root.style.setProperty('--sidebar-primary-foreground', activePalette.primary);
      root.style.setProperty('--sidebar-ring', activePalette.primaryForeground);

      // Derive border and input from background
      const [h, s, l] = activePalette.background.split(' ').map(parseFloat);

      if (l < 50) { // Dark mode
        const borderLightness = Math.min(100, l + 10);
        const inputLightness = Math.min(100, l + 15);
        root.style.setProperty('--border', `${h} ${s}% ${borderLightness}%`);
        root.style.setProperty('--input', `${h} ${s}% ${inputLightness}%`);
      } else { // Light mode
        const borderLightness = Math.max(0, l - 10);
        const inputLightness = Math.max(0, l - 15);
        root.style.setProperty('--border', `${h} ${s}% ${borderLightness}%`);
        root.style.setProperty('--input', `${h} ${s}% ${inputLightness}%`);
      }
    }
  }, [userData, activePalette]);

  return null;
}
