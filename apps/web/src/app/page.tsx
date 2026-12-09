import { redirect } from 'next/navigation';
import { BrandLogo } from '@/components/brand-logo';
import { LocaleToggle } from '@/components/locale-toggle';
import { LoginPanel } from '@/components/login-panel';
import { ThemeToggle } from '@/components/theme-toggle';
import { isDemoModeEnabled, isDiscordOAuthConfigured } from '@/lib/discord-oauth';
import { getDictionary, getLocaleFromCookies } from '@/lib/i18n';
import { getServerSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getServerSession();
  if (session) {
    redirect('/dashboard');
  }

  const locale = await getLocaleFromCookies();
  const dict = getDictionary(locale);
  const query = await searchParams;

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="site-header">
        <div className="container site-header-inner">
          <BrandLogo />
          <div className="header-actions">
            <LocaleToggle locale={locale} />
            <ThemeToggle label={dict.nav.switchTheme} />
          </div>
        </div>
      </header>

      <main
        className="container"
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingBlock: '2rem',
        }}
      >
        <LoginPanel
          oauthConfigured={isDiscordOAuthConfigured()}
          demoEnabled={isDemoModeEnabled()}
          errorCode={query.error}
          dict={dict}
        />
      </main>
    </div>
  );
}
