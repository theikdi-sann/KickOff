import type { Metadata } from 'next';
import './globals.css'; // remove this line if you don't have globals.css in src/app/

export const metadata: Metadata = {
  title: 'Kick Off Admin',
  description: 'Platform and Club Administration',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}