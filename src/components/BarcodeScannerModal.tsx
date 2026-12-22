'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { useRegisterBackHandler } from '@/lib/modal-back-stack';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (barcode: string) => void;
  title?: string;
}

export default function BarcodeScannerModal({
  open,
  onClose,
  onScan,
  title = 'Scan Barcode',
}: BarcodeScannerModalProps) {
  const rawId = useId();
  const containerId = `barcode-reader-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [manualCode, setManualCode] = useState('');
  const onScanRef = useRef(onScan);
  const onCloseRef = useRef(onClose);

  useRegisterBackHandler(open, onClose);

  useEffect(() => {
    onScanRef.current = onScan;
    onCloseRef.current = onClose;
  }, [onScan, onClose]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    let handled = false;
    let html5QrCode: {
      stop: () => Promise<void>;
      clear: () => void;
      isScanning?: boolean;
    } | null = null;

    const safeStopScanner = (
      instance: { stop: () => Promise<void>; clear: () => void; isScanning?: boolean } | null,
      afterStop?: () => void
    ) => {
      if (!instance) {
        afterStop?.();
        return;
      }
      try {
        if (instance.isScanning) {
          instance
            .stop()
            .catch(() => {})
            .finally(() => {
              try {
                instance.clear();
              } catch {}
              afterStop?.();
            });
          return;
        }
      } catch {
        // Ignore synchronous stop errors when scanner is not running or paused
      }
      try {
        instance.clear();
      } catch {}
      afterStop?.();
    };

    const startScanner = async () => {
      setError('');
      setStarting(true);
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
        if (cancelled) return;

        const scanner = new Html5Qrcode(containerId, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.QR_CODE,
          ],
          verbose: false,
        });
        html5QrCode = scanner;

        const scanConfig = {
          fps: 10,
          qrbox: { width: 250, height: 150 },
        };
        const onSuccess = (decodedText: string) => {
          if (handled || cancelled) return;
          const cleaned = decodedText.trim();
          if (!cleaned) return;
          handled = true;
          safeStopScanner(scanner, () => {
            onScanRef.current(cleaned);
            onCloseRef.current();
          });
        };
        const onMiss = () => {
          // Ignore per-frame decode misses
        };

        try {
          await scanner.start({ facingMode: 'environment' }, scanConfig, onSuccess, onMiss);
        } catch (primaryErr) {
          if (cancelled) return;
          // Fallback to explicit camera ID if facingMode constraint fails
          const cameras = await Html5Qrcode.getCameras().catch(() => []);
          if (cancelled) return;
          if (cameras.length > 0) {
            const backCam =
              cameras.find((c) => /back|rear|environment/i.test(c.label)) || cameras[0];
            await scanner.start(backCam.id, scanConfig, onSuccess, onMiss);
          } else {
            throw primaryErr;
          }
        }

        if (cancelled) {
          safeStopScanner(scanner);
        }
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('NotReadableError') || msg.toLowerCase().includes('could not start video')) {
          setError(
            'Camera is currently in use by another app or tab, or could not be started. Close other camera apps and tap Retry.'
          );
        } else if (msg.toLowerCase().includes('permission') || msg.includes('NotAllowedError')) {
          setError('Camera permission denied. Please allow camera access and try again.');
        } else if (msg.includes('NotFoundError') || msg.toLowerCase().includes('no camera')) {
          setError('No camera was detected on this device.');
        } else if (!window.isSecureContext) {
          setError('Camera scanning requires HTTPS or localhost.');
        } else {
          setError(msg || 'Could not start camera scanner.');
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    };

    // Slight delay prevents React StrictMode double-mount from locking getUserMedia twice
    const startTimer = setTimeout(() => {
      if (!cancelled) {
        startScanner();
      }
    }, 100);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      safeStopScanner(html5QrCode);
      html5QrCode = null;
    };
  }, [open, containerId, retryCount]);

  if (!open) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    setManualCode('');
    onScan(cleaned);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-900/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#d97706]" />
            <h3 className="text-base font-bold text-slate-900">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 min-h-[240px] flex items-center justify-center">
            <div id={containerId} className="w-full" />
            {starting && !error && (
              <p className="absolute text-xs text-white/80 pointer-events-none">
                Starting rear camera...
              </p>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          <p className="text-[11px] text-center text-slate-500">
            Supports EAN-13, UPC, Code-128, and QR codes
          </p>

          <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Or enter barcode manually..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-xl bg-[#0f172a] hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Use Code
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
