import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { unblockGuildAsAdmin } from '@/lib/bot-admin';
import { getStatsRepository } from '@/lib/db';
import { AccessError } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:admin:unblock');

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ guildId: string }> },
) {
  const session = await getServerSession();
  const { guildId } = await context.params;

  try {
    const result = await unblockGuildAsAdmin({
      repo: getStatsRepository(),
      session,
      guildId,
    });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to unblock guild', err, { guildId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
