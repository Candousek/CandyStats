'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Locale } from '@candystats/shared';

export function LocaleToggle({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const switchTo = async (next: Locale) => {
    if (next === locale || pending) return;
    setPending(true);
    try {
      await fetch('/api/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: next }),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="segmented" role="group" aria-label="Language">
      <button
        type="button"
        className="segmented-item mono"
        data-active={locale === 'en'}
        disabled={pending}
        onClick={() => switchTo('en')}
      >
        EN
      </button>
      <button
        type="button"
        className="segmented-item mono"
        data-active={locale === 'cs'}
        disabled={pending}
        onClick={() => switchTo('cs')}
      >
        CS
      </button>
    </div>
  );
}
