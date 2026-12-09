export type LogLevelName = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const LEVEL_WEIGHT: Record<LogLevelName, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 50,
};

const LEVEL_TAG: Record<Exclude<LogLevelName, 'silent'>, string> = {
  debug: 'DEBUG',
  info: 'INFO',
  warn: 'WARN',
  error: 'ERROR',
};

const LEVEL_COLOR: Record<Exclude<LogLevelName, 'silent'>, string> = {
  debug: '\x1b[36m',
  info: '\x1b[32m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
};

const RESET = '\x1b[0m';

export type LogMeta = Record<string, unknown>;

export interface LogSink {
  write(level: Exclude<LogLevelName, 'silent'>, line: string): void;
}

const defaultSink: LogSink = {
  write(level, line) {
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  },
};

export function parseLogLevel(raw?: string | null): LogLevelName {
  const normalized = raw?.trim().toLowerCase();
  if (
    normalized === 'debug' ||
    normalized === 'info' ||
    normalized === 'warn' ||
    normalized === 'error' ||
    normalized === 'silent'
  ) {
    return normalized;
  }
  return 'info';
}

function serializeError(err: Error): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: err.name,
    message: err.message,
  };
  if (err.stack) {
    out.stack = err.stack;
  }
  if ('cause' in err && err.cause !== undefined) {
    out.cause = err.cause instanceof Error ? serializeError(err.cause) : err.cause;
  }
  return out;
}

function formatMeta(meta?: LogMeta): string {
  if (!meta) return '';
  const entries = Object.entries(meta).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return '';

  const parts: string[] = [];
  for (const [key, value] of entries) {
    if (value instanceof Error) {
      parts.push(`${key}=${JSON.stringify(serializeError(value))}`);
    } else if (typeof value === 'string') {
      parts.push(`${key}=${JSON.stringify(value)}`);
    } else {
      try {
        parts.push(`${key}=${JSON.stringify(value)}`);
      } catch {
        parts.push(`${key}=[unserializable]`);
      }
    }
  }
  return parts.length > 0 ? ` | ${parts.join(' ')}` : '';
}

export interface LoggerOptions {
  level?: LogLevelName;
  useColor?: boolean;
  sink?: LogSink;
  clock?: () => Date;
}

export class Logger {
  private readonly scope: string;
  private readonly level: LogLevelName;
  private readonly useColor: boolean;
  private readonly sink: LogSink;
  private readonly clock: () => Date;

  constructor(scope: string, options: LoggerOptions = {}) {
    this.scope = scope;
    this.level = options.level ?? parseLogLevel(process.env.LOG_LEVEL);
    this.useColor =
      options.useColor ?? (Boolean(process.stdout?.isTTY) && !process.env.NO_COLOR);
    this.sink = options.sink ?? defaultSink;
    this.clock = options.clock ?? (() => new Date());
  }

  child(subScope: string): Logger {
    return new Logger(`${this.scope}:${subScope}`, {
      level: this.level,
      useColor: this.useColor,
      sink: this.sink,
      clock: this.clock,
    });
  }

  debug(message: string, meta?: LogMeta): void {
    this.log('debug', message, meta);
  }

  info(message: string, meta?: LogMeta): void {
    this.log('info', message, meta);
  }

  warn(message: string, meta?: LogMeta): void {
    this.log('warn', message, meta);
  }

  error(message: string, errorOrMeta?: unknown, meta?: LogMeta): void {
    let combinedMeta: LogMeta | undefined = meta ? { ...meta } : undefined;
    if (errorOrMeta instanceof Error) {
      combinedMeta = { ...combinedMeta, error: errorOrMeta };
    } else if (
      errorOrMeta !== null &&
      typeof errorOrMeta === 'object' &&
      !Array.isArray(errorOrMeta)
    ) {
      combinedMeta = { ...(errorOrMeta as LogMeta), ...combinedMeta };
    } else if (errorOrMeta !== undefined) {
      combinedMeta = { ...combinedMeta, error: errorOrMeta };
    }

    this.log('error', message, combinedMeta);
  }

  private log(
    level: Exclude<LogLevelName, 'silent'>,
    message: string,
    meta?: LogMeta,
  ): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.level]) {
      return;
    }

    const timestamp = this.clock().toISOString();
    const rawTag = `[${LEVEL_TAG[level]}]`;
    const tag = this.useColor ? `${LEVEL_COLOR[level]}${rawTag}${RESET}` : rawTag;
    const line = `${timestamp} ${tag} [${this.scope}] ${message}${formatMeta(meta)}`;
    this.sink.write(level, line);
  }
}

export function createLogger(scope: string, level?: LogLevelName): Logger {
  return new Logger(scope, { level });
}
