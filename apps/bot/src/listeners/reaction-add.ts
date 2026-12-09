import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import {
  extractMemberRoleIds,
  toTrackableChannel,
  toTrackableEmoji,
  toTrackableGuild,
  toTrackableUser,
} from './_adapters.js';

export const reactionAddListener = new Listener({
  name: 'stats_reaction_add',
  event: Events.MessageReactionAdd,
  run: async (reaction, user) => {
    let resolvedUser = user;
    if (resolvedUser.partial) {
      try {
        resolvedUser = await resolvedUser.fetch();
      } catch {
        return;
      }
    }
    if (resolvedUser.bot) return;

    if (reaction.partial) {
      try {
        await reaction.fetch();
      } catch {
        return;
      }
    }

    const message = reaction.message;
    if (!message.guild) return;

    const member = message.guild.members.cache.get(resolvedUser.id);
    const { tracker } = getBotServices(message.client as unknown as CandyClient);
    await tracker.handleReactionAdd({
      guild: toTrackableGuild(message.guild),
      user: toTrackableUser(resolvedUser),
      channel: toTrackableChannel(message.guild.id, message.channel),
      roleIds: extractMemberRoleIds(member),
      emoji: toTrackableEmoji(reaction.emoji),
    });
  },
});
