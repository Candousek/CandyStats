'use client';

import { useMemo, useState } from 'react';
import { Hash, Plus, RotateCcw, Save, Volume2, X } from 'lucide-react';
import type { GuildRoleEntry, GuildSettings } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import type { GuildSettingsPayload } from '@/lib/rbac';

const VOICE_TYPES = new Set([2, 13]);
const SNOWFLAKE_RE = /^\d{5,32}$/;

function formatRoleHex(color: number): string {
  if (!color) return 'var(--text-muted)';
  return `#${color.toString(16).padStart(6, '0')}`;
}

function listsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((v, idx) => v === sortedB[idx]);
}

function isDirty(draft: GuildSettings, base: GuildSettings): boolean {
  return (
    draft.locale !== base.locale ||
    draft.trackMessages !== base.trackMessages ||
    draft.trackVoice !== base.trackVoice ||
    draft.trackReactions !== base.trackReactions ||
    draft.trackInvites !== base.trackInvites ||
    draft.ignoreAfkVoice !== base.ignoreAfkVoice ||
    !listsEqual(draft.ignoredChannelIds, base.ignoredChannelIds) ||
    !listsEqual(draft.ignoredRoleIds, base.ignoredRoleIds) ||
    !listsEqual(draft.adminRoleIds, base.adminRoleIds)
  );
}

type IdListField = 'ignoredChannelIds' | 'ignoredRoleIds' | 'adminRoleIds';

