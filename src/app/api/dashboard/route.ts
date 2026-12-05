import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { getCachedDashboard } from '@/lib/server-data';

export async function GET() {
  try {
    const summary = await getCachedDashboard();
    console.log('[API][variants] GET /api/dashboard -> getCachedDashboard', {
      totalVariants: summary.totals.totalVariants,
    });
    return NextResponse.json(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
