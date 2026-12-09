'use client';

import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';

const GA_MEASUREMENT_ID_RE = /^G-[A-Z0-9]{4,20}$/i;

export function normalizeGaMeasurementId(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!GA_MEASUREMENT_ID_RE.test(trimmed)) return null;
  return trimmed.toUpperCase();
}

function GaRouteTracker({ gaId }: { gaId: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams?.toString();

  useEffect(() => {
    const gtag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
    if (typeof gtag !== 'function') return;
    const pagePath = search ? `${pathname}?${search}` : pathname;
    gtag('config', gaId, { page_path: pagePath });
  }, [gaId, pathname, search]);

  return null;
}

export function GoogleAnalytics({
  measurementId,
}: {
  measurementId?: string | null;
}) {
  const gaId = normalizeGaMeasurementId(measurementId);
  if (!gaId) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`}
        strategy="afterInteractive"
      />
      <Script id="google-analytics-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          window.gtag = gtag;
          gtag('js', new Date());
          gtag('config', '${gaId}');
        `}
      </Script>
      <Suspense fallback={null}>
        <GaRouteTracker gaId={gaId} />
      </Suspense>
    </>
  );
}
