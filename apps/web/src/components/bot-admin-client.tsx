'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, LogOut, ShieldAlert } from 'lucide-react';
import { formatMinutes } from '@candystats/shared';
import type { BotAdminOverviewPayload, DisconnectMode } from '@/lib/bot-admin';
import type { WebDictionary } from '@/lib/i18n';
import { GuildIcon } from './guild-icon';
import { KpiCard } from './kpi-card';

const SNOWFLAKE_RE = /^\d{5,32}$/;

function formatUtc(ts: number): string {
  return `${new Date(ts).toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export function BotAdminClient({
  initialOverview,
  dict,
}: {
  initialOverview: BotAdminOverviewPayload;
  dict: WebDictionary;
}) {
  const t = dict.admin;
  const [overview, setOverview] = useState<BotAdminOverviewPayload>(initialOverview);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmLeaveId, setConfirmLeaveId] = useState<string | null>(null);
  const [blockTarget, setBlockTarget] = useState<{ id: string; name: string } | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [disconnectOnBlock, setDisconnectOnBlock] = useState(true);
  const [manualGuildId, setManualGuildId] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const filteredGuilds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return overview.guilds;
    return overview.guilds.filter(
      (g) => g.name.toLowerCase().includes(q) || g.id.includes(q),
    );
  }, [overview.guilds, query]);

  const connectedCount = useMemo(
    () => overview.guilds.filter((g) => g.botPresent && !g.blocked).length,
    [overview.guilds],
  );
  const totalMembers = useMemo(
    () =>
      overview.guilds
        .filter((g) => g.botPresent)
        .reduce((sum, g) => sum + g.memberCount, 0),
    [overview.guilds],
  );

  const disconnectNotice = (mode: DisconnectMode): string => {
    if (mode === 'discord') return t.msgDisconnectedDiscord;
    if (mode === 'demo') return t.msgDisconnectedDemo;
    return t.msgDisconnectedQueued;
  };

  const handleDisconnect = async (guildId: string) => {
    setBusyId(guildId);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/guilds/${encodeURIComponent(guildId)}/leave`, {
        method: 'POST',
      });
      const data = (await res.json()) as {
        mode?: DisconnectMode;
        overview?: BotAdminOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.overview) {
        setNotice({ kind: 'err', text: data.error ?? t.msgError });
        return;
      }
      setOverview(data.overview);
      setConfirmLeaveId(null);
      setNotice({ kind: 'ok', text: disconnectNotice(data.mode ?? 'queued') });
    } catch {
      setNotice({ kind: 'err', text: t.msgError });
    } finally {
      setBusyId(null);
    }
  };

  const handleBlock = async (guildId: string, reason: string, disconnectNow: boolean) => {
    setBusyId(guildId);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/blocklist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guildId,
          reason: reason.trim() || undefined,
          disconnectNow,
        }),
      });
      const data = (await res.json()) as {
        overview?: BotAdminOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.overview) {
        setNotice({ kind: 'err', text: data.error ?? t.msgError });
        return;
      }
      setOverview(data.overview);
      setBlockTarget(null);
      setBlockReason('');
      setManualGuildId('');
      setManualReason('');
      setNotice({ kind: 'ok', text: t.msgBlocked });
    } catch {
      setNotice({ kind: 'err', text: t.msgError });
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (guildId: string) => {
    setBusyId(guildId);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/blocklist/${encodeURIComponent(guildId)}`, {
        method: 'DELETE',
      });
      const data = (await res.json()) as {
        overview?: BotAdminOverviewPayload;
        error?: string;
      };
      if (!res.ok || !data.overview) {
        setNotice({ kind: 'err', text: data.error ?? t.msgError });
        return;
      }
      setOverview(data.overview);
      setNotice({ kind: 'ok', text: t.msgUnblocked });
    } catch {
      setNotice({ kind: 'err', text: t.msgError });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main className="container stack-lg" style={{ paddingBlock: '1.5rem 3rem' }}>
      <div className="stack-sm">
        <h1 style={{ margin: 0, fontSize: '1.45rem', letterSpacing: '-0.02em' }}>{t.title}</h1>
        <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
          {t.subtitle}
        </p>
      </div>

      {!overview.ownerIdsConfigured && (
        <div
          className="card card-padded row-gap muted"
          style={{ fontSize: '0.8rem', background: 'var(--surface-subtle)' }}
        >
          <ShieldAlert size={15} />
          <span>{t.ownerNoteDemo}</span>
        </div>
      )}

      <section className="kpi-grid">
        <KpiCard
          label={t.kpiTotalServers}
          value={overview.guilds.length.toLocaleString('en-US')}
        />
        <KpiCard label={t.kpiConnected} value={connectedCount.toLocaleString('en-US')} />
        <KpiCard
          label={t.kpiBlocked}
          value={overview.blocklist.length.toLocaleString('en-US')}
        />
        <KpiCard label={t.kpiMembers} value={totalMembers.toLocaleString('en-US')} />
      </section>

      {notice && (
        <div
          aria-live="polite"
          className="card card-padded mono"
          style={{
            fontSize: '0.82rem',
            color: notice.kind === 'ok' ? 'var(--accent-voice)' : 'var(--accent-danger)',
          }}
        >
          {notice.text}
        </div>
      )}

      {blockTarget && (
        <section className="card card-padded stack-md" style={{ borderColor: 'var(--accent-danger)' }}>
          <div className="row-between">
            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
              {t.blockTargetPrefix} {blockTarget.name}{' '}
              <span className="muted mono" style={{ fontSize: '0.78rem' }}>
                ({blockTarget.id})
              </span>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setBlockTarget(null);
                setBlockReason('');
              }}
            >
              {t.cancel}
            </button>
          </div>
          <form
            className="row-gap"
            onSubmit={(e) => {
              e.preventDefault();
              handleBlock(blockTarget.id, blockReason, disconnectOnBlock);
            }}
          >
            <input
              type="text"
              className="input"
              style={{ flex: 1 }}
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder={t.reasonPlaceholder}
              maxLength={200}
            />
            <label className="check-row" style={{ fontSize: '0.8rem' }}>
              <input
                type="checkbox"
                checked={disconnectOnBlock}
                onChange={(e) => setDisconnectOnBlock(e.target.checked)}
              />
              <span>{t.alsoDisconnect}</span>
            </label>
            <button
              type="submit"
              className="btn"
              style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
              disabled={busyId === blockTarget.id}
            >
              <Ban size={13} />
              <span>{t.confirmBlock}</span>
            </button>
          </form>
        </section>
      )}

      <section className="card card-padded stack-md">
        <div className="card-header" style={{ marginBottom: 0 }}>
          <h2 className="card-title">{t.allServersTitle}</h2>
          <input
            type="search"
            className="input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
          />
        </div>

        {filteredGuilds.length === 0 ? (
          <div className="muted" style={{ fontSize: '0.84rem' }}>
            {t.emptyServers}
          </div>
        ) : (
          <div tabIndex={0} role="region" aria-label={t.allServersTitle} className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.colServer}</th>
                  <th className="num-cell">{t.colMembers}</th>
                  <th className="num-cell">{t.colMessages30d}</th>
                  <th className="num-cell">{t.colVoice30d}</th>
                  <th>{t.colStatus}</th>
                  <th>{t.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {filteredGuilds.map((g) => {
                  const statusText = g.blocked
                    ? t.statusBlocked
                    : !g.botPresent
                      ? t.statusDisconnected
                      : g.leaveRequestedAt
                        ? t.statusQueued
                        : t.statusConnected;
                  const statusColor = g.blocked
                    ? 'var(--accent-danger)'
                    : !g.botPresent || g.leaveRequestedAt
                      ? 'var(--accent-warn)'
                      : 'var(--accent-voice)';

                  return (
                    <tr key={g.id}>
                      <th scope="row">
                        <div className="row-gap" style={{ gap: '0.5rem' }}>
                          <GuildIcon guildId={g.id} name={g.name} icon={g.icon} size={22} />
                          <div>
                            <div style={{ fontWeight: 500 }}>{g.name}</div>
                            <div className="muted mono" style={{ fontSize: '0.72rem' }}>
                              {g.id}
                            </div>
                          </div>
                        </div>
                      </th>
                      <td className="num-cell mono">{g.memberCount.toLocaleString('en-US')}</td>
                      <td className="num-cell mono">{g.messages30d.toLocaleString('en-US')}</td>
                      <td className="num-cell mono">{formatMinutes(g.voiceMinutes30d)}</td>
                      <td>
                        <span className="badge mono" style={{ color: statusColor }}>
                          {statusText}
                        </span>
                      </td>
                      <td>
                        <div className="row-gap" style={{ gap: '0.35rem' }}>
                          {!g.blocked && g.botPresent && (
                            <Link
                              href={`/dashboard/${g.id}`}
                              className="btn"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.74rem' }}
                            >
                              {t.openLink}
                            </Link>
                          )}

                          {g.botPresent && !g.leaveRequestedAt && (
                            confirmLeaveId === g.id ? (
                              <>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{
                                    padding: '0.25rem 0.5rem',
                                    fontSize: '0.74rem',
                                    borderColor: 'var(--accent-warn)',
                                    color: 'var(--accent-warn)',
                                  }}
                                  disabled={busyId === g.id}
                                  onClick={() => handleDisconnect(g.id)}
                                >
                                  {t.confirmDisconnect}
                                </button>
                                <button
                                  type="button"
                                  className="btn"
                                  style={{ padding: '0.25rem 0.5rem', fontSize: '0.74rem' }}
                                  onClick={() => setConfirmLeaveId(null)}
                                >
                                  {t.cancel}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn"
                                style={{ padding: '0.25rem 0.5rem', fontSize: '0.74rem' }}
                                disabled={busyId === g.id}
                                onClick={() => setConfirmLeaveId(g.id)}
                              >
                                <LogOut size={12} />
                                <span>{t.disconnect}</span>
                              </button>
                            )
                          )}

                          {g.blocked ? (
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '0.25rem 0.5rem', fontSize: '0.74rem' }}
                              disabled={busyId === g.id}
                              onClick={() => handleUnblock(g.id)}
                            >
                              <CheckCircle2 size={12} />
                              <span>{t.unblock}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn"
                              style={{
                                padding: '0.25rem 0.5rem',
                                fontSize: '0.74rem',
                                color: 'var(--accent-danger)',
                              }}
                              disabled={busyId === g.id}
                              onClick={() => {
                                setBlockTarget({ id: g.id, name: g.name });
                                setBlockReason('');
                                setDisconnectOnBlock(true);
                              }}
                            >
                              <Ban size={12} />
                              <span>{t.block}</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card card-padded stack-md">
        <div>
          <h2 className="card-title">{t.blocklistTitle}</h2>
          <p className="card-subtitle">{t.blocklistSubtitle}</p>
        </div>

        <form
          className="row-gap"
          onSubmit={(e) => {
            e.preventDefault();
            if (!SNOWFLAKE_RE.test(manualGuildId.trim())) return;
            handleBlock(manualGuildId.trim(), manualReason, true);
          }}
        >
          <input
            type="text"
            className="input mono"
            value={manualGuildId}
            onChange={(e) => setManualGuildId(e.target.value)}
            placeholder={t.manualGuildPlaceholder}
            aria-label={t.manualGuildPlaceholder}
          />
          <input
            type="text"
            className="input"
            style={{ flex: 1 }}
            value={manualReason}
            onChange={(e) => setManualReason(e.target.value)}
            placeholder={t.reasonPlaceholder}
            maxLength={200}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!SNOWFLAKE_RE.test(manualGuildId.trim()) || busyId !== null}
          >
            <Ban size={14} />
            <span>{t.addToBlocklist}</span>
          </button>
        </form>

        {overview.blocklist.length === 0 ? (
          <div className="muted" style={{ fontSize: '0.84rem' }}>
            {t.emptyBlocklist}
          </div>
        ) : (
          <div tabIndex={0} role="region" aria-label={t.blocklistTitle} className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t.colServer}</th>
                  <th>{t.colReason}</th>
                  <th className="num-cell">{t.colBlockedAt}</th>
                  <th>{t.colActions}</th>
                </tr>
              </thead>
              <tbody>
                {overview.blocklist.map((entry) => (
                  <tr key={entry.guildId}>
                    <th scope="row">
                      <div style={{ fontWeight: 500 }}>{entry.guildName ?? '—'}</div>
                      <div className="muted mono" style={{ fontSize: '0.72rem' }}>
                        {entry.guildId}
                      </div>
                    </th>
                    <td className="muted">{entry.reason ?? t.noReason}</td>
                    <td className="num-cell mono muted">{formatUtc(entry.blockedAt)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn"
                        style={{ padding: '0.25rem 0.5rem', fontSize: '0.74rem' }}
                        disabled={busyId === entry.guildId}
                        onClick={() => handleUnblock(entry.guildId)}
                      >
                        <CheckCircle2 size={12} />
                        <span>{t.unblock}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
