'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, BarChart3, Printer, Settings, AlertTriangle } from 'lucide-react';
import { useAppContext } from './AppContext';

const BOTTOM_NAV = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/search', label: 'Search', icon: Search },
  { href: '/analysis', label: 'Analysis', icon: BarChart3 },
  { href: '/print', label: 'Print', icon: Printer },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { dbError } = useAppContext();

  const isNavActive = (href: string) => {
    if (href === '/') {
      return pathname === '/' || pathname.startsWith('/inventory');
    }
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f1f5f9] pb-20">
      <main className="flex-1 max-w-2xl w-full mx-auto">
        {dbError && (
          <div className="m-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 flex items-start gap-3 text-rose-800">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold">Database Connection Error</p>
              <p className="mt-0.5">{dbError}</p>
            </div>
          </div>
        )}
        {children}
      </main>

      <nav className="no-print fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200">
        <div className="max-w-2xl mx-auto grid grid-cols-5 h-16">
          {BOTTOM_NAV.map((item) => {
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
