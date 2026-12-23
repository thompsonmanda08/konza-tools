import type { Metadata, Viewport } from 'next';
import type { PropsWithChildren } from 'react';

import { siteUrl } from '@/lib/site';

import './globals.css';

import Providers from './providers';

export const metadata: Metadata = {
  // WhatsApp and Facebook need the full address of the share image
  metadataBase: new URL(siteUrl),
  title: {
    template: '%s | Konza',
    default: 'Konza: Invoice, CV, PDF and Photo Tools',
  },
  description:
    'Make invoices and CVs, join and shrink PDFs, and fix photos on your phone. No account, and your files stay on your device.',
  applicationName: 'Konza',
  // './' is each page's own address
  alternates: { canonical: './' },
  openGraph: {
    type: 'website',
    siteName: 'Konza',
    locale: 'en_ZM',
    url: './',
  },
};

export const viewport: Viewport = { themeColor: '#fcfcfc' };

export default function RootLayout({ children }: PropsWithChildren) {
  return (
    <html suppressHydrationWarning data-scroll-behavior="smooth" lang="en">
      <body className="bg-background antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
