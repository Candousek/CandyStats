import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { getStatsRepository } from '@/lib/db';
import { AccessError, loadUserDetailPayload, parseRangeParam } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:user-stats');

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ guildId: string; userId: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId, userId } = await context.params;
  const search = req.nextUrl.searchParams;
  const range = parseRangeParam(search.get('range'), '30d', search.get('from'), search.get('to'));

  try {
    const payload = await loadUserDetailPayload({
      repo: getStatsRepository(),
      session,
      guildId,
      userId,
      range,
    });
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to load user detail stats', err, { guildId, userId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
