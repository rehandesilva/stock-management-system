'use client';

import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Fingerprint, Lock, ScanFace, ShieldCheck } from 'lucide-react';
import {
  authenticateBiometric,
  checkBiometricSupport,
  getStoredBiometricId,
  type BiometryKind,
} from '@/lib/biometric-auth';

interface LockScreenProps {
  companyName: string;
  onUnlocked: () => void;
}

export default function LockScreen({ companyName, onUnlocked }: LockScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState<'face' | 'fingerprint' | null>(null);
  const [error, setError] = useState('');
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(true);
  const [biometricReason, setBiometricReason] = useState('');
  const [isNativeApp, setIsNativeApp] = useState(false);
  const [biometryKind, setBiometryKind] = useState<BiometryKind>('biometric');
  const [biometryLabel, setBiometryLabel] = useState('Biometric Unlock');

  useEffect(() => {
    let active = true;
    checkBiometricSupport().then((support) => {
      if (!active) return;
      setBiometricSupported(support.supported);
      setIsNativeApp(support.isNative);
      setBiometryKind(support.biometryKind);
      setBiometryLabel(support.biometryLabel);
      setBiometricReason(support.isNative && support.supported ? '' : support.reason || '');
      setBiometricReady(Boolean(getStoredBiometricId()));
    });
    return () => {
      active = false;
    };
  }, []);

  const handlePasswordUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter your password.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'password', password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Incorrect password.');
      }
      setPassword('');
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unlock failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricUnlock = async (method: 'face' | 'fingerprint') => {
    setBiometricLoading(method);
    setError('');
    try {
      const credentialId = await authenticateBiometric(companyName);
      const res = await fetch('/api/auth/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'biometric', credentialId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Biometric unlock failed.');
      }
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Biometric unlock failed.');
    } finally {
      setBiometricLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="bg-gradient-to-br from-[#0f172a] via-[#1e293b] to-[#334155] px-6 py-7 text-white text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#d97706] flex items-center justify-center shadow-lg">
            <Lock className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-xl font-bold tracking-tight">{companyName}</h1>
          <p className="text-xs text-slate-300">System Locked — Verify to continue</p>
        </div>

        <div className="p-6 space-y-5">
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handlePasswordUnlock} className="space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                value={password}
                onChange={(e) => setPassword(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter password"
                autoFocus
                className="w-full px-4 py-3 pr-11 rounded-2xl border border-slate-200 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#d97706]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={loading || biometricLoading !== null}
              className="w-full py-3 rounded-2xl bg-[#d97706] hover:bg-[#b45309] disabled:opacity-60 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Unlocking...' : 'Unlock with Password'}
            </button>
          </form>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Or use biometrics
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          {isNativeApp ? (
            <button
              type="button"
              disabled={loading || biometricLoading !== null}
              onClick={() => handleBiometricUnlock(biometryKind === 'face' ? 'face' : 'fingerprint')}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-2xl border border-slate-200 hover:border-[#d97706] hover:bg-amber-50/40 disabled:opacity-60 transition-colors"
            >
              {biometryKind === 'face' ? (
                <ScanFace className="w-5 h-5 text-[#d97706]" />
              ) : (
                <Fingerprint className="w-5 h-5 text-[#d97706]" />
              )}
              <span className="text-xs font-semibold text-slate-800">
                {biometricLoading !== null ? 'Verifying...' : biometryLabel}
              </span>
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={loading || biometricLoading !== null}
                onClick={() => handleBiometricUnlock('face')}
                className="flex flex-col items-center justify-center gap-2 py-3.5 px-3 rounded-2xl border border-slate-200 hover:border-[#d97706] hover:bg-amber-50/40 disabled:opacity-60 transition-colors"
              >
                <ScanFace className="w-6 h-6 text-[#d97706]" />
                <span className="text-xs font-semibold text-slate-800">
                  {biometricLoading === 'face' ? 'Verifying...' : 'Face Unlock'}
                </span>
              </button>

              <button
                type="button"
                disabled={loading || biometricLoading !== null}
                onClick={() => handleBiometricUnlock('fingerprint')}
                className="flex flex-col items-center justify-center gap-2 py-3.5 px-3 rounded-2xl border border-slate-200 hover:border-[#d97706] hover:bg-amber-50/40 disabled:opacity-60 transition-colors"
              >
                <Fingerprint className="w-6 h-6 text-[#d97706]" />
                <span className="text-xs font-semibold text-slate-800">
                  {biometricLoading === 'fingerprint' ? 'Verifying...' : 'Fingerprint'}
                </span>
              </button>
            </div>
          )}

          <p className="text-[11px] text-center text-slate-400">
            {!biometricSupported
              ? biometricReason || 'WebAuthn is unavailable on this browser.'
              : biometricReady
              ? `${biometryLabel} enabled on this device.`
              : `Tip: Unlock with password first, then enable ${biometryLabel} in Settings.`}
          </p>
        </div>
      </div>
    </div>
  );
}
