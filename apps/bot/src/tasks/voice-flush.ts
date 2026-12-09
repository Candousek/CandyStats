import { Task } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';

export const voiceFlushTask = new Task({
  name: 'voice_flush',
  interval: '2m',
  run: async (client) => {
    const { tracker } = getBotServices(client);
    await tracker.flushAllActiveVoiceSessions();
  },
});
