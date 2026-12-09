import { NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { loadBotAdminOverview } from '@/lib/bot-admin';
import { getStatsRepository } from '@/lib/db';
import { AccessError } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:admin:guilds');

export async function GET() {
  const session = await getServerSession();
  try {
    const overview = await loadBotAdminOverview({
      repo: getStatsRepository(),
      session,
    });
    return NextResponse.json(overview, { status: 200 });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to list bot admin guilds', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
