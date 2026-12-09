import React from 'react';

export function BrandLogo({ size = 24 }: { size?: number }) {
  const logoSrc = process.env.NEXT_PUBLIC_LOGO_PATH || '/logo.svg';
  return (
    <span className="brand-link">
      <img
        src={logoSrc}
        alt="CandyStats"
        width={size}
        height={size}
        style={{ display: 'block', borderRadius: 6, flexShrink: 0 }}
      />
      <span>CandyStats</span>
    </span>
  );
}
