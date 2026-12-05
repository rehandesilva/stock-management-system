import React from 'react';
import { cookies } from 'next/headers';
import './globals.css';
import { AppProvider } from '@/components/AppContext';
import AppShell from '@/components/AppShell';
import { getCachedNotifications, getCachedSettings } from '@/lib/server-data';
import type { AppSettingsDTO, LowStockAlertDTO } from '@/types/inventory';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Stock Management System',
  description: 'Category and variant stock management powered by Next.js and MongoDB',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const initialUnlocked = cookieStore.get('stocks_unlocked')?.value === '1';

  let initialAlerts: LowStockAlertDTO[] | undefined;
  let initialSettings: AppSettingsDTO | null | undefined;
  let initialDbError = '';

  try {
    const [alerts, settings] = await Promise.all([
      getCachedNotifications(),
      getCachedSettings(),
    ]);
    initialAlerts = alerts as unknown as LowStockAlertDTO[];
    initialSettings = settings as unknown as AppSettingsDTO;
  } catch (err) {
    initialDbError = err instanceof Error ? err.message : 'Database connection failed';
  }

  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        <AppProvider
          initialAlerts={initialAlerts}
          initialSettings={initialSettings}
          initialDbError={initialDbError}
        >
          <AppShell initialUnlocked={initialUnlocked}>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
