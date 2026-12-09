import { CandyEvent, Listener } from '@candousek/candyhandler';
import { getBotServices } from '../types.js';

export const commandErrorListener = new Listener({
  name: 'stats_command_error',
  event: CandyEvent.CommandError,
  run: async (ctx, command, error) => {
    const { appLogger } = getBotServices(ctx.client);
    appLogger.error(`Command "${command.name}" failed`, error, {
      guildId: ctx.guildId,
      userId: ctx.user.id,
      type: ctx.type,
    });
  },
});

export const componentErrorListener = new Listener({
  name: 'stats_component_error',
  event: CandyEvent.ComponentError,
  run: async (ctx, component, error) => {
    const { appLogger } = getBotServices(ctx.client);
    appLogger.error(`Component "${component.name}" failed`, error, {
      guildId: ctx.guildId,
      userId: ctx.user.id,
      customId: ctx.customId,
    });
  },
});

export const taskErrorListener = new Listener({
  name: 'stats_task_error',
  event: CandyEvent.TaskError,
  run: async (task, error, client) => {
    const { appLogger } = getBotServices(client);
    appLogger.error(`Task "${task.name}" failed`, error);
  },
});
