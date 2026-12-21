import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const UNLOCK_COOKIE = 'stocks_unlocked';
const DEFAULT_PASSWORD = process.env.APP_UNLOCK_PASSWORD || '1958';

export async function GET() {
  const cookieStore = await cookies();
  const unlocked = cookieStore.get(UNLOCK_COOKIE)?.value === '1';
  return NextResponse.json({ unlocked });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const mode = body?.mode;

    if (mode === 'password') {
      const password = String(body?.password ?? '');
      if (password !== DEFAULT_PASSWORD) {
        return NextResponse.json({ error: 'Incorrect password.' }, { status: 401 });
      }
    } else if (mode === 'biometric') {
      const credentialId = String(body?.credentialId ?? '').trim();
      if (!credentialId) {
        return NextResponse.json({ error: 'Biometric verification failed.' }, { status: 401 });
      }
    } else {
      return NextResponse.json({ error: 'Invalid unlock method.' }, { status: 400 });
    }

    const response = NextResponse.json({ unlocked: true });
    response.cookies.set(UNLOCK_COOKIE, '1', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    return response;
  } catch {
    return NextResponse.json({ error: 'Failed to process unlock request.' }, { status: 400 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ unlocked: false });
  response.cookies.delete(UNLOCK_COOKIE);
  return response;
}
