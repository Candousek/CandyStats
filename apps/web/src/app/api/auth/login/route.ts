import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  buildDiscordAuthorizeUrl,
  isDiscordOAuthConfigured,
} from '@/lib/discord-oauth';
import { OAUTH_STATE_COOKIE_NAME } from '@/lib/session';

export const runtime = 'nodejs';

function isLoopbackHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function getLoopbackRedirectLoginUrl(req: NextRequest): string | null {
  const configuredRedirect = process.env.DISCORD_REDIRECT_URI?.trim();
  if (!configuredRedirect) return null;

  try {
    const redirectUrl = new URL(configuredRedirect);
    const reqHost =
      req.headers.get('x-forwarded-host') ||
      req.headers.get('host') ||
      req.nextUrl.host;
    const reqProto =
      req.headers.get('x-forwarded-proto') ||
      req.nextUrl.protocol.replace(/:$/, '');
    const reqParsed = new URL(`${reqProto}://${reqHost}`);

    if (
      isLoopbackHostname(reqParsed.hostname) &&
      isLoopbackHostname(redirectUrl.hostname) &&
      reqParsed.host !== redirectUrl.host &&
      reqParsed.port === redirectUrl.port &&
      reqProto === redirectUrl.protocol.replace(/:$/, '')
    ) {
      return `${redirectUrl.origin}/api/auth/login`;
    }
  } catch {
    return null;
  }

  return null;
}

export async function GET(req: NextRequest) {
  if (!isDiscordOAuthConfigured()) {
    return NextResponse.redirect(new URL('/?error=oauth_unconfigured', req.url));
  }

  const alignedLoginUrl = getLoopbackRedirectLoginUrl(req);
  if (alignedLoginUrl) {
    return NextResponse.redirect(alignedLoginUrl);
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
