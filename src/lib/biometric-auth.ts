const BIOMETRIC_CRED_KEY = 'stocks_biometric_cred_id';

function randomChallenge(length = 32): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(new ArrayBuffer(length));
  crypto.getRandomValues(bytes);
  return bytes;
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return buffer;
}

export function getStoredBiometricId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(BIOMETRIC_CRED_KEY);
}

export function clearStoredBiometricId(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(BIOMETRIC_CRED_KEY);
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !window.isSecureContext ||
    !('PublicKeyCredential' in window) ||
    typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
  ) {
    return false;
  }
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function isWebAuthnSupported(): { supported: boolean; reason?: string } {
  if (typeof window === 'undefined') {
    return { supported: false, reason: 'Unavailable on server.' };
  }
  if (!window.isSecureContext) {
    return {
      supported: false,
      reason: 'Face / Fingerprint (WebAuthn) requires HTTPS. Open the deployed site with https://.',
    };
  }
  if (!('PublicKeyCredential' in window) || !navigator.credentials?.create) {
    return {
      supported: false,
      reason: 'WebAuthn is not supported in this browser.',
    };
  }
  return { supported: true };
}

export async function registerBiometric(companyName = 'Siriman Motor Works'): Promise<string> {
  const check = isWebAuthnSupported();
  if (!check.supported) {
    throw new Error(check.reason || 'Biometric authentication is not supported in this browser.');
  }

  const userId = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(userId);

  const createCredential = async (authenticatorSelection: AuthenticatorSelectionCriteria) =>
    (await navigator.credentials.create({
      publicKey: {
        challenge: randomChallenge(),
        rp: {
          name: companyName,
        },
        user: {
          id: userId,
          name: 'admin',
          displayName: 'System Admin',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection,
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

  let credential: PublicKeyCredential | null = null;
  try {
    credential = await createCredential({
      authenticatorAttachment: 'platform',
      userVerification: 'required',
      residentKey: 'preferred',
    });
  } catch (err) {
    // Fallback if platform-only authenticator is unavailable on this deployed device/browser
    if (
      err instanceof DOMException &&
      (err.name === 'NotSupportedError' || err.name === 'ConstraintError')
    ) {
      credential = await createCredential({
        userVerification: 'preferred',
        residentKey: 'preferred',
      });
    } else {
      throw err;
    }
  }

  if (!credential) {
    throw new Error('Biometric registration was cancelled.');
  }

  const credId = bufferToBase64Url(credential.rawId);
  localStorage.setItem(BIOMETRIC_CRED_KEY, credId);
  return credId;
}

export async function authenticateBiometric(): Promise<string> {
  const check = isWebAuthnSupported();
  if (!check.supported || !navigator.credentials?.get) {
    throw new Error(check.reason || 'Biometric authentication is not supported in this browser.');
  }

  const credId = getStoredBiometricId();
  if (!credId) {
    throw new Error(
      'Face / Fingerprint unlock is not set up on this site yet. Unlock with password first, then enable it in Settings.'
    );
  }

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: randomChallenge(),
      allowCredentials: [
        {
          id: base64UrlToBuffer(credId),
          type: 'public-key',
        },
      ],
      userVerification: 'preferred',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Biometric verification was cancelled.');
  }

  return bufferToBase64Url(assertion.rawId);
}
