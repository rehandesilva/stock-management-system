import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { getCachedDashboard } from '@/lib/server-data';

export async function GET() {
  try {
    const summary = await getCachedDashboard();
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
