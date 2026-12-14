import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowRight, ExternalLink, Plus } from 'lucide-react';
import { DashboardHeader } from '@/components/dashboard-header';
import { GuildIcon } from '@/components/guild-icon';
import { getStatsRepository } from '@/lib/db';
import { buildBotInviteUrl } from '@/lib/discord-oauth';
import { getDictionary, getLocaleFromCookies } from '@/lib/i18n';
import { resolveGuildAccess } from '@/lib/rbac';
import { getServerSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function DashboardServerPickerPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/');
  }

  const locale = await getLocaleFromCookies();
  const dict = getDictionary(locale);
  const repo = getStatsRepository();

  const guildIds = session.guilds.map((g) => g.id);
  const trackedGuilds = await repo.listGuilds(guildIds);
  const sessionGuildMap = new Map(session.guilds.map((g) => [g.id, g]));
  const accessEntries = await Promise.all(
    trackedGuilds.map(async (guild) => {
      const membership = sessionGuildMap.get(guild.id);
      if (!membership) return [guild.id, false] as const;
      const access = await resolveGuildAccess({
        repo,
        session,
        sessionGuild: membership,
      });
      return [guild.id, access.canViewServer] as const;
    }),
  );
  const guildAdminViewMap = new Map(accessEntries);
  const botInviteUrl = buildBotInviteUrl();

  return (
    <div>
      <DashboardHeader session={session} locale={locale} dict={dict} />

      <main className="container stack-lg" style={{ paddingBlock: '1.75rem 3rem' }}>
        <div className="stack-sm">
          <h1 style={{ margin: 0, fontSize: '1.45rem', letterSpacing: '-0.02em' }}>
            {dict.servers.title}
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
            {dict.servers.subtitle}
          </p>
        </div>

        {trackedGuilds.length === 0 && (
          <div className="card card-padded muted" style={{ fontSize: '0.88rem' }}>
            {dict.servers.empty}
          </div>
        )}

        <div className="guild-grid">
          {trackedGuilds.map((guild) => {
            const membership = sessionGuildMap.get(guild.id);
            const isAdmin = Boolean(guildAdminViewMap.get(guild.id));
            const iconHashOrPath = guild.icon ?? membership?.icon ?? null;

            return (
              <Link
                key={guild.id}
                href={`/dashboard/${guild.id}`}
                className="card card-padded stack-md clickable-card"
              >
                <div className="row-between">
                  <div className="row-gap" style={{ gap: '0.65rem' }}>
                    <GuildIcon
                      guildId={guild.id}
                      name={guild.name}
                      icon={iconHashOrPath}
                      size={36}
                    />
                    <span style={{ fontWeight: 600, fontSize: '1rem' }}>{guild.name}</span>
                  </div>
                  <span
                    className={`badge mono ${isAdmin ? 'badge-admin' : 'badge-member'}`}
                  >
                    {isAdmin ? dict.nav.adminRole : dict.nav.memberRole}
                  </span>
                </div>

                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {isAdmin ? dict.servers.adminScopeNote : dict.servers.memberScopeNote}
                </div>

                <div className="row-between" style={{ marginTop: 'auto' }}>
                  <span className="muted mono" style={{ fontSize: '0.78rem' }}>
                    {guild.memberCount.toLocaleString('en-US')} {dict.servers.members}
                  </span>
                  <span className="row-gap" style={{ fontSize: '0.82rem', fontWeight: 500 }}>
                    <span>{dict.servers.openDashboard}</span>
                    <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            );
          })}

          {botInviteUrl ? (
            <a
              href={botInviteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="card-dashed stack-sm"
            >
              <div className="row-gap" style={{ gap: '0.65rem' }}>
                <span className="card-dashed-icon" aria-hidden="true">
                  <Plus size={18} />
                </span>
                <span style={{ fontWeight: 600, fontSize: '1rem' }}>
                  {dict.servers.addToServerTitle}
                </span>
              </div>
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {dict.servers.addToServerDesc}
              </div>
              <div
                className="row-gap muted"
                style={{ marginTop: 'auto', fontSize: '0.82rem', fontWeight: 500 }}
              >
                <span>{dict.servers.addToServerAction}</span>
                <ExternalLink size={13} />
              </div>
            </a>
          ) : (
            <div className="card-dashed card-dashed-disabled stack-sm" aria-disabled="true">
              <div className="row-gap" style={{ gap: '0.65rem' }}>
                <span className="card-dashed-icon" aria-hidden="true">
                  <Plus size={18} />
                </span>
                <span style={{ fontWeight: 600, fontSize: '1rem' }}>
                  {dict.servers.addToServerTitle}
                </span>
              </div>
              <div className="muted" style={{ fontSize: '0.82rem' }}>
                {dict.servers.addToServerDesc}
              </div>
              <div className="muted mono" style={{ marginTop: 'auto', fontSize: '0.74rem' }}>
                {dict.servers.addToServerMissingClientId}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
