import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { getStatsRepository } from '@/lib/db';
import {
  AccessError,
  loadDashboardPayload,
  parseRangeParam,
  parseSortByParam,
} from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:guild-stats');

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ guildId: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId } = await context.params;
  const search = req.nextUrl.searchParams;
  const range = parseRangeParam(search.get('range'), '30d', search.get('from'), search.get('to'));
  const sortBy = parseSortByParam(search.get('sortBy'), 'messages');
  const rawChannelType = search.get('channelType');
  const channelType: 'all' | 'text' | 'voice' =
    rawChannelType === 'text' || rawChannelType === 'voice' ? rawChannelType : 'all';

  try {
    const payload = await loadDashboardPayload({
      repo: getStatsRepository(),
      session,
      guildId,
      range,
      sortBy,
      channelType,
    });
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to load guild stats', err, { guildId, userId: session.user.id });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