function RoleChecklistCard({
  title,
  hint,
  selectedIds,
  roles,
  t,
  onToggle,
  onAddCustom,
}: {
  title: string;
  hint: string;
  selectedIds: string[];
  roles: GuildRoleEntry[];
  t: WebDictionary['dashboard']['settings'];
  onToggle: (id: string) => void;
  onAddCustom: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [customId, setCustomId] = useState('');

  const knownIds = useMemo(() => new Set(roles.map((r) => r.id)), [roles]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter((r) => r.name.toLowerCase().includes(q) || r.id.includes(q));
  }, [roles, query]);
  const customIds = useMemo(
    () => selectedIds.filter((id) => !knownIds.has(id)),
    [selectedIds, knownIds],
  );

  return (
    <section className="card card-padded stack-md">
      <div className="row-between">
        <div>
          <h3 className="card-title">{title}</h3>
          <p className="card-subtitle">{hint}</p>
        </div>
        <span className="badge mono">{selectedIds.length}</span>
      </div>

      <input
        type="search"
        className="input"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t.searchRolesPlaceholder}
        aria-label={`${title}: ${t.searchRolesPlaceholder}`}
      />

      <div className="checklist-box">
        {filtered.length === 0 ? (
          <div className="muted" style={{ padding: '0.6rem', fontSize: '0.8rem' }}>
            {t.noRolesMatch}
          </div>
        ) : (
          filtered.map((role) => {
            const checked = selectedIds.includes(role.id);
            return (
              <label key={role.id} className="checklist-item" data-checked={checked}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(role.id)}
                />
                <span
                  className="role-dot"
                  style={{ backgroundColor: formatRoleHex(role.color) }}
                />
                <span style={{ fontSize: '0.82rem', fontWeight: 500 }}>@{role.name}</span>
                {role.managed && (
                  <span className="badge mono" style={{ fontSize: '0.68rem' }}>
                    {t.managedTag}
                  </span>
                )}
                <span className="muted mono" style={{ fontSize: '0.7rem', marginLeft: 'auto' }}>
                  {role.id}
                </span>
              </label>
            );
          })
        )}
      </div>

      <form
        className="row-gap"
        onSubmit={(e) => {
          e.preventDefault();
          const trimmed = customId.trim();
          if (!SNOWFLAKE_RE.test(trimmed)) return;
          onAddCustom(trimmed);
          setCustomId('');
        }}
      >
        <input
          type="text"
          className="input mono"
          style={{ flex: 1, minWidth: 0 }}
          value={customId}
          onChange={(e) => setCustomId(e.target.value)}
          placeholder={t.customRoleIdPlaceholder}
          aria-label={`${title}: ${t.customRoleIdPlaceholder}`}
        />
        <button
          type="submit"
          className="btn"
          disabled={!SNOWFLAKE_RE.test(customId.trim())}
        >
          <Plus size={14} />
          <span>{t.addCustomId}</span>
        </button>
      </form>

      {customIds.length > 0 && (
        <div className="stack-sm">
          <div className="muted" style={{ fontSize: '0.74rem' }}>
            {t.customIdsLabel}
          </div>
          <div className="row-gap">
            {customIds.map((id) => (
              <span key={id} className="badge mono row-gap" style={{ gap: '0.35rem' }}>
                <span>{id}</span>
                <button
                  type="button"
                  className="chip-remove"
                  onClick={() => onToggle(id)}
                  aria-label={`${t.remove} ${id}`}
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function SettingsPanel({
  guildId,
  initialData,
  dict,
  onSaved,
}: {
  guildId: string;
  initialData: GuildSettingsPayload;
  dict: WebDictionary;
  onSaved: (updated: GuildSettingsPayload) => void;
}) {
  const t = dict.dashboard.settings;
  const [savedSnapshot, setSavedSnapshot] = useState<GuildSettings>(initialData.settings);
  const [draft, setDraft] = useState<GuildSettings>(initialData.settings);
  const [channelQuery, setChannelQuery] = useState('');
  const [customChannelId, setCustomChannelId] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const dirty = useMemo(() => isDirty(draft, savedSnapshot), [draft, savedSnapshot]);

  const knownChannelIds = useMemo(
    () => new Set(initialData.channels.map((c) => c.id)),
    [initialData.channels],
  );

  const filteredChannels = useMemo(() => {
    const q = channelQuery.trim().toLowerCase();
    if (!q) return initialData.channels;
    return initialData.channels.filter(
      (c) => c.name.toLowerCase().includes(q) || c.id.includes(q),
    );
  }, [initialData.channels, channelQuery]);

  const customChannels = useMemo(
    () => draft.ignoredChannelIds.filter((id) => !knownChannelIds.has(id)),
    [draft.ignoredChannelIds, knownChannelIds],
  );

  const toggleId = (field: IdListField, id: string) => {
    setStatus(null);
    setDraft((prev) => {
      const exists = prev[field].includes(id);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== id) : [...prev[field], id],
      };
    });
  };

  const addCustom = (
    field: IdListField,
    rawValue: string,
    clear?: () => void,
  ) => {
    const trimmed = rawValue.trim();
    if (!SNOWFLAKE_RE.test(trimmed)) return;
    setStatus(null);
    setDraft((prev) =>
      prev[field].includes(trimmed)
        ? prev
        : { ...prev, [field]: [...prev[field], trimmed] },
    );
    clear?.();
  };

  const handleReset = () => {
    setDraft(savedSnapshot);
    setStatus(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/guilds/${encodeURIComponent(guildId)}/settings`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale: draft.locale,
          trackMessages: draft.trackMessages,
          trackVoice: draft.trackVoice,
          trackReactions: draft.trackReactions,
          trackInvites: draft.trackInvites,
          ignoreAfkVoice: draft.ignoreAfkVoice,
          ignoredChannelIds: draft.ignoredChannelIds,
          ignoredRoleIds: draft.ignoredRoleIds,
          adminRoleIds: draft.adminRoleIds,
        }),
      });
      const data = (await res.json()) as GuildSettingsPayload & { error?: string };
      if (!res.ok) {
        setStatus({ kind: 'err', text: data.error ?? t.errorNotice });
        return;
      }
      setSavedSnapshot(data.settings);
      setDraft(data.settings);
      onSaved(data);
      setStatus({ kind: 'ok', text: t.savedNotice });
    } catch {
      setStatus({ kind: 'err', text: t.errorNotice });
    } finally {
      setSaving(false);
    }
  };

  const toggleFlags: Array<{
    key: 'trackMessages' | 'trackVoice' | 'trackReactions' | 'trackInvites' | 'ignoreAfkVoice';
    label: string;
  }> = [
    { key: 'trackMessages', label: t.trackMessages },
    { key: 'trackVoice', label: t.trackVoice },
    { key: 'trackReactions', label: t.trackReactions },
    { key: 'trackInvites', label: t.trackInvites },
    { key: 'ignoreAfkVoice', label: t.ignoreAfkVoice },
  ];

  return (
    <div className="stack-lg">
      <section className="card card-padded stack-md">
        <div className="row-between">
          <div>
            <h2 className="card-title">{t.title}</h2>
            <p className="card-subtitle">{t.subtitle}</p>
          </div>
          <div className="row-gap">
            {dirty && (
              <span className="badge mono" style={{ color: 'var(--accent-warn)' }}>
                {t.unsavedNotice}
              </span>
            )}
            <button
              type="button"
              className="btn"
              disabled={!dirty || saving}
              onClick={handleReset}
            >
              <RotateCcw size={14} />
              <span>{t.resetButton}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!dirty || saving}
              onClick={handleSave}
            >
              <Save size={14} />
              <span>{saving ? t.savingButton : t.saveButton}</span>
            </button>
          </div>
        </div>

        <div aria-live="polite" style={{ minHeight: '1.25rem', fontSize: '0.8rem' }}>
          {status && (
            <span
              className="mono"
              style={{
                color: status.kind === 'ok' ? 'var(--accent-voice)' : 'var(--accent-danger)',
              }}
            >
              {status.text}
            </span>
          )}
        </div>

        <div className="two-col-grid">
          <div className="stack-sm">
            <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{t.botLocaleLabel}</div>
            <div className="muted" style={{ fontSize: '0.78rem' }}>
              {t.botLocaleHint}
            </div>
            <div className="segmented" style={{ width: 'fit-content' }}>
              <button
                type="button"
                className="segmented-item"
                data-active={draft.locale === 'en'}
                onClick={() => {
                  setStatus(null);
                  setDraft((prev) => ({ ...prev, locale: 'en' }));
                }}
              >
                {t.localeEn}
              </button>
              <button
                type="button"
                className="segmented-item"
                data-active={draft.locale === 'cs'}
                onClick={() => {
                  setStatus(null);
                  setDraft((prev) => ({ ...prev, locale: 'cs' }));
                }}
              >
                {t.localeCs}
              </button>
            </div>
          </div>

          <div className="stack-sm">
            <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{t.trackingSection}</div>
            <div className="stack-sm">
              {toggleFlags.map((item) => (
                <label key={item.key} className="check-row">
                  <input
                    type="checkbox"
                    checked={draft[item.key]}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setStatus(null);
                      setDraft((prev) => ({ ...prev, [item.key]: checked }));
                    }}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="two-col-grid">
        <section className="card card-padded stack-md">
          <div className="row-between">
            <div>
              <h3 className="card-title">{t.ignoredChannelsTitle}</h3>
              <p className="card-subtitle">{t.ignoredChannelsHint}</p>
            </div>
            <span className="badge mono">{draft.ignoredChannelIds.length}</span>
          </div>

          <input
            type="search"
            className="input"
            value={channelQuery}
            onChange={(e) => setChannelQuery(e.target.value)}
            placeholder={t.searchChannelsPlaceholder}
            aria-label={t.searchChannelsPlaceholder}
          />

          <div className="checklist-box">
            {filteredChannels.length === 0 ? (
              <div className="muted" style={{ padding: '0.6rem', fontSize: '0.8rem' }}>
                {t.noChannelsMatch}
              </div>
            ) : (
              filteredChannels.map((ch) => {
                const checked = draft.ignoredChannelIds.includes(ch.id);
                const isVoice = VOICE_TYPES.has(ch.type);
                return (
                  <label key={ch.id} className="checklist-item" data-checked={checked}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleId('ignoredChannelIds', ch.id)}
                    />
                    {isVoice ? (
                      <Volume2 size={14} className="muted" />
                    ) : (
                      <Hash size={14} className="muted" />
                    )}
                    <span className="mono" style={{ fontSize: '0.8rem' }}>
                      {ch.name}
                    </span>
                    <span className="muted mono" style={{ fontSize: '0.7rem', marginLeft: 'auto' }}>
                      {ch.id}
                    </span>
                  </label>
                );
              })
            )}
          </div>

          <form
            className="row-gap"
            onSubmit={(e) => {
              e.preventDefault();
              addCustom('ignoredChannelIds', customChannelId, () => setCustomChannelId(''));
            }}
          >
            <input
              type="text"
              className="input mono"
              style={{ flex: 1, minWidth: 0 }}
              value={customChannelId}
              onChange={(e) => setCustomChannelId(e.target.value)}
              placeholder={t.customChannelIdPlaceholder}
              aria-label={t.customChannelIdPlaceholder}
            />
            <button
              type="submit"
              className="btn"
              disabled={!SNOWFLAKE_RE.test(customChannelId.trim())}
            >
              <Plus size={14} />
              <span>{t.addCustomId}</span>
            </button>
          </form>

          {customChannels.length > 0 && (
            <div className="stack-sm">
              <div className="muted" style={{ fontSize: '0.74rem' }}>
                {t.customIdsLabel}
              </div>
              <div className="row-gap">
                {customChannels.map((id) => (
                  <span key={id} className="badge mono row-gap" style={{ gap: '0.35rem' }}>
                    <span>{id}</span>
                    <button
                      type="button"
                      className="chip-remove"
                      onClick={() => toggleId('ignoredChannelIds', id)}
                      aria-label={`${t.remove} ${id}`}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        <RoleChecklistCard
          title={t.ignoredRolesTitle}
          hint={t.ignoredRolesHint}
          selectedIds={draft.ignoredRoleIds}
          roles={initialData.roles}
          t={t}
          onToggle={(id) => toggleId('ignoredRoleIds', id)}
          onAddCustom={(id) => addCustom('ignoredRoleIds', id)}
        />
      </div>

      <RoleChecklistCard
        title={t.adminRolesTitle}
        hint={t.adminRolesHint}
        selectedIds={draft.adminRoleIds}
        roles={initialData.roles}
        t={t}
        onToggle={(id) => toggleId('adminRoleIds', id)}
        onAddCustom={(id) => addCustom('adminRoleIds', id)}
      />
    </div>
  );
}
