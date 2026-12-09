import { NextRequest, NextResponse } from 'next/server';
import { createLogger } from '@candystats/shared';
import { getStatsRepository } from '@/lib/db';
import {
  AccessError,
  loadGuildSettingsPayload,
  saveGuildSettingsPayload,
} from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const runtime = 'nodejs';
const logger = createLogger('web:api:settings');

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ guildId: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId } = await context.params;
  try {
    const payload = await loadGuildSettingsPayload({
      repo: getStatsRepository(),
      session,
      guildId,
    });
    return NextResponse.json(payload, { status: 200 });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to load guild settings', err, { guildId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ guildId: string }> },
) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { guildId } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const updated = await saveGuildSettingsPayload({
      repo: getStatsRepository(),
      session,
      guildId,
      input: body,
    });
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    if (err instanceof AccessError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    logger.error('Failed to save guild settings', err, { guildId });
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
