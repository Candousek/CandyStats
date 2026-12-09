import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, destroyServerSession } from '@/lib/session';
import { getPublicOrigin } from '@/lib/request-origin';

export const runtime = 'nodejs';

async function revokeRequestSession(req: NextRequest): Promise<void> {
  const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return;
  try {
    await destroyServerSession(raw);
  } catch {
    // Clearing the browser cookie still completes sign-out.
  }
}

async function clearAndRedirect(req: NextRequest) {
  await revokeRequestSession(req);
  const res = NextResponse.redirect(new URL('/', getPublicOrigin(req)));
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}

export async function GET(req: NextRequest) {
  return clearAndRedirect(req);
}

export async function POST(req: NextRequest) {
  await revokeRequestSession(req);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(SESSION_COOKIE_NAME);
  return res;
}
