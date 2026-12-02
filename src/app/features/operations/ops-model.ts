import { JobOverviewDto } from '../../api/operations/models/job-overview-dto';
import { JobRunDto } from '../../api/operations/models/job-run-dto';

/**
 * Jobs the panel has words for — a copy of `OPS_JOBS` in `packages/contracts` (service → jobs).
 * The server is the source of truth: a job missing here still gets its row, named by its id.
 */
export const KNOWN_OPS_JOBS: Readonly<Record<string, readonly string[]>> = {
  auth: ['account_purge'],
  organization: ['school_lifecycle'],
  content: ['content_cleanup', 'content_share_expiry'],
  'exercise-engine': ['sound_session_sweep', 'ai_verdict_term'],
  media: ['orphan_recordings', 'superseded_narrations', 'abandoned_uploads', 'orphan_content'],
  notification: ['lesson_reminders', 'review_digest', 'review_term_warning'],
  scheduling: ['alert_escalation'],
  subscription: ['entitlement_refresh'],
  ai: ['quota_reconcile', 'ledger_spool_drain'],
  operations: ['data_export_cleanup'],
};

/**
 * Services that confirm an erasure, in the server's order — a copy of `USER_DATA_SERVICES`, and the
 * services that report jobs (`operations` is the only one that does not erase).
 */
export const OPS_SERVICES = [
  'auth',
  'user-profile',
  'organization',
  'content',
  'learning',
  'exercise-engine',
  'media',
  'notification',
  'analytics',
  'scheduling',
  'ai',
  'subscription',
  'operations',
] as const;

/** `true` when the panel has a name for the service (`operations.services.<id>`). */
export function isKnownService(service: string): boolean {
  return (OPS_SERVICES as readonly string[]).includes(service);
}

/** `true` when the panel has a name and a description for the job (`operations.jobs.names.<job>`). */
export function isKnownJob(service: string, job: string): boolean {
  return KNOWN_OPS_JOBS[service]?.includes(job) ?? false;
}

/**
 * What a row of "Jobs" says first: `never` — nothing ever came; `silent` — nothing for three
 * expected periods (the server's flag); `failed` / `skipped` — the last run; `ok`.
 */
export type JobHealth = 'never' | 'silent' | 'failed' | 'skipped' | 'ok';

export function jobHealth(row: JobOverviewDto): JobHealth {
  const last = row.lastRun ?? null;
  if (!last) return 'never';
  if (row.silent) return 'silent';
  if (last.outcome === 'failed') return 'failed';
  if (last.outcome === 'skipped') return 'skipped';
  return 'ok';
}

export const JOB_HEALTH_SEVERITY: Readonly<
  Record<JobHealth, 'success' | 'warn' | 'danger' | 'secondary'>
> = {
  never: 'danger',
  silent: 'danger',
  failed: 'danger',
  skipped: 'warn',
  ok: 'success',
};

export const RUN_OUTCOME_SEVERITY: Readonly<
  Record<JobRunDto['outcome'], 'success' | 'danger' | 'secondary'>
> = {
  ok: 'success',
  failed: 'danger',
  skipped: 'secondary',
};

/** How often a job is expected to run, as a translation key and its parameters. */
export interface PeriodText {
  readonly key: 'hourly' | 'daily' | 'everyHours' | 'everyMinutes' | 'everyDays';
  readonly n: number;
}

export function periodText(minutes: number): PeriodText {
  if (minutes === 60) return { key: 'hourly', n: 1 };
  if (minutes === 24 * 60) return { key: 'daily', n: 1 };
  if (minutes % (24 * 60) === 0) return { key: 'everyDays', n: minutes / (24 * 60) };
  if (minutes % 60 === 0) return { key: 'everyHours', n: minutes / 60 };
  return { key: 'everyMinutes', n: minutes };
}

/** A run's summary as "scanned 120 · deleted 3", zeros kept (they say the job looked); empty → null. */
export function summaryText(
  summary: Readonly<Record<string, number>> | null | undefined,
): string | null {
  const entries = Object.entries(summary ?? {});
  if (entries.length === 0) return null;
  return entries.map(([name, n]) => `${name} ${n}`).join(' · ');
}

/** "4 s", "1 min 5 s", "320 ms" — how long a run took. */
export function durationText(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Seeded and generated ids of any version; the servers take the same (`ParseUUIDPipe`, `IsUUID`). */
export function isUuid(value: string): boolean {
  return UUID.test(value.trim());
}

/** What a "find a user" box holds: an id is used as is, an e-mail is looked up in auth first. */
export type UserRef =
  | { readonly kind: 'id'; readonly id: string }
  | { readonly kind: 'email'; readonly email: string }
  | { readonly kind: 'invalid' };

export function parseUserRef(input: string): UserRef {
  const value = input.trim();
  if (isUuid(value)) return { kind: 'id', id: value.toLowerCase() };
  if (/^[^\s@]+@[^\s@]+$/.test(value)) return { kind: 'email', email: value };
  return { kind: 'invalid' };
}

/** Bytes as "48 KB", "1.2 MB". */
export function sizeText(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
