import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import {
  exchangeDiscordCode,
  fetchDiscordProfileAndGuilds,
} from '@/lib/discord-oauth';
import {
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createServerSessionToken,
} from '@/lib/session';
import { getPublicOrigin, isHttpsRequest } from '@/lib/request-origin';

export const runtime = 'nodejs';
const logger = createLogger('web:auth:callback');

export async function GET(req: NextRequest) {
  const origin = getPublicOrigin(req);
  const oauthError = req.nextUrl.searchParams.get('error');
  if (oauthError) {
    logger.warn('Discord OAuth callback returned error parameter', { oauthError });
    return NextResponse.redirect(new URL('/?error=oauth_failed', origin));
  }

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const expectedState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !state || !expectedState || state !== expectedState) {
    logger.warn('Discord OAuth callback state validation failed', {
      hasCode: Boolean(code),
      hasState: Boolean(state),
      hasExpectedState: Boolean(expectedState),
      stateMatches: Boolean(state && expectedState && state === expectedState),
      host: req.headers.get('host'),
    });
    return NextResponse.redirect(new URL('/?error=invalid_state', origin));
  }

  try {
    const accessToken = await exchangeDiscordCode(code, origin);
    const { user, guilds } = await fetchDiscordProfileAndGuilds(accessToken);
    const token = await createServerSessionToken({ user, guilds, isDemo: false });

    const isHttps = isHttpsRequest(req);

    const res = NextResponse.redirect(new URL('/dashboard', origin));
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (err) {
    logger.error('Discord OAuth callback failed', err);
    return NextResponse.redirect(new URL('/?error=oauth_failed', origin));
  }
}
