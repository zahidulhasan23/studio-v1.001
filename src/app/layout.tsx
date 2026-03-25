import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import { cn } from '@/lib/utils';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';
import { FirebaseClientProvider } from '@/firebase';
import { ThemeManager } from '@/components/ThemeManager';

export const metadata: Metadata = {
  title: 'GreenByte Finance',
  description: 'Modern financial management for your organization.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Roboto:wght@400;500;700&family=Montserrat:wght@400;500;600;700&family=Playfair+Display:wght@400;700&family=Fira+Code:wght@400;500&family=Poppins:wght@400;500;600;700&family=Nunito:wght@400;600;700&family=Merriweather:wght@400;700&family=Oswald:wght@400;500;600&family=Open+Sans:wght@400;600;700&family=Lato:wght@400;700&family=Quicksand:wght@400;500;600;700&family=Raleway:wght@400;500;600;700&family=Libre+Baskerville:wght@400;700&family=Ubuntu:wght@400;500;700&family=Lora:wght@400;500;600;700&family=Noto+Sans:wght@400;500;600;700&family=Source+Sans+Pro:wght@400;600;700&family=PT+Sans:wght@400;700&family=Work+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@400;500;600;700&family=Roboto+Mono:wght@400;500;600;700&family=Inconsolata:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&family=Karla:wght@400;500;600;700&family=Arvo:wght@400;700&family=Cormorant+Garamond:wght@400;500;600;700&family=EB+Garamond:wght@400;500;600;700&family=Spectral:wght@400;500;600;700&family=Rubik:wght@400;500;600;700&family=BioRhyme:wght@400;700&family=Cabin:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={cn('antialiased font-body')} suppressHydrationWarning={true}>
        <FirebaseClientProvider>
          <ThemeManager />
          {children}
        </FirebaseClientProvider>
        <Toaster />
        <FirebaseErrorListener />
      </body>
    </html>
  );
}
