import { NextRequest, NextResponse } from 'next/server';
import { LOCALE_COOKIE_NAME } from '@/lib/session';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let locale: 'en' | 'cs' = 'en';
  try {
    const body = (await req.json()) as { locale?: string };
    if (body?.locale === 'cs') locale = 'cs';
  } catch {
    // default 'en'
  }

  const res = NextResponse.json({ ok: true, locale });
  res.cookies.set(LOCALE_COOKIE_NAME, locale, {
    httpOnly: false,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
