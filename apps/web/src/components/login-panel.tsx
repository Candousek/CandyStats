'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { WebDictionary } from '@/lib/i18n';

export function LoginPanel({
  oauthConfigured,
  demoEnabled,
  errorCode,
  dict,
}: {
  oauthConfigured: boolean;
  demoEnabled: boolean;
  errorCode?: string;
  dict: WebDictionary;
}) {
  const router = useRouter();
  const [loadingPersona, setLoadingPersona] = useState<'admin' | 'member' | null>(null);

  const startDemo = async (persona: 'admin' | 'member') => {
    setLoadingPersona(persona);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona }),
      });
      if (res.ok) {
        router.push('/dashboard');
        router.refresh();
      }
    } finally {
      setLoadingPersona(null);
    }
  };

  return (
    <div className="card card-padded stack-md" style={{ maxWidth: 420, width: '100%' }}>
      <div className="stack-sm">
        <h1 style={{ margin: 0, fontSize: '1.3rem', letterSpacing: '-0.02em' }}>
          {dict.login.heading}
        </h1>
        <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
          {dict.login.subheading}
        </p>
      </div>

      {errorCode && (
        <div
          className="card-padded"
          style={{
            borderRadius: 6,
            border: '1px solid var(--accent-danger)',
            fontSize: '0.82rem',
            color: 'var(--accent-danger)',
          }}
        >
          {errorCode === 'oauth_unconfigured'
            ? dict.login.oauthUnconfigured
            : errorCode === 'invalid_state'
              ? dict.login.errorInvalidState
              : dict.login.errorGeneric}
        </div>
      )}

      {oauthConfigured ? (
        <a href="/api/auth/login" className="btn btn-discord" style={{ padding: '0.6rem 1rem' }}>
          {dict.login.discordButton}
        </a>
      ) : (
        <button type="button" className="btn btn-discord" disabled style={{ padding: '0.6rem 1rem' }}>
          {dict.login.discordButton}
        </button>
      )}

      {!oauthConfigured && (
        <div className="muted mono" style={{ fontSize: '0.74rem' }}>
          {dict.login.oauthUnconfigured}
        </div>
      )}

      {demoEnabled && (
        <div
          className="stack-sm"
          style={{
            borderTop: '1px solid var(--border)',
            paddingTop: '0.85rem',
          }}
        >
          <div
            className="muted"
            style={{
              fontSize: '0.72rem',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              fontWeight: 500,
            }}
          >
            {dict.login.demoHeading}
          </div>
          <div className="row-gap">
            <button
              type="button"
              className="btn"
              style={{ flex: 1 }}
              disabled={loadingPersona !== null}
              onClick={() => startDemo('admin')}
            >
              {dict.login.demoAdmin}
            </button>
            <button
              type="button"
              className="btn"
              style={{ flex: 1 }}
              disabled={loadingPersona !== null}
              onClick={() => startDemo('member')}
            >
              {dict.login.demoMember}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
