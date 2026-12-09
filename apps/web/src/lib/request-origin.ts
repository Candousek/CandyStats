import type { NextRequest } from 'next/server';

function firstHeaderToken(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(',')[0]?.trim();
  return first ? first : null;
}

/**
 * Detects whether the client-facing request arrived over HTTPS, honoring
 * reverse-proxy headers such as `X-Forwarded-Proto` set by Nginx.
 */
export function isHttpsRequest(req: NextRequest): boolean {
  const forwardedProto = firstHeaderToken(req.headers.get('x-forwarded-proto'))?.toLowerCase();
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  return req.nextUrl.protocol === 'https:';
}

/**
 * Resolves the public origin (`scheme://host`) seen by the browser behind a
 * reverse proxy so OAuth redirects stay on the external domain instead of an
 * internal `127.0.0.1` or container hostname.
 */
export function getPublicOrigin(req: NextRequest): string {
  const rawProto = firstHeaderToken(req.headers.get('x-forwarded-proto'))?.toLowerCase();
  const proto =
    rawProto === 'https' || rawProto === 'http'
      ? rawProto
      : req.nextUrl.protocol.replace(/:$/, '');

  const host =
    firstHeaderToken(req.headers.get('x-forwarded-host')) ||
    firstHeaderToken(req.headers.get('host')) ||
    req.nextUrl.host;

  if (!host) {
    return req.nextUrl.origin;
  }

  try {
    return new URL(`${proto}://${host}`).origin;
  } catch {
    return req.nextUrl.origin;
  }
}
