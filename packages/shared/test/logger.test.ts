import { describe, expect, it } from 'vitest';
import { Logger, type LogSink, parseLogLevel } from '../src/logger.js';

describe('logger', () => {
  it('filters messages below configured log level', () => {
    const records: Array<{ level: string; line: string }> = [];
    const sink: LogSink = {
      write(level, line) {
        records.push({ level, line });
      },
    };

    const logger = new Logger('test', {
      level: 'warn',
      useColor: false,
      sink,
      clock: () => new Date('2026-12-09T10:00:00.000Z'),
    });

    logger.debug('debug msg');
    logger.info('info msg');
    logger.warn('warn msg', { guildId: '123' });
    logger.error('error msg');

    expect(records).toHaveLength(2);
    expect(records[0]?.line).toBe(
      '2026-12-09T10:00:00.000Z [WARN] [test] warn msg | guildId="123"',
    );
    expect(records[1]?.line).toBe('2026-12-09T10:00:00.000Z [ERROR] [test] error msg');
  });

  it('formats child scopes and Error instances with cause', () => {
    const lines: string[] = [];
    const logger = new Logger('bot', {
      level: 'info',
      useColor: false,
      sink: { write: (_, line) => lines.push(line) },
      clock: () => new Date('2026-12-09T10:00:00.000Z'),
    });

    const rootCause = new Error('disk full');
    const err = new Error('write failed', { cause: rootCause });
    logger.child('voice').error('flush failed', err, { userId: 'u1' });

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('[ERROR] [bot:voice] flush failed');
    expect(lines[0]).toContain('userId="u1"');
    expect(lines[0]).toContain('"message":"write failed"');
    expect(lines[0]).toContain('"message":"disk full"');
  });

  it('parses valid and invalid log level strings safely', () => {
    expect(parseLogLevel('DEBUG')).toBe('debug');
    expect(parseLogLevel('silent')).toBe('silent');
    expect(parseLogLevel('unknown')).toBe('info');
    expect(parseLogLevel(undefined)).toBe('info');
  });
});
