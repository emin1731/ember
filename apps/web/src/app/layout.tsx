import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, Inter } from 'next/font/google';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Providers } from './providers';
import './globals.css';

// Self-hosted by Next.js at build time: browsers never contact Google (spec §9).
const inter = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-inter', display: 'swap' });
const bebas = Bebas_Neue({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-bebas',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Ember',
  description: 'Fast calorie and macro tracking',
  applicationName: 'Ember',
  // "Add to Home Screen" on iOS: opens full screen with its own icon (app/apple-icon.png) and name.
  // The default status bar keeps dark text over the light canvas.
  appleWebApp: { capable: true, title: 'Ember', statusBarStyle: 'default' },
  // Older iOS versions read only Apple's own tag, not the manifest.
  other: { 'apple-mobile-web-app-capable': 'yes' },
  // Numbers like "2600" are calories, not phone numbers.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // Lets env(safe-area-inset-*) work, so the tab bar and sheets clear the home indicator.
  viewportFit: 'cover',
  themeColor: '#e9edeb',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render every page per request so Next.js can add the CSP nonce set by proxy.ts.
  await connection();
  return (
    <html lang="en" className={`${inter.variable} ${bebas.variable}`}>
      <body className="font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
