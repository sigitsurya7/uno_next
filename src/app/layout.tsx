import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Fredoka, Plus_Jakarta_Sans } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import './globals.css';

const fredoka = Fredoka({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-fredoka', display: 'swap' });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['400', '500', '600', '700', '800'], variable: '--font-jakarta', display: 'swap' });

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
    <html lang="en" className={`${fredoka.variable} ${jakarta.variable}`} suppressHydrationWarning>
      <body className="antialiased selection:bg-yellow-400 selection:text-black">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
