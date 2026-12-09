import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import {
  extractMemberRoleIds,
  toTrackableChannel,
  toTrackableGuild,
  toTrackableUser,
} from './_adapters.js';

export const messageCreateListener = new Listener({
  name: 'stats_message_create',
  event: Events.MessageCreate,
  run: async (message) => {
    if (!message.guild || message.author.bot) return;

    const { tracker } = getBotServices(message.client as unknown as CandyClient);
    await tracker.handleMessage({
      guild: toTrackableGuild(message.guild),
      author: toTrackableUser(message.author),
      channel: toTrackableChannel(message.guild.id, message.channel),
      roleIds: extractMemberRoleIds(message.member),
      content: message.content,
      attachmentCount: message.attachments.size,
      createdTimestamp: message.createdTimestamp,
    });
  },
});
