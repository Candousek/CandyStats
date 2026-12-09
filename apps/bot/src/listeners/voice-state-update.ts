import { Events } from 'discord.js';
import { Listener, type CandyClient } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';
import {
  extractMemberRoleIds,
  toTrackableChannel,
  toTrackableGuild,
  toTrackableUser,
} from './_adapters.js';

export const voiceStateUpdateListener = new Listener({
  name: 'stats_voice_state_update',
  event: Events.VoiceStateUpdate,
  run: async (oldState, newState) => {
    const user = newState.member?.user ?? oldState.member?.user;
    if (!user || user.bot) return;

    const { tracker } = getBotServices(newState.client as unknown as CandyClient);
    const trackableGuild = toTrackableGuild(newState.guild);
    const trackableUser = toTrackableUser(user);
    const oldRoleIds = extractMemberRoleIds(oldState.member);
    const newRoleIds = extractMemberRoleIds(newState.member);

    await tracker.handleVoiceStateUpdate(
      {
        guild: trackableGuild,
        user: trackableUser,
        channel: oldState.channel ? toTrackableChannel(newState.guild.id, oldState.channel) : null,
        roleIds: oldRoleIds,
        mute: Boolean(oldState.mute),
        deaf: Boolean(oldState.deaf),
      },
      {
        guild: trackableGuild,
        user: trackableUser,
        channel: newState.channel ? toTrackableChannel(newState.guild.id, newState.channel) : null,
        roleIds: newRoleIds,
        mute: Boolean(newState.mute),
        deaf: Boolean(newState.deaf),
      },
    );
  },
});
