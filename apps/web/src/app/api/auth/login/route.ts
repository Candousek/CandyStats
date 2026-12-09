import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  buildDiscordAuthorizeUrl,
  isDiscordOAuthConfigured,
} from '@/lib/discord-oauth';
import { OAUTH_STATE_COOKIE_NAME } from '@/lib/session';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  if (!isDiscordOAuthConfigured()) {
    return NextResponse.redirect(new URL('/?error=oauth_unconfigured', req.url));
  }

  const state = randomBytes(16).toString('hex');
  const authorizeUrl = buildDiscordAuthorizeUrl(state, req.nextUrl.origin);
  const isHttps =
    req.nextUrl.protocol === 'https:' ||
    req.headers.get('x-forwarded-proto') === 'https';

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    path: '/',
    maxAge: 60 * 10,
  });
  return res;
}
