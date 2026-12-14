import crypto from 'crypto';
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';

/**
 * Constant-time verification of the server-to-server integration secret.
 * Accepts `x-integration-key` or `Authorization: Bearer <key>`.
 */
export function verifyIntegrationAuth(request: Request): NextResponse | null {
  const configuredKey = (process.env.BILLING_INTEGRATION_KEY || '').trim();
  if (!configuredKey) {
    console.error('[IntegrationAuth] BILLING_INTEGRATION_KEY is not configured');
    return NextResponse.json(
      { error: 'Integration authentication is not configured on the server.' },
      { status: 500 }
    );
  }

  const headerKey = (request.headers.get('x-integration-key') || '').trim();
  const authHeader = (request.headers.get('authorization') || '').trim();
  const bearerKey = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const providedKey = headerKey || bearerKey;

  if (!providedKey) {
    return NextResponse.json(
      { error: 'Missing integration authentication key.' },
      { status: 401 }
    );
  }

  const expectedBuf = Buffer.from(configuredKey, 'utf8');
  const providedBuf = Buffer.from(providedKey, 'utf8');

  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return NextResponse.json(
      { error: 'Invalid integration authentication key.' },
      { status: 403 }
    );
  }

  return null;
}

export function isValidObjectId(id: string): boolean {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
