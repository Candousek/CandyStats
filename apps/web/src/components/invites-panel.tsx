'use client';

import Link from 'next/link';
import type { GuildInviteSummary, TimeRange } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import { ExportButtons } from './export-buttons';
import { UserAvatar } from './guild-icon';

function formatLastUsed(ts: number | null, neverText: string): string {
  if (!ts) return neverText;
  return `${new Date(ts).toISOString().slice(0, 10)}`;
}

export function InvitesPanel({
  guildId,
  range,
  summary,
  dict,
}: {
  guildId: string;
  range: TimeRange;
  summary: GuildInviteSummary;
  dict: WebDictionary;
}) {
  const nowMs = Date.now();

  return (
    <section className="card card-padded stack-md">
      <div className="card-header" style={{ marginBottom: 0 }}>
        <div>
          <h2 className="card-title">{dict.dashboard.invites.title}</h2>
          <p className="card-subtitle mono">
            {summary.totalJoinsInRange.toLocaleString('en-US')} {dict.dashboard.invites.joinsInRange}{' '}
            · {summary.totalAllTimeUses.toLocaleString('en-US')}{' '}
            {dict.dashboard.invites.allTimeUses} · {summary.activeCodes}{' '}
            {dict.dashboard.invites.activeCodes}
          </p>
        </div>
        <ExportButtons
          guildId={guildId}
          dataset="invites"
          range={range}
          csvLabel={dict.dashboard.export.csv}
          jsonLabel={dict.dashboard.export.json}
        />
      </div>

      {summary.invites.length === 0 ? (
        <div className="muted" style={{ padding: '1.75rem 0', textAlign: 'center', fontSize: '0.84rem' }}>
          {dict.dashboard.invites.empty}
        </div>
      ) : (
        <div className="two-col-grid" style={{ alignItems: 'start' }}>
          <div
            tabIndex={0}
            role="region"
            aria-label={dict.dashboard.invites.title}
            className="table-wrapper"
            style={{ maxBlockSize: 320 }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>{dict.dashboard.invites.colCode}</th>
                  <th>{dict.dashboard.invites.colInviter}</th>
                  <th>{dict.dashboard.invites.colChannel}</th>
                  <th className="num-cell">{dict.dashboard.invites.colJoinsRange}</th>
                  <th className="num-cell">{dict.dashboard.invites.colTotalUses}</th>
                  <th>{dict.dashboard.invites.colStatus}</th>
                  <th className="num-cell">{dict.dashboard.invites.colLastUsed}</th>
                </tr>
              </thead>
              <tbody>
                {summary.invites.map((inv) => {
                  const expired = inv.expiresAt !== null && inv.expiresAt <= nowMs;
                  const statusLabel = inv.deleted
                    ? dict.dashboard.invites.statusDeleted
                    : expired
                      ? dict.dashboard.invites.statusExpired
                      : dict.dashboard.invites.statusActive;

                  const inviterLabel =
                    inv.inviterGlobalName ??
                    inv.inviterUsername ??
                    dict.dashboard.invites.unknownInviter;

                  return (
                    <tr key={inv.code}>
                      <th scope="row" className="mono">
                        {inv.code}
                      </th>
                      <td>
                        {inv.inviterId ? (
                          <Link
                            href={`/dashboard/${guildId}/users/${inv.inviterId}?range=${encodeURIComponent(range)}`}
                            className="row-link"
                          >
                            <UserAvatar
                              userId={inv.inviterId}
                              name={inviterLabel}
                              avatar={inv.inviterAvatar}
                              size={18}
                            />
                            <span>{inviterLabel}</span>
                          </Link>
                        ) : (
                          <span className="muted">{dict.dashboard.invites.unknownInviter}</span>
                        )}
                      </td>
                      <td className="mono">
                        {inv.channelId && inv.channelName ? (
                          <Link
                            href={`/dashboard/${guildId}/channels/${inv.channelId}?range=${encodeURIComponent(range)}`}
                            className="row-link"
                          >
                            #{inv.channelName}
                          </Link>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="num-cell mono">+{inv.joinsInRange}</td>
                      <td className="num-cell mono">
                        {inv.uses}/{inv.maxUses > 0 ? inv.maxUses : '∞'}
                      </td>
                      <td>
                        <span
                          className="badge mono"
                          style={{
                            color: inv.deleted
                              ? 'var(--accent-danger)'
                              : expired
                                ? 'var(--accent-warn)'
                                : 'var(--accent-voice)',
                          }}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="num-cell mono muted">
                        {formatLastUsed(inv.lastUsedAt, dict.dashboard.detail.never)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-label={dict.dashboard.invites.topInvitersTitle}
            className="table-wrapper"
            style={{ maxBlockSize: 320 }}
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{dict.dashboard.invites.topInvitersTitle}</th>
                  <th className="num-cell">{dict.dashboard.invites.colJoinsRange}</th>
                  <th className="num-cell">{dict.dashboard.invites.colTotalUses}</th>
                </tr>
              </thead>
              <tbody>
                {summary.topInviters.map((inviter) => {
                  const displayName = inviter.globalName ?? inviter.username;
                  return (
                    <tr key={inviter.userId}>
                      <td className="mono muted">#{String(inviter.rank).padStart(2, '0')}</td>
                      <th scope="row">
                        <Link
                          href={`/dashboard/${guildId}/users/${inviter.userId}?range=${encodeURIComponent(range)}`}
                          className="row-link"
                        >
                          <UserAvatar
                            userId={inviter.userId}
                            name={displayName}
                            avatar={inviter.avatar}
                            size={20}
                          />
                          <span>{displayName}</span>
                        </Link>
                      </th>
                      <td className="num-cell mono">+{inviter.joinsInRange}</td>
                      <td className="num-cell mono">{inviter.totalUses}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
