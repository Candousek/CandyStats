import { cookies } from 'next/headers';
import type { Locale } from '@candystats/shared';
import { LOCALE_COOKIE_NAME } from './session.js';

export interface WebDictionary {
  appName: string;
  nav: {
    servers: string;
    botAdmin: string;
    signOut: string;
    demoBadge: string;
    switchTheme: string;
    adminRole: string;
    memberRole: string;
  };
  login: {
    heading: string;
    subheading: string;
    discordButton: string;
    oauthUnconfigured: string;
    demoHeading: string;
    demoAdmin: string;
    demoMember: string;
    errorInvalidState: string;
    errorGeneric: string;
  };
  servers: {
    title: string;
    subtitle: string;
    empty: string;
    members: string;
    openDashboard: string;
    adminScopeNote: string;
    memberScopeNote: string;
    addToServerTitle: string;
    addToServerDesc: string;
    addToServerAction: string;
    addToServerMissingClientId: string;
  };
  dashboard: {
    backToServers: string;
    tabServer: string;
    tabPersonal: string;
    tabSettings: string;
    memberNotice: string;
    noPersonalStats: string;
    ranges: {
      '7d': string;
      '30d': string;
      '90d': string;
      '1y': string;
      all: string;
      custom: string;
      from: string;
      to: string;
      apply: string;
      invalidCustomRange: string;
    };
    kpi: {
      messages: string;
      voiceTime: string;
      reactions: string;
      activeUsers: string;
      activeChannels: string;
      wordsAvg: string;
      reactionsFiles: string;
      rank: string;
      streak: string;
      activeDays: string;
      dailyAvg: string;
      sessions: string;
      bestStreak: string;
    };
    charts: {
      activityTitle: string;
      messagesLabel: string;
      voiceLabel: string;
      reactionsLabel: string;
      bothLabel: string;
      channelsTitle: string;
      allChannels: string;
      textChannels: string;
      voiceChannels: string;
      heatmapTitle: string;
      heatmapSubtitle: string;
      growthTitle: string;
      joins: string;
      leaves: string;
      noData: string;
    };
    leaderboard: {
      title: string;
      searchPlaceholder: string;
      sortMessages: string;
      sortVoice: string;
      sortReactions: string;
      colRank: string;
      colUser: string;
      colMessages: string;
      colVoice: string;
      colReactions: string;
      colActiveDays: string;
      colStreak: string;
      empty: string;
    };
    channelsTable: {
      colChannel: string;
      colShare: string;
      colMessages: string;
      colVoice: string;
      colReactions: string;
      empty: string;
    };
    personal: {
      favoriteText: string;
      favoriteVoice: string;
      none: string;
      myChannelsTitle: string;
    };
    retention: {
      title: string;
      lastCompaction: string;
      neverRan: string;
      policySummary: string;
    };
    detail: {
      backToGuild: string;
      userChannelsTitle: string;
      reactionsGiven: string;
      attachmentsShared: string;
      lastMessage: string;
      lastVoice: string;
      never: string;
      tabChannel: string;
      tabPersonalChannel: string;
      shareOfServer: string;
      topContributors: string;
      channelHeatmapTitle: string;
      memberChannelNotice: string;
      textChannelBadge: string;
      voiceChannelBadge: string;
      deletedTag: string;
    };
    deltas: {
      vsPrevious: string;
      previousValue: string;
    };
    export: {
      csv: string;
      json: string;
      activityCsv: string;
      activityJson: string;
      channelsCsv: string;
      channelsJson: string;
      leaderboardCsv: string;
      leaderboardJson: string;
      personalCsv: string;
      personalJson: string;
    };
    invites: {
      title: string;
      topInvitersTitle: string;
      joinsInRange: string;
      allTimeUses: string;
      activeCodes: string;
      colCode: string;
      colInviter: string;
      colChannel: string;
      colJoinsRange: string;
      colTotalUses: string;
      colStatus: string;
      colLastUsed: string;
      statusActive: string;
      statusExpired: string;
      statusDeleted: string;
      empty: string;
      unknownInviter: string;
    };
    settings: {
      title: string;
      subtitle: string;
      botLocaleLabel: string;
      botLocaleHint: string;
      localeEn: string;
      localeCs: string;
      trackingSection: string;
      trackMessages: string;
      trackVoice: string;
      trackReactions: string;
      trackInvites: string;
      ignoreAfkVoice: string;
      ignoredChannelsTitle: string;
      ignoredChannelsHint: string;
      ignoredRolesTitle: string;
      ignoredRolesHint: string;
      adminRolesTitle: string;
      adminRolesHint: string;
      searchChannelsPlaceholder: string;
      searchRolesPlaceholder: string;
      noChannelsMatch: string;
      noRolesMatch: string;
      customChannelIdPlaceholder: string;
      customRoleIdPlaceholder: string;
      addCustomId: string;
      customIdsLabel: string;
      remove: string;
      managedTag: string;
      saveButton: string;
      savingButton: string;
      resetButton: string;
      savedNotice: string;
      errorNotice: string;
      unsavedNotice: string;
    };
    emojis: {
      title: string;
      personalTitle: string;
      channelTitle: string;
      empty: string;
      users: string;
    };
  };
  admin: {
    title: string;
    subtitle: string;
    ownerNoteDemo: string;
    kpiTotalServers: string;
    kpiConnected: string;
    kpiBlocked: string;
    kpiMembers: string;
    allServersTitle: string;
    searchPlaceholder: string;
    colServer: string;
    colMembers: string;
    colMessages30d: string;
    colVoice30d: string;
    colStatus: string;
    colActions: string;
    statusConnected: string;
    statusQueued: string;
    statusDisconnected: string;
    statusBlocked: string;
    openLink: string;
    disconnect: string;
    confirmDisconnect: string;
    cancel: string;
    block: string;
    unblock: string;
    blockTargetPrefix: string;
    reasonPlaceholder: string;
    alsoDisconnect: string;
    confirmBlock: string;
    blocklistTitle: string;
    blocklistSubtitle: string;
    manualGuildPlaceholder: string;
    addToBlocklist: string;
    colReason: string;
    colBlockedAt: string;
    noReason: string;
    emptyServers: string;
    emptyBlocklist: string;
    msgDisconnectedDiscord: string;
    msgDisconnectedDemo: string;
    msgDisconnectedQueued: string;
    msgBlocked: string;
    msgUnblocked: string;
    msgError: string;
  };
}

