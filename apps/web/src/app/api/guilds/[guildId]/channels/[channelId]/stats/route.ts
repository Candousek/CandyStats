import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { getStatsRepository } from '@/lib/db';
import {
  AccessError,
  loadChannelDetailPayload,
  parseRangeParam,
  parseSortByParam,
} from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:channel-stats');

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ guildId: string; channelId: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId, channelId } = await context.params;
  const search = req.nextUrl.searchParams;
  const range = parseRangeParam(search.get('range'), '30d', search.get('from'), search.get('to'));
  const sortBy = parseSortByParam(search.get('sortBy'), 'messages');

  try {
    const payload = await loadChannelDetailPayload({
      repo: getStatsRepository(),
      session,
      guildId,
      channelId,
      range,
      sortBy,
    });
    return NextResponse.json(payload);
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to load channel detail stats', err, { guildId, channelId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
