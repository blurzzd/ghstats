import { env } from 'cloudflare:workers';
import type { RuntimeSecrets } from '@/services/security/auth';
import type { D1LikeDatabase } from '@/services/storage/cache';

export interface WorkerRuntimeContext {
  db: D1LikeDatabase | null;
  secrets: RuntimeSecrets;
}

export function getWorkerRuntime(): WorkerRuntimeContext {
  const runtimeEnv = env as Env & Partial<RuntimeSecrets>;
  return {
    db: runtimeEnv.DB ?? null,
    secrets: {
      GITHUB_TOKEN: runtimeEnv.GITHUB_TOKEN ?? undefined,
      GHSTATS_ACCESS_TOKEN: runtimeEnv.GHSTATS_ACCESS_TOKEN ?? undefined,
      CF_ACCESS_ALLOWED_EMAIL: runtimeEnv.CF_ACCESS_ALLOWED_EMAIL ?? undefined,
      PUBLIC_SITE_URL: runtimeEnv.PUBLIC_SITE_URL ?? undefined,
    },
  };
}
