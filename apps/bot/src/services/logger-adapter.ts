import type { LoggerLike } from '@candousek/candyhandler';
import type { Logger } from '@candystats/shared';

function formatArgs(args: unknown[]): Record<string, unknown> | undefined {
  if (args.length === 0) return undefined;
  if (args.length === 1 && typeof args[0] === 'object' && args[0] !== null && !(args[0] instanceof Error)) {
    return args[0] as Record<string, unknown>;
  }
  return { args };
}

export function createCandyLogger(logger: Logger): LoggerLike {
  const candyLogger = logger.child('candy');
  return {
    debug(message: string, ...args: unknown[]) {
      candyLogger.debug(message, formatArgs(args));
    },
    info(message: string, ...args: unknown[]) {
      candyLogger.info(message, formatArgs(args));
    },
    warn(message: string, ...args: unknown[]) {
      candyLogger.warn(message, formatArgs(args));
    },
    error(message: string, ...args: unknown[]) {
      const firstError = args.find((a): a is Error => a instanceof Error);
      const rest = args.filter((a) => a !== firstError);
      candyLogger.error(message, firstError, formatArgs(rest));
    },
  };
}
