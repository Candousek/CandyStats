import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { getStatsRepository } from '@/lib/db';
import {
  buildExportResponse,
  parseExportDataset,
  parseExportFormat,
} from '@/lib/export';
import { AccessError, parseRangeParam, parseSortByParam } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:export');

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
  const dataset = parseExportDataset(search.get('dataset'));
  const format = parseExportFormat(search.get('format'));
  const range = parseRangeParam(search.get('range'), '30d', search.get('from'), search.get('to'));
  const sortBy = parseSortByParam(search.get('sortBy'), 'messages');
  const rawChannelType = search.get('channelType');
  const channelType: 'all' | 'text' | 'voice' =
    rawChannelType === 'text' || rawChannelType === 'voice' ? rawChannelType : 'all';

  try {
    const out = await buildExportResponse({
      repo: getStatsRepository(),
      session,
      guildId,
      dataset,
      format,
      range,
      sortBy,
      channelType,
    });

    return new NextResponse(out.body, {
      status: 200,
      headers: {
        'Content-Type': out.contentType,
        'Content-Disposition': `attachment; filename="${out.filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to export stats', err, { guildId, dataset, format });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
