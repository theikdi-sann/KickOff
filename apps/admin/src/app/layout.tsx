import type { Metadata } from 'next';
import { Barlow_Condensed, Inter } from 'next/font/google';
import {
  brandCssVariables,
  clubCssVariables,
  platformTheme,
} from '@kickoff/shared';
import type { CSSProperties } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kick Off Admin',
  description: 'Platform and Club Administration',
};

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const barlow = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-barlow',
  display: 'swap',
});

const rootVariables = {
  ...brandCssVariables,
  ...clubCssVariables(platformTheme),
} as CSSProperties;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${barlow.variable}`}
      style={rootVariables}
    >
      <body className="antialiased">{children}</body>
    </html>
  );
}
