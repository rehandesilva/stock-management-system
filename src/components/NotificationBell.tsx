'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Bell } from 'lucide-react';
import { useAppContext } from './AppContext';

export default function NotificationBell() {
  const { alerts } = useAppContext();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-full bg-white/20 hover:bg-white/30 text-white transition-colors"
        aria-label="Low stock notifications"
      >
        <Bell className="w-4 h-4" />
        {alerts.length > 0 && (
          <span className="absolute -top-1 -right-1 min-w-4.5 h-4.5 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
            {alerts.length}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden z-50 text-slate-900">
          <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-700">
            Low-Stock Alerts ({alerts.length})
          </div>
          {alerts.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-500">
              All models are above their reorder limits.
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {alerts.map((alert) => (
                <Link
                  key={alert.variantId}
                  href={`/inventory/${alert.categoryId}/${alert.variantId}`}
                  onClick={() => setOpen(false)}
                  className="flex items-start gap-2.5 p-3 hover:bg-slate-50 transition-colors"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-900">
                      {alert.categoryName} {alert.sizeName} has only{' '}
                      <span className="font-bold text-rose-600">{alert.currentStock}</span> left
                      (Min: {alert.minStockCount})
                    </p>
                    <p className="text-[11px] text-[#d97706] font-semibold mt-0.5 inline-flex items-center gap-1">
                      Restock <ArrowRight className="w-3 h-3" />
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
