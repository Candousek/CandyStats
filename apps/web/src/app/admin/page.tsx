import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BotAdminClient } from '@/components/bot-admin-client';
import { DashboardHeader } from '@/components/dashboard-header';
import { loadBotAdminOverview } from '@/lib/bot-admin';
import { getStatsRepository } from '@/lib/db';
import { getDictionary, getLocaleFromCookies } from '@/lib/i18n';
import { AccessError } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function BotAdminPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/');
  }

  const locale = await getLocaleFromCookies();
  const dict = getDictionary(locale);

  try {
    const overview = await loadBotAdminOverview({
      repo: getStatsRepository(),
      session,
    });

    return (
      <div>
        <DashboardHeader session={session} locale={locale} dict={dict} />
        <BotAdminClient initialOverview={overview} dict={dict} />
      </div>
    );
  } catch (err) {
    const status = err instanceof AccessError ? err.statusCode : 500;
    const message = err instanceof Error ? err.message : 'Unexpected error';

    return (
      <div>
        <DashboardHeader session={session} locale={locale} dict={dict} />
        <main className="container" style={{ paddingBlock: '2.5rem' }}>
          <div className="card card-padded stack-md" style={{ maxWidth: 480 }}>
            <div className="mono muted" style={{ fontSize: '0.8rem' }}>
              HTTP {status}
            </div>
            <p style={{ margin: 0 }}>{message}</p>
            <div>
              <Link href="/dashboard" className="btn">
                {dict.dashboard.backToServers}
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
