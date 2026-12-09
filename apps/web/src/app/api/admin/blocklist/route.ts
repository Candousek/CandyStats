import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { blockGuildAsAdmin } from '@/lib/bot-admin';
import { getStatsRepository } from '@/lib/db';
import { AccessError } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:admin:blocklist');

export async function POST(req: NextRequest) {
  const session = await getServerSession();

  let body: { guildId?: unknown; reason?: unknown; disconnectNow?: unknown };
  try {
    body = (await req.json()) as { guildId?: unknown; reason?: unknown; disconnectNow?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (typeof body?.guildId !== 'string') {
    return NextResponse.json({ error: 'guildId must be a string.' }, { status: 400 });
  }

  try {
    const result = await blockGuildAsAdmin({
      repo: getStatsRepository(),
      session,
      guildId: body.guildId,
      reason: typeof body.reason === 'string' ? body.reason : null,
      disconnectNow: typeof body.disconnectNow === 'boolean' ? body.disconnectNow : true,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to block guild', err, { guildId: body.guildId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
