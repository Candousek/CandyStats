import { ArgumentType, Command, CommandType, HelpBuilder } from '@candousek/candyhandler';

export const helpCommand = new Command({
  name: 'help',
  description: 'List available bot commands',
  category: 'General',
  type: [CommandType.Slash, CommandType.Message],
  arguments: [
    {
      name: 'command',
      description: 'Specific command name',
      type: ArgumentType.String,
      required: false,
    },
  ],
  run: async (ctx) => {
    const commandName = ctx.args.getString('command');
    await HelpBuilder.sendHelp(ctx, commandName, {
      title: 'CandyStats Commands',
      color: 0x52525b,
      prefix: ctx.isMessage() ? (ctx.prefix ?? '!') : '/',
    });
  },
});
