'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { api, seedClientCache } from '@/lib/api-client';
import type { AppSettingsDTO, LowStockAlertDTO } from '@/types/inventory';

interface ToastItem {
  id: string;
  message: string;
  variant: 'warning' | 'success' | 'error';
}

interface AppContextValue {
  alerts: LowStockAlertDTO[];
  settings: AppSettingsDTO | null;
  dbError: string;
  refreshGlobal: () => Promise<void>;
  notify: (message: string, variant?: 'warning' | 'success' | 'error') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

interface AppProviderProps {
  children: React.ReactNode;
  initialAlerts?: LowStockAlertDTO[];
  initialSettings?: AppSettingsDTO | null;
  initialDbError?: string;
}

export function AppProvider({
  children,
  initialAlerts,
  initialSettings,
  initialDbError = '',
}: AppProviderProps) {
  const hasInitialData =
    initialSettings !== undefined && initialAlerts !== undefined && !initialDbError;
  const [alerts, setAlerts] = useState<LowStockAlertDTO[]>(initialAlerts ?? []);
  const [settings, setSettings] = useState<AppSettingsDTO | null>(initialSettings ?? null);
  const [dbError, setDbError] = useState(initialDbError);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const notify = useCallback(
    (message: string, variant: 'warning' | 'success' | 'error' = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, variant }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5500);
    },
    []
  );

  const fetchGlobal = useCallback(async () => {
    const [alertsData, settingsData] = await Promise.all([
      api.getNotifications(),
      api.getSettings(),
    ]);
    return { alertsData, settingsData };
  }, []);

  const refreshGlobal = useCallback(async () => {
    try {
      const { alertsData, settingsData } = await fetchGlobal();
      setDbError('');
      setAlerts(alertsData);
      setSettings(settingsData);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Database connection failed');
    }
  }, [fetchGlobal]);

  useEffect(() => {
    if (hasInitialData) {
      seedClientCache('/api/notifications', initialAlerts);
      seedClientCache('/api/settings', initialSettings);
      return;
    }

    let active = true;
    fetchGlobal()
      .then(({ alertsData, settingsData }) => {
        if (!active) return;
        setDbError('');
        setAlerts(alertsData);
        setSettings(settingsData);
      })
      .catch((err) => {
        if (!active) return;
        setDbError(err instanceof Error ? err.message : 'Database connection failed');
      });
    return () => {
      active = false;
    };
  }, [fetchGlobal, hasInitialData, initialAlerts, initialSettings]);

  return (
    <AppContext.Provider value={{ alerts, settings, dbError, refreshGlobal, notify }}>
      {children}

      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl shadow-lg border text-sm font-medium transition-all ${
              toast.variant === 'warning'
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : toast.variant === 'error'
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : 'bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            {toast.variant === 'warning' || toast.variant === 'error' ? (
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-slate-400 hover:text-slate-700"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
