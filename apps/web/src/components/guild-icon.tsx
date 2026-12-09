'use client';

import { useState } from 'react';
import {
  getInitials,
  resolveGuildIconUrl,
  resolveUserAvatarUrl,
} from '@/lib/discord-assets';

function AvatarBox({
  src,
  alt,
  fallback,
  size,
  round,
}: {
  src: string | null;
  alt: string;
  fallback: string;
  size: number;
  round: boolean;
}) {
  const [errored, setErrored] = useState(false);
  const radius = round ? '999px' : `${Math.max(6, Math.round(size * 0.22))}px`;

  if (src && !errored) {
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        onError={() => setErrored(true)}
        style={{
          width: size,
          height: size,
          borderRadius: radius,
          objectFit: 'cover',
          border: '1px solid var(--border)',
          flexShrink: 0,
          display: 'block',
        }}
      />
    );
  }

  return (
    <span
      aria-label={alt}
      className="mono"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        border: '1px solid var(--border-strong)',
        background: 'var(--surface-subtle)',
        color: 'var(--text)',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: Math.max(10, Math.round(size * 0.36)),
        fontWeight: 600,
        flexShrink: 0,
        userSelect: 'none',
      }}
    >
      {fallback}
    </span>
  );
}

export function GuildIcon({
  guildId,
  name,
  icon,
  size = 36,
}: {
  guildId: string;
  name: string;
  icon: string | null;
  size?: number;
}) {
  return (
    <AvatarBox
      src={resolveGuildIconUrl(guildId, icon)}
      alt={name}
      fallback={getInitials(name)}
      size={size}
      round={false}
    />
  );
}

export function UserAvatar({
  userId,
  name,
  avatar,
  size = 24,
}: {
  userId: string;
  name: string;
  avatar: string | null;
  size?: number;
}) {
  return (
    <AvatarBox
      src={resolveUserAvatarUrl(userId, avatar)}
      alt={name}
      fallback={getInitials(name)}
      size={size}
      round={true}
    />
  );
}
