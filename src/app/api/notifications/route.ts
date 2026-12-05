import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { getCachedNotifications } from '@/lib/server-data';

export async function GET() {
  try {
    const alerts = await getCachedNotifications();
    console.log('[API][variants] GET /api/notifications -> getCachedNotifications', {
      alertCount: alerts.length,
    });
    return NextResponse.json(alerts);
  } catch (error) {
    return handleApiError(error);
  }
}
