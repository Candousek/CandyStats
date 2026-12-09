import { NextRequest, NextResponse } from 'next/server';
import { getStatsRepository } from '@/lib/db';
import { buildDemoSession, isDemoModeEnabled } from '@/lib/discord-oauth';
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createServerSessionToken,
} from '@/lib/session';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  if (!isDemoModeEnabled()) {
    return NextResponse.json({ error: 'Demo mode is disabled' }, { status: 403 });
  }

  let persona: 'admin' | 'member' = 'admin';
  try {
    const body = (await req.json()) as { persona?: string };
    if (body?.persona === 'member') persona = 'member';
  } catch {
    // default to admin
  }

  const repo = getStatsRepository();
  const sessionData = await buildDemoSession(persona, repo);
  const token = await createServerSessionToken(sessionData, repo);

  const isHttps =
    req.nextUrl.protocol === 'https:' ||
    req.headers.get('x-forwarded-proto') === 'https';

  const res = NextResponse.json({ ok: true, redirectTo: '/dashboard', persona });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
  return res;
}
