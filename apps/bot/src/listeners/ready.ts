import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import { toTrackableChannel, toTrackableGuild, toTrackableUser } from './_adapters.js';

export const readyListener = new Listener({
  name: 'stats_client_ready',
  event: Events.ClientReady,
  once: true,
  run: async (discordClient) => {
    const client = discordClient as unknown as CandyClient;
    const { tracker, appLogger } = getBotServices(client);

    appLogger.info('Discord client ready', {
      tag: discordClient.user.tag,
      guilds: discordClient.guilds.cache.size,
    });

    for (const guild of discordClient.guilds.cache.values()) {
      const activeMembers = [];
      for (const vs of guild.voiceStates.cache.values()) {
        if (!vs.channel || !vs.member) continue;
        activeMembers.push({
          user: toTrackableUser(vs.member.user),
          channel: toTrackableChannel(guild.id, vs.channel),
          mute: Boolean(vs.mute),
          deaf: Boolean(vs.deaf),
        });
      }

      await tracker.reconcileGuildVoiceSessions({
        guild: toTrackableGuild(guild),
        activeMembers,
      });
    }
  },
});
