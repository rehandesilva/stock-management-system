import React from 'react';
import './globals.css';
import { AppProvider } from '@/components/AppContext';
import AppShell from '@/components/AppShell';

export const metadata = {
  title: 'Stock Management System',
  description: 'Category and variant stock management powered by Next.js and MongoDB',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
