'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Search,
  BarChart3,
  Printer,
  Settings,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import { useAppContext } from './AppContext';
import LockScreen from './LockScreen';
import { handleModalBackPress } from '@/lib/modal-back-stack';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/analysis', label: 'Analysis', icon: BarChart3 },
  { href: '/print', label: 'Print', icon: Printer },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { settings, dbError } = useAppContext();
  const [unlocked, setUnlocked] = useState(false);
  const pathnameRef = useRef(pathname);
  const unlockedRef = useRef(unlocked);

  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    unlockedRef.current = unlocked;
  }, [unlocked]);

  useEffect(() => {
    // Clear any leftover session cookie on cold app start so re-authentication is always required
    fetch('/api/auth/unlock', { method: 'DELETE' }).catch(() => {});
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    let listenerHandle: { remove: () => Promise<void> } | null = null;

    const setupBackButton = async () => {
      try {
        const { Capacitor } = await import('@capacitor/core');
        if (!Capacitor.isNativePlatform() || cancelled) return;

        const { App } = await import('@capacitor/app');
        if (cancelled) return;

        listenerHandle = await App.addListener('backButton', ({ canGoBack }) => {
          if (!unlockedRef.current) {
            App.exitApp();
            return;
          }

          if (handleModalBackPress()) {
            return;
          }

          if (pathnameRef.current !== '/') {
            if (canGoBack || window.history.length > 1) {
              router.back();
            } else {
              router.push('/');
            }
            return;
          }

          App.exitApp();
        });
      } catch {
        // Ignore on non-Capacitor environments
      }
    };

    setupBackButton();

    return () => {
      cancelled = true;
      listenerHandle?.remove().catch(() => {});
    };
  }, [router]);

  const handleLock = async () => {
    await fetch('/api/auth/unlock', { method: 'DELETE' }).catch(() => {});
    setUnlocked(false);
  };

  const isNavActive = (href: string) => {
    if (href === '/') {
      return pathname === '/' || pathname.startsWith('/inventory');
    }
    if (href === '/analysis') {
      return pathname.startsWith('/analysis') || pathname.startsWith('/returns');
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f1f5f9] pb-20 lg:pb-0">
      {!unlocked && (
        <LockScreen
          companyName={settings?.companyName || 'Siriman Motor Works'}
          onUnlocked={() => setUnlocked(true)}
        />
      )}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0f172a] text-slate-100 border-r border-slate-800 z-40">
        <div className="p-5 border-b border-slate-800">
          <Link href="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d97706] text-white font-bold flex items-center justify-center text-sm shrink-0">
              SM
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="font-bold text-sm truncate">
                  {settings?.companyName || 'Siriman Motor Works'}
                </p>
                <span
                  className={`inline-block w-2.5 h-2.5 rounded-full shrink-0 ${
                    dbError
                      ? 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.85)]'
                      : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.85)]'
                  }`}
                  title={dbError ? 'Disconnected' : 'Connected'}
                  aria-label={dbError ? 'Database disconnected' : 'Database connected'}
                />
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#d97706] text-white'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={handleLock}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <Lock className="w-4 h-4 shrink-0" />
            <span>Lock System</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 lg:pl-64 w-full">
        <div className="max-w-7xl mx-auto w-full lg:px-6 lg:py-4">
          {dbError && (
            <div className="m-4 lg:mx-0 rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-rose-800">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">Database Connection Error</p>
                <p className="mt-0.5">{dbError}</p>
              </div>
            </div>
          )}
          {children}
        </div>
      </main>

      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200">
        <div className="grid grid-cols-5 h-16">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors ${
                  active ? 'text-[#d97706]' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
