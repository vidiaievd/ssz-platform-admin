import { JobOverviewDto } from '../../api/operations/models/job-overview-dto';
import { JobRunDto } from '../../api/operations/models/job-run-dto';
import {
  durationText,
  isKnownJob,
  isKnownService,
  jobHealth,
  parseUserRef,
  periodText,
  sizeText,
  summaryText,
} from './ops-model';

function run(patch: Partial<JobRunDto> = {}): JobRunDto {
  return {
    runId: 'r1',
    trigger: 'timer',
    mode: null,
    startedAt: '2026-12-02T10:00:00Z',
    finishedAt: '2026-12-02T10:00:04Z',
    durationMs: 4000,
    outcome: 'ok',
    quiet: false,
    summary: {},
    error: null,
    ...patch,
  };
}

function row(patch: Partial<JobOverviewDto> = {}): JobOverviewDto {
  return {
    service: 'media',
    job: 'orphan_recordings',
    expectedEveryMinutes: 1440,
    silent: false,
    lastRun: run(),
    lastFailure: null,
    failures7d: 0,
    ...patch,
  };
}

describe('ops-model', () => {
  it('tells never, silent, failed, skipped and ok apart', () => {
    expect(jobHealth(row({ lastRun: null, silent: true }))).toBe('never');
    expect(jobHealth(row({ silent: true, lastRun: run({ outcome: 'failed' }) }))).toBe('silent');
    expect(jobHealth(row({ lastRun: run({ outcome: 'failed' }) }))).toBe('failed');
    expect(jobHealth(row({ lastRun: run({ outcome: 'skipped' }) }))).toBe('skipped');
    expect(jobHealth(row())).toBe('ok');
  });

  it('names the expected period', () => {
    expect(periodText(60)).toEqual({ key: 'hourly', n: 1 });
    expect(periodText(1440)).toEqual({ key: 'daily', n: 1 });
    expect(periodText(2880)).toEqual({ key: 'everyDays', n: 2 });
    expect(periodText(360)).toEqual({ key: 'everyHours', n: 6 });
    expect(periodText(15)).toEqual({ key: 'everyMinutes', n: 15 });
  });

  it('writes a summary with its zeros, nothing for an empty one', () => {
    expect(summaryText({ scanned: 120, deleted: 0 })).toBe('scanned 120 · deleted 0');
    expect(summaryText({})).toBeNull();
    expect(summaryText(null)).toBeNull();
  });

  it('writes durations and sizes', () => {
    expect(durationText(320)).toBe('320 ms');
    expect(durationText(4000)).toBe('4 s');
    expect(durationText(65_000)).toBe('1 min 5 s');
    expect(durationText(120_000)).toBe('2 min');
    expect(sizeText(null)).toBe('—');
    expect(sizeText(800)).toBe('800 B');
    expect(sizeText(48_213)).toBe('47 KB');
    expect(sizeText(1_300_000)).toBe('1.2 MB');
  });

  it('knows the contract jobs and services only', () => {
    expect(isKnownJob('operations', 'data_export_cleanup')).toBe(true);
    expect(isKnownJob('media', 'data_export_cleanup')).toBe(false);
    expect(isKnownJob('nobody', 'x')).toBe(false);
    expect(isKnownService('exercise-engine')).toBe(true);
    expect(isKnownService('payments')).toBe(false);
  });

  it('reads a user box as an id, an e-mail or nothing', () => {
    expect(parseUserRef(' 3F2504E0-4F89-11D3-9A0C-0305E82C3301 ')).toEqual({
      kind: 'id',
      id: '3f2504e0-4f89-11d3-9a0c-0305e82c3301',
    });
    expect(parseUserRef('ola@example.no')).toEqual({ kind: 'email', email: 'ola@example.no' });
    expect(parseUserRef('ola')).toEqual({ kind: 'invalid' });
  });
});
