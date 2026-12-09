import Link from 'next/link';
import { LogOut, Shield } from 'lucide-react';
import type { Locale } from '@candystats/shared';
import type { WebDictionary } from '@/lib/i18n';
import { isBotAdmin, type UserSession } from '@/lib/session';
import { BrandLogo } from './brand-logo';
import { LocaleToggle } from './locale-toggle';
import { ThemeToggle } from './theme-toggle';

export function DashboardHeader({
  session,
  locale,
  dict,
}: {
  session: UserSession;
  locale: Locale;
  dict: WebDictionary;
}) {
  const displayName = session.user.globalName ?? session.user.username;
  const botAdmin = isBotAdmin(session);

  return (
    <header className="site-header">
      <div className="container site-header-inner">
        <div className="row-gap" style={{ gap: '1rem' }}>
          <Link href="/dashboard">
            <BrandLogo />
          </Link>
          <Link href="/dashboard" className="btn" style={{ padding: '0.3rem 0.65rem' }}>
            {dict.nav.servers}
          </Link>
          {botAdmin && (
            <Link href="/admin" className="btn" style={{ padding: '0.3rem 0.65rem' }}>
              <Shield size={13} />
              <span>{dict.nav.botAdmin}</span>
            </Link>
          )}
        </div>

        <div className="header-actions">
          <div className="row-gap">
            {session.isDemo && <span className="badge mono">{dict.nav.demoBadge}</span>}
            <span className="mono" style={{ fontSize: '0.82rem' }}>
              {displayName}
            </span>
          </div>
          <LocaleToggle locale={locale} />
          <ThemeToggle label={dict.nav.switchTheme} />
          <a href="/api/auth/logout" className="btn" aria-label={dict.nav.signOut}>
            <LogOut size={14} />
            <span>{dict.nav.signOut}</span>
          </a>
        </div>
      </div>
    </header>
  );
}
