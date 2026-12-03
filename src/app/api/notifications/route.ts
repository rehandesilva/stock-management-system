import { NextResponse } from 'next/server';
import { handleApiError } from '@/lib/api-utils';
import { getCachedNotifications } from '@/lib/server-data';

export async function GET() {
  try {
    const alerts = await getCachedNotifications();
    return NextResponse.json(alerts);
  } catch (error) {
    return handleApiError(error);
  }
}