export const webDictionaries: Record<Locale, WebDictionary> = {
  en: {
    appName: 'CandyStats',
    nav: {
      servers: 'Servers',
      botAdmin: 'Bot Admin',
      signOut: 'Sign out',
      demoBadge: 'Demo',
      switchTheme: 'Toggle color theme',
      adminRole: 'Admin',
      memberRole: 'Member',
    },
    login: {
      heading: 'Server & Member Analytics',
      subheading: 'Sign in with Discord to inspect server activity or your personal statistics.',
      discordButton: 'Continue with Discord',
      oauthUnconfigured: 'Discord OAuth2 credentials are not configured in .env.',
      demoHeading: 'Local Testing',
      demoAdmin: 'Demo as Admin',
      demoMember: 'Demo as Member',
      errorInvalidState:
        'Login session state expired or host mismatched. Open the app on the same URL as DISCORD_REDIRECT_URI (e.g. localhost vs 127.0.0.1) and try again.',
      errorGeneric: 'Authentication failed. Please try again.',
    },
    servers: {
      title: 'Select a Server',
      subtitle: 'Only servers where CandyStats is active are listed.',
      empty: 'No mutual servers with tracked data were found.',
      members: 'members',
      openDashboard: 'Open stats',
      adminScopeNote: 'Full server overview & member leaderboards',
      memberScopeNote: 'Personal statistics only',
      addToServerTitle: 'Add to Server',
      addToServerDesc: 'Invite CandyStats bot to another Discord server in one click.',
      addToServerAction: 'Invite Bot',
      addToServerMissingClientId: 'Set DISCORD_CLIENT_ID to enable 1-click invite',
    },
    dashboard: {
      backToServers: 'All servers',
      tabServer: 'Server Overview',
      tabPersonal: 'My Stats',
      tabSettings: 'Settings',
      memberNotice: 'Member view — only your personal statistics on this server are shown.',
      noPersonalStats: 'No activity recorded for your account in this server yet.',
      ranges: {
        '7d': '7d',
        '30d': '30d',
        '90d': '90d',
        '1y': '1y',
        all: 'All',
        custom: 'Custom',
        from: 'From',
        to: 'To',
        apply: 'Apply',
        invalidCustomRange: 'Select valid dates (From <= To, max 730 days).',
      },
      kpi: {
        messages: 'Messages',
        voiceTime: 'Voice time',
        reactions: 'Reactions',
        activeUsers: 'Active users',
        activeChannels: 'Active channels',
        wordsAvg: 'avg words/msg',
        reactionsFiles: 'reactions / files',
        rank: 'Server rank',
        streak: 'Current streak',
        activeDays: 'active days',
        dailyAvg: '/ day',
        sessions: 'sessions',
        bestStreak: 'best',
      },
      charts: {
        activityTitle: 'Activity Timeline',
        messagesLabel: 'Messages',
        voiceLabel: 'Voice (min)',
        reactionsLabel: 'Reactions',
        bothLabel: 'All',
        channelsTitle: 'Channel Breakdown',
        allChannels: 'All',
        textChannels: 'Text',
        voiceChannels: 'Voice',
        heatmapTitle: 'Hourly Activity Heatmap (UTC · 30d)',
        heatmapSubtitle: 'Combined messages and voice intensity by weekday and hour',
        growthTitle: 'Member Joins & Leaves',
        joins: 'Joins',
        leaves: 'Leaves',
        noData: 'No data for the selected range.',
      },
      leaderboard: {
        title: 'Most Active Members',
        searchPlaceholder: 'Filter by username...',
        sortMessages: 'By messages',
        sortVoice: 'By voice',
        sortReactions: 'By reactions',
        colRank: '#',
        colUser: 'Member',
        colMessages: 'Messages',
        colVoice: 'Voice',
        colReactions: 'Reactions',
        colActiveDays: 'Days',
        colStreak: 'Streak',
        empty: 'No matching members found.',
      },
      channelsTable: {
        colChannel: 'Channel',
        colShare: 'Share',
        colMessages: 'Messages',
        colVoice: 'Voice',
        colReactions: 'Reactions',
        empty: 'No channel activity recorded.',
      },
      personal: {
        favoriteText: 'Top text channel',
        favoriteVoice: 'Top voice channel',
        none: 'None',
        myChannelsTitle: 'Your Top Channels',
      },
      retention: {
        title: 'Data Compaction',
        lastCompaction: 'Last run',
        neverRan: 'Not run yet',
        policySummary: '30d hourly · 365d daily · monthly archive',
      },
      detail: {
        backToGuild: 'Back to server',
        userChannelsTitle: 'Channels Used',
        reactionsGiven: 'Reactions given',
        attachmentsShared: 'Attachments',
        lastMessage: 'Last message',
        lastVoice: 'Last voice',
        never: 'Never',
        tabChannel: 'Channel Overview',
        tabPersonalChannel: 'My Activity',
        shareOfServer: 'of server total',
        topContributors: 'Top Contributors in Channel',
        channelHeatmapTitle: 'Channel Hourly Heatmap (UTC · 30d)',
        memberChannelNotice: 'Member view — only your personal activity in this channel is shown.',
        textChannelBadge: 'Text',
        voiceChannelBadge: 'Voice',
        deletedTag: 'deleted',
      },
      deltas: {
        vsPrevious: 'vs prev period',
        previousValue: 'Previous period',
      },
      export: {
        csv: 'CSV',
        json: 'JSON',
        activityCsv: 'Activity CSV',
        activityJson: 'Activity JSON',
        channelsCsv: 'Channels CSV',
        channelsJson: 'Channels JSON',
        leaderboardCsv: 'Leaderboard CSV',
        leaderboardJson: 'Leaderboard JSON',
        personalCsv: 'My Stats CSV',
        personalJson: 'My Stats JSON',
      },
      invites: {
        title: 'Invite Tracking',
        topInvitersTitle: 'Top Inviters',
        joinsInRange: 'joins in period',
        allTimeUses: 'total uses',
        activeCodes: 'active codes',
        colCode: 'Code',
        colInviter: 'Inviter',
        colChannel: 'Target Channel',
        colJoinsRange: 'Joins',
        colTotalUses: 'Uses',
        colStatus: 'Status',
        colLastUsed: 'Last used',
        statusActive: 'Active',
        statusExpired: 'Expired',
        statusDeleted: 'Deleted',
        empty: 'No invites tracked for this server yet.',
        unknownInviter: 'Unknown',
      },
      settings: {
        title: 'Server Tracking Settings',
        subtitle: 'Configure tracked events, bot language, and channel/role exclusions.',
        botLocaleLabel: 'Bot command language',
        botLocaleHint: 'Default language used by Discord bot responses on this server.',
        localeEn: 'English (en)',
        localeCs: 'Čeština (cs)',
        trackingSection: 'Tracking modules',
        trackMessages: 'Track messages, words & attachments',
        trackVoice: 'Track voice channel minutes & sessions',
        trackReactions: 'Track reactions given',
        trackInvites: 'Track invite codes & joins',
        ignoreAfkVoice: 'Ignore server AFK voice channel',
        ignoredChannelsTitle: 'Ignored Channels',
        ignoredChannelsHint: 'Messages, reactions, and voice sessions in selected channels are not recorded.',
        ignoredRolesTitle: 'Ignored Roles',
        ignoredRolesHint: 'Members holding any selected role are excluded from tracking (e.g. Bots, Muted).',
        adminRolesTitle: 'Dashboard Admin Roles',
        adminRolesHint: 'Members holding any selected role can view full server statistics and exports. Editing server settings still requires Discord Administrator or Manage Server permission.',
        searchChannelsPlaceholder: 'Filter channels...',
        searchRolesPlaceholder: 'Filter roles...',
        noChannelsMatch: 'No channels match your filter.',
        noRolesMatch: 'No roles match your filter.',
        customChannelIdPlaceholder: 'Custom or category ID...',
        customRoleIdPlaceholder: 'Custom role ID...',
        addCustomId: 'Add ID',
        customIdsLabel: 'Unlisted IDs',
        remove: 'Remove',
        managedTag: 'managed',
        saveButton: 'Save Settings',
        savingButton: 'Saving...',
        resetButton: 'Reset',
        savedNotice: 'Settings saved.',
        errorNotice: 'Failed to save settings.',
        unsavedNotice: 'Unsaved changes',
      },
      emojis: {
        title: 'Top Reaction Emojis',
        personalTitle: 'Most Used Reaction Emojis',
        channelTitle: 'Top Reaction Emojis in Channel',
        empty: 'No emoji reactions recorded for this period yet.',
        users: 'users',
      },
    },
    admin: {
      title: 'Bot Administrator Console',
      subtitle: 'Manage all servers tracked by CandyStats, disconnect the bot, or maintain the blocklist.',
      ownerNoteDemo: 'BOT_OWNER_ID is not set — demo admin persona has local access. Set BOT_OWNER_ID in .env for Discord OAuth2 owner restriction.',
      kpiTotalServers: 'Known Servers',
      kpiConnected: 'Bot Connected',
      kpiBlocked: 'Blocklisted',
      kpiMembers: 'Total Members',
      allServersTitle: 'All Servers',
      searchPlaceholder: 'Search name or server ID...',
      colServer: 'Server',
      colMembers: 'Members',
      colMessages30d: 'Messages (30d)',
      colVoice30d: 'Voice (30d)',
      colStatus: 'Status',
      colActions: 'Actions',
      statusConnected: 'Connected',
      statusQueued: 'Leave queued',
      statusDisconnected: 'Disconnected',
      statusBlocked: 'Blocked',
      openLink: 'Open',
      disconnect: 'Disconnect',
      confirmDisconnect: 'Confirm leave',
      cancel: 'Cancel',
      block: 'Block',
      unblock: 'Unblock',
      blockTargetPrefix: 'Block server:',
      reasonPlaceholder: 'Optional reason...',
      alsoDisconnect: 'Disconnect bot immediately',
      confirmBlock: 'Block Server',
      blocklistTitle: 'Server Blocklist',
      blocklistSubtitle: 'Blocklisted servers cannot use commands, record events, or open the dashboard.',
      manualGuildPlaceholder: 'Discord server ID (snowflake)...',
      addToBlocklist: 'Block ID',
      colReason: 'Reason',
      colBlockedAt: 'Blocked at',
      noReason: 'No reason specified',
      emptyServers: 'No servers found.',
      emptyBlocklist: 'Blocklist is empty.',
      msgDisconnectedDiscord: 'Bot disconnected via Discord API.',
      msgDisconnectedDemo: 'Marked server as disconnected (demo mode).',
      msgDisconnectedQueued: 'Leave request queued for the bot process.',
      msgBlocked: 'Server added to blocklist.',
      msgUnblocked: 'Server removed from blocklist.',
      msgError: 'Action failed.',
    },
  },
  cs: {
    appName: 'CandyStats',
    nav: {
      servers: 'Servery',
      botAdmin: 'Bot Admin',
      signOut: 'Odhlásit',
      demoBadge: 'Demo',
      switchTheme: 'Přepnout barevný motiv',
      adminRole: 'Admin',
      memberRole: 'Člen',
    },
    login: {
      heading: 'Analytika serverů a členů',
      subheading: 'Přihlas se přes Discord pro zobrazení statistik serveru nebo tvých osobních dat.',
      discordButton: 'Pokračovat přes Discord',
      oauthUnconfigured: 'Discord OAuth2 údaje nejsou v .env nakonfigurované.',
      demoHeading: 'Lokální testování',
      demoAdmin: 'Demo jako Admin',
      demoMember: 'Demo jako Člen',
      errorInvalidState:
        'Stav přihlášení vypršel nebo nesedí adresa serveru. Otevři dashboard na stejné adrese jako DISCORD_REDIRECT_URI (např. localhost vs 127.0.0.1) a zkus to znovu.',
      errorGeneric: 'Přihlášení se nezdařilo. Zkus to prosím znovu.',
    },
    servers: {
      title: 'Vyber server',
      subtitle: 'Zobrazeny jsou pouze servery, na kterých běží CandyStats.',
      empty: 'Nebyly nalezeny žádné společné servery se statistikami.',
      members: 'členů',
      openDashboard: 'Otevřít statistiky',
      adminScopeNote: 'Kompletní statistiky serveru a žebříčky',
      memberScopeNote: 'Pouze tvoje osobní statistiky',
      addToServerTitle: 'Přidat na server',
      addToServerDesc: 'Pozvi bota CandyStats na další Discord server jedním kliknutím.',
      addToServerAction: 'Pozvat bota',
      addToServerMissingClientId: 'Nastav DISCORD_CLIENT_ID pro pozvánku jedním kliknutím',
    },
    dashboard: {
      backToServers: 'Všechny servery',
      tabServer: 'Přehled serveru',
      tabPersonal: 'Moje statistiky',
      tabSettings: 'Nastavení',
      memberNotice: 'Členský režim — vidíš pouze své vlastní statistiky na tomto serveru.',
      noPersonalStats: 'Pro tvůj účet zatím na tomto serveru nejsou zaznamenaná data.',
      ranges: {
        '7d': '7d',
        '30d': '30d',
        '90d': '90d',
        '1y': '1r',
        all: 'Vše',
        custom: 'Vlastní',
        from: 'Od',
        to: 'Do',
        apply: 'Použít',
        invalidCustomRange: 'Vyber platná data (Od <= Do, max 730 dní).',
      },
      kpi: {
        messages: 'Zprávy',
        voiceTime: 'Čas ve voice',
        reactions: 'Reakce',
        activeUsers: 'Aktivní uživatelé',
        activeChannels: 'Aktivní kanály',
        wordsAvg: 'průměr slov/zpráva',
        reactionsFiles: 'reakcí / příloh',
        rank: 'Pořadí na serveru',
        streak: 'Aktuální série',
        activeDays: 'aktivních dnů',
        dailyAvg: '/ den',
        sessions: 'relací',
        bestStreak: 'rekord',
      },
      charts: {
        activityTitle: 'Časová osa aktivity',
        messagesLabel: 'Zprávy',
        voiceLabel: 'Voice (min)',
        reactionsLabel: 'Reakce',
        bothLabel: 'Vše',
        channelsTitle: 'Aktivita po kanálech',
        allChannels: 'Vše',
        textChannels: 'Text',
        voiceChannels: 'Voice',
        heatmapTitle: 'Hodinová heatmapa (UTC · 30d)',
        heatmapSubtitle: 'Kombinovaná intenzita zpráv a voice podle dne v týdnu a hodiny',
        growthTitle: 'Příchody a odchody členů',
        joins: 'Příchody',
        leaves: 'Odchody',
        noData: 'Pro vybrané období nejsou žádná data.',
      },
      leaderboard: {
        title: 'Nejaktivnější členové',
        searchPlaceholder: 'Filtrovat uživatele...',
        sortMessages: 'Podle zpráv',
        sortVoice: 'Podle voice',
        sortReactions: 'Podle reakcí',
        colRank: '#',
        colUser: 'Člen',
        colMessages: 'Zprávy',
        colVoice: 'Voice',
        colReactions: 'Reakce',
        colActiveDays: 'Dny',
        colStreak: 'Série',
        empty: 'Žádní odpovídající členové.',
      },
      channelsTable: {
        colChannel: 'Kanál',
        colShare: 'Podíl',
        colMessages: 'Zprávy',
        colVoice: 'Voice',
        colReactions: 'Reakce',
        empty: 'Žádná aktivita v kanálech.',
      },
      personal: {
        favoriteText: 'Nejaktivnější textový kanál',
        favoriteVoice: 'Nejaktivnější voice kanál',
        none: 'Žádný',
        myChannelsTitle: 'Tvoje nejaktivnější kanály',
      },
      retention: {
        title: 'Kompaktace dat',
        lastCompaction: 'Poslední běh',
        neverRan: 'Zatím neproběhla',
        policySummary: '30d hodinové · 365d denní · měsíční archiv',
      },
      detail: {
        backToGuild: 'Zpět na server',
        userChannelsTitle: 'Používané kanály',
        reactionsGiven: 'Udělené reakce',
        attachmentsShared: 'Přílohy',
        lastMessage: 'Poslední zpráva',
        lastVoice: 'Poslední voice',
        never: 'Nikdy',
        tabChannel: 'Přehled kanálu',
        tabPersonalChannel: 'Moje aktivita',
        shareOfServer: 'z celku serveru',
        topContributors: 'Nejaktivnější členové v kanálu',
        channelHeatmapTitle: 'Hodinová heatmapa kanálu (UTC · 30d)',
        memberChannelNotice: 'Členský režim — vidíš pouze svou vlastní aktivitu v tomto kanálu.',
        textChannelBadge: 'Textový',
        voiceChannelBadge: 'Voice',
        deletedTag: 'smazaný',
      },
      deltas: {
        vsPrevious: 'oproti předchozímu',
        previousValue: 'Předchozí období',
      },
      export: {
        csv: 'CSV',
        json: 'JSON',
        activityCsv: 'Aktivita CSV',
        activityJson: 'Aktivita JSON',
        channelsCsv: 'Kanály CSV',
        channelsJson: 'Kanály JSON',
        leaderboardCsv: 'Žebříček CSV',
        leaderboardJson: 'Žebříček JSON',
        personalCsv: 'Moje data CSV',
        personalJson: 'Moje data JSON',
      },
      invites: {
        title: 'Sledování pozvánek',
        topInvitersTitle: 'Nejaktivnější zvači',
        joinsInRange: 'příchodů v období',
        allTimeUses: 'celkem použití',
        activeCodes: 'aktivních kódů',
        colCode: 'Kód',
        colInviter: 'Vytvořil',
        colChannel: 'Cílový kanál',
        colJoinsRange: 'Příchody',
        colTotalUses: 'Použití',
        colStatus: 'Stav',
        colLastUsed: 'Naposledy použito',
        statusActive: 'Aktivní',
        statusExpired: 'Expirovaná',
        statusDeleted: 'Smazaná',
        empty: 'Pro tento server zatím nejsou sledovány žádné pozvánky.',
        unknownInviter: 'Neznámý',
      },
      settings: {
        title: 'Nastavení sledování serveru',
        subtitle: 'Konfigurace sledovaných událostí, jazyka bota a výjimek kanálů či rolí.',
        botLocaleLabel: 'Jazyk příkazů bota',
        botLocaleHint: 'Výchozí jazyk odpovědí Discord bota na tomto serveru.',
        localeEn: 'English (en)',
        localeCs: 'Čeština (cs)',
        trackingSection: 'Sledované moduly',
        trackMessages: 'Sledovat zprávy, slova a přílohy',
        trackVoice: 'Sledovat minuty a relace ve voice kanálech',
        trackReactions: 'Sledovat udělené reakce',
        trackInvites: 'Sledovat invite kódy a příchody',
        ignoreAfkVoice: 'Ignorovat AFK voice kanál serveru',
        ignoredChannelsTitle: 'Ignorované kanály',
        ignoredChannelsHint: 'Zprávy, reakce a voice relace ve vybraných kanálech se nebudou ukládat.',
        ignoredRolesTitle: 'Ignorované role',
        ignoredRolesHint: 'Členové s vybranou rolí jsou vyřazeni ze sledování (např. Bots, Muted).',
        adminRolesTitle: 'Admin role pro dashboard',
        adminRolesHint: 'Členové s vybranou rolí uvidí kompletní statistiky serveru a exporty. Změna nastavení serveru dál vyžaduje Discord oprávnění Administrátor nebo Spravovat server.',
        searchChannelsPlaceholder: 'Filtrovat kanály...',
        searchRolesPlaceholder: 'Filtrovat role...',
        noChannelsMatch: 'Žádný kanál neodpovídá filtru.',
        noRolesMatch: 'Žádná role neodpovídá filtru.',
        customChannelIdPlaceholder: 'ID kanálu nebo kategorie...',
        customRoleIdPlaceholder: 'Vlastní ID role...',
        addCustomId: 'Přidat ID',
        customIdsLabel: 'Neznámá ID',
        remove: 'Odebrat',
        managedTag: 'bot',
        saveButton: 'Uložit nastavení',
        savingButton: 'Ukládám...',
        resetButton: 'Vrátit změny',
        savedNotice: 'Nastavení uloženo.',
        errorNotice: 'Uložení nastavení selhalo.',
        unsavedNotice: 'Neuložené změny',
      },
      emojis: {
        title: 'Nejčastější emoji v reakcích',
        personalTitle: 'Nejpoužívanější emoji v reakcích',
        channelTitle: 'Nejčastější emoji v kanálu',
        empty: 'Pro toto období zatím nejsou zaznamenány žádné reakce s emoji.',
        users: 'uživatelů',
      },
    },
    admin: {
      title: 'Administrace bota',
      subtitle: 'Přehled všech serverů, odpojení bota ze serveru a správa blocklistu.',
      ownerNoteDemo: 'BOT_OWNER_ID není nastaveno — v demo režimu má přístup lokální admin. Pro Discord OAuth2 nastav BOT_OWNER_ID v .env.',
      kpiTotalServers: 'Známé servery',
      kpiConnected: 'Bot připojen',
      kpiBlocked: 'Na blocklistu',
      kpiMembers: 'Celkem členů',
      allServersTitle: 'Všechny servery',
      searchPlaceholder: 'Hledat název nebo ID serveru...',
      colServer: 'Server',
      colMembers: 'Členů',
      colMessages30d: 'Zprávy (30d)',
      colVoice30d: 'Voice (30d)',
      colStatus: 'Stav',
      colActions: 'Akce',
      statusConnected: 'Připojen',
      statusQueued: 'Odpojení čeká',
      statusDisconnected: 'Odpojen',
      statusBlocked: 'Blokován',
      openLink: 'Otevřít',
      disconnect: 'Odpojit',
      confirmDisconnect: 'Potvrdit odpojení',
      cancel: 'Zrušit',
      block: 'Blokovat',
      unblock: 'Odblokovat',
      blockTargetPrefix: 'Blokovat server:',
      reasonPlaceholder: 'Volitelný důvod...',
      alsoDisconnect: 'Ihned odpojit bota',
      confirmBlock: 'Zablokovat server',
      blocklistTitle: 'Blocklist serverů',
      blocklistSubtitle: 'Blokované servery mají zakázané příkazy, sběr dat i přístup na dashboard.',
      manualGuildPlaceholder: 'ID Discord serveru (snowflake)...',
      addToBlocklist: 'Přidat ID',
      colReason: 'Důvod',
      colBlockedAt: 'Zablokováno',
      noReason: 'Bez uvedeného důvodu',
      emptyServers: 'Žádné servery nenalezeny.',
      emptyBlocklist: 'Blocklist je prázdný.',
      msgDisconnectedDiscord: 'Bot odpojen přes Discord API.',
      msgDisconnectedDemo: 'Server označen jako odpojený (demo režim).',
      msgDisconnectedQueued: 'Požadavek na odpojení zařazen pro proces bota.',
      msgBlocked: 'Server přidán na blocklist.',
      msgUnblocked: 'Server odebrán z blocklistu.',
      msgError: 'Akce selhala.',
    },
  },
};

export function getDictionary(locale: Locale): WebDictionary {
  return webDictionaries[locale] ?? webDictionaries.en;
}

export async function getLocaleFromCookies(): Promise<Locale> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  return raw === 'cs' ? 'cs' : 'en';
}
