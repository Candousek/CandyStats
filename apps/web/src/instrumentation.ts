export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const path = await import('node:path');
    const nextEnv = await import('@next/env');
    const loadEnvConfig =
      nextEnv.loadEnvConfig ?? (nextEnv.default as { loadEnvConfig: typeof nextEnv.loadEnvConfig }).loadEnvConfig;
    loadEnvConfig(path.resolve(process.cwd(), '../..'));
  }
}
