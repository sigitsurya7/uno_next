import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import './globals.css';

// Fonts load from Google Fonts at runtime. next/font/google is avoided because its
// build-time loader failed on Vercel with next@15.5.29 ("Cannot read properties of null").
const FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap';

export const metadata: Metadata = {
  title: 'UNO — Multiplayer Card Game',
  description: 'Multiplayer card game for 2–10 players with bots, lobbies, emotes and EN/ID localization.'
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#071713'
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href={FONTS_URL} />
      </head>
      <body className="antialiased selection:bg-yellow-400 selection:text-black">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
