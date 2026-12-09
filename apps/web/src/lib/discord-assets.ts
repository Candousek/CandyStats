export function resolveGuildIconUrl(guildId: string, icon: string | null): string | null {
  if (!icon) return null;
  if (icon.startsWith('/') || icon.startsWith('http://') || icon.startsWith('https://')) {
    return icon;
  }
  const ext = icon.startsWith('a_') ? 'gif' : 'webp';
  return `https://cdn.discordapp.com/icons/${guildId}/${icon}.${ext}?size=128`;
}

export function resolveUserAvatarUrl(userId: string, avatar: string | null): string | null {
  if (!avatar) return null;
  if (avatar.startsWith('/') || avatar.startsWith('http://') || avatar.startsWith('https://')) {
    return avatar;
  }
  const ext = avatar.startsWith('a_') ? 'gif' : 'webp';
  return `https://cdn.discordapp.com/avatars/${userId}/${avatar}.${ext}?size=128`;
}

export function resolveEmojiUrl(emojiId: string | null, animated = false): string | null {
  if (!emojiId) return null;
  const ext = animated ? 'gif' : 'webp';
  return `https://cdn.discordapp.com/emojis/${emojiId}.${ext}?size=48`;
}

export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}
