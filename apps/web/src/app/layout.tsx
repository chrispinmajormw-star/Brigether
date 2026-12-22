import './globals.css';
import type { Metadata, Viewport } from 'next';

import '../styles/theme.css';
import { ThemeScript } from '@/components/ThemeScript';
export const metadata: Metadata = {
  title: 'Brigether — bringing people together.',
  description: 'Online office video meetings built for teams in Malawi and Sub-Saharan Africa.',
  manifest: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/manifest.webmanifest`,
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  themeColor: '#0F4C4C',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeScript />
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 bg-gold px-3 py-1 rounded">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
