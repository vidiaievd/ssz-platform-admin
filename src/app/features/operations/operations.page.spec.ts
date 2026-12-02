import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { DataExportAdminDto } from '../../api/operations/models/data-export-admin-dto';
import { ErasureDetailDto } from '../../api/operations/models/erasure-detail-dto';
import { ErasurePageDto } from '../../api/operations/models/erasure-page-dto';
import { JobRunDto } from '../../api/operations/models/job-run-dto';
import { JobsOverviewDto } from '../../api/operations/models/jobs-overview-dto';
import { routes } from '../../app.routes';
import { provideApiClients } from '../../core/api/provide-api-clients';
import { AdminLevel } from '../../core/auth/admin-level';
import { SessionStore } from '../../core/auth/session.store';
import { adminToken, sessionBody, settle } from '../../core/auth/testing';
import { APP_CONFIG } from '../../core/config/app-config';
// Real English texts, so a missing key would show up as the key itself.
import en from '../../../../public/i18n/en.json';
import { EXPORTS_POLL_MS } from './exports/data-exports.page';

const BASE = 'http://gw/api/v1/admin/operations';
const JOBS_URL = `${BASE}/jobs`;
const ERASURES_URL = `${BASE}/erasures`;
const EXPORTS_URL = `${BASE}/exports`;
const USERS_URL = 'http://gw/api/v1/auth/admin/users';

const USER = '3f2504e0-4f89-11d3-9a0c-0305e82c3301';
const OTHER = '9b2d1c7e-1111-4a2b-8c3d-000000000002';

function run(patch: Partial<JobRunDto> = {}): JobRunDto {
  return {
    runId: 'run-1',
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

const JOBS: JobsOverviewDto = {
  generatedAt: '2026-12-02T12:00:00Z',
  items: [
    {
      service: 'auth',
      job: 'account_purge',
      expectedEveryMinutes: 60,
      silent: true,
      lastRun: null,
      lastFailure: null,
      failures7d: 0,
    },
    {
      service: 'ai',
      job: 'quota_reconcile',
      expectedEveryMinutes: 1440,
      silent: false,
      lastRun: run({ outcome: 'failed', error: 'ledger unreachable' }),
      lastFailure: run({ outcome: 'failed', error: 'ledger unreachable' }),
      failures7d: 2,
    },
    {
      service: 'media',
      job: 'orphan_content',
      expectedEveryMinutes: 1440,
      silent: false,
      lastRun: run({ trigger: 'admin', mode: 'dry_run', summary: { scanned: 40, candidates: 9 } }),
      lastFailure: null,
      failures7d: 0,
    },
    {
      service: 'media',
      job: 'brand_new_sweep',
      expectedEveryMinutes: 60,
      silent: false,
      lastRun: run(),
      lastFailure: null,
      failures7d: 0,
    },
  ],
};

const ERASURES: ErasurePageDto = {
  items: [
    {
      userId: USER,
      status: 'overdue',
      openedAt: '2026-11-30T10:00:00Z',
      deletedAt: '2026-11-30T10:00:00Z',
      completedAt: null,
      reported: 11,
      expected: 12,
      missing: ['analytics'],
    },
    {
      userId: OTHER,
      status: 'complete',
      openedAt: '2026-11-20T10:00:00Z',
      deletedAt: '2026-11-20T10:00:00Z',
      completedAt: '2026-11-20T10:05:00Z',
      reported: 12,
      expected: 12,
      missing: [],
    },
  ],
  total: 2,
  page: 1,
  limit: 25,
  overdueHours: 24,
};

const DETAIL: ErasureDetailDto = {
  userId: USER,
  status: 'overdue',
  openedAt: '2026-11-30T10:00:00Z',
  deletedAt: '2026-11-30T10:00:00Z',
  completedAt: null,
  reported: 1,
  expected: 2,
  services: [
    {
      service: 'learning',
      reported: true,
      outcome: 'erased',
      counts: { enrollments: 2 },
      erasedAt: '2026-11-30T10:01:00Z',
      receivedAt: '2026-11-30T10:01:01Z',
    },
    {
      service: 'analytics',
      reported: false,
      outcome: null,
      counts: {},
      erasedAt: null,
      receivedAt: null,
    },
  ],
};

function exportRow(patch: Partial<DataExportAdminDto> = {}): DataExportAdminDto {
  return {
    id: 'exp-1',
    userId: USER,
    trigger: 'user',
    status: 'ready',
    requestedAt: '2026-12-01T10:00:00Z',
    startedAt: '2026-12-01T10:00:01Z',
    finishedAt: '2026-12-01T10:00:12Z',
    expiresAt: '2026-12-08T10:00:12Z',
    sizeBytes: 48_213,
    filesCount: 3,
    failureReason: null,
    ...patch,
  };
}

describe('Service section', () => {
  let http: HttpTestingController;
  let el: HTMLElement;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    localStorage.setItem('ssz-admin.lang', 'en');
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes, withComponentInputBinding()),
        { provide: APP_CONFIG, useValue: { apiBaseUrl: 'http://gw' } },
        provideApiClients(),
        // Polling of archives on their way, short for the tests.
        { provide: EXPORTS_POLL_MS, useValue: 20 },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('ssz-admin.lang');
  });

  /** Not `whenStable()`: in a zoneless app it also waits for unanswered HTTP requests. */
  async function stable(): Promise<void> {
    for (let i = 0; i < 4; i++) {
      await settle();
      TestBed.tick();
    }
  }

  async function next(url: string, method = 'GET'): Promise<TestRequest> {
    let req!: TestRequest;
    await vi.waitFor(async () => {
      await stable();
      const found = http.match((r) => r.url === url && r.method === method);
      expect(found).toHaveLength(1);
      req = found[0];
    });
    return req;
  }

  async function open(url: string, level: AdminLevel = 'super'): Promise<void> {
    TestBed.inject(SessionStore).start(sessionBody(adminToken({ admin_level: level })));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    el = harness.fixture.nativeElement as HTMLElement;
  }

  const find = <T extends HTMLElement = HTMLElement>(testId: string, root: ParentNode = el) =>
    root.querySelector<T>(`[data-testid="${testId}"]`);
  const all = (testId: string, root: ParentNode = el) => [
    ...root.querySelectorAll<HTMLElement>(`[data-testid="${testId}"]`),
  ];
  const inPage = <T extends HTMLElement = HTMLElement>(testId: string) =>
    find<T>(testId, document.body);
  const textOf = (node: Element | null) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
  const url = () => TestBed.inject(Router).url;

  function type(testId: string, value: string): void {
    const input = find<HTMLInputElement>(testId)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  describe('jobs', () => {
    async function openJobs(level: AdminLevel = 'support'): Promise<void> {
      await open('/operations', level);
      (await next(JOBS_URL)).flush(JOBS);
      await stable();
    }

    const jobRow = (key: string) =>
      el.querySelector<HTMLElement>(`[data-testid="ops-job"][data-job="${key}"]`)!;

    it('opens the jobs tab at its own address', async () => {
      await openJobs();
      expect(url()).toBe('/operations/jobs');
      expect(find('operations-tab-jobs')?.getAttribute('aria-current')).toBe('page');
      expect(textOf(find('page-title'))).toBe('Service');
    });

    it('lists the jobs in the server order, with their state', async () => {
      await openJobs();
      expect(all('ops-job').map((r) => r.getAttribute('data-health'))).toEqual([
        'never',
        'failed',
        'ok',
        'ok',
      ]);
      expect(textOf(find('ops-jobs-attention'))).toBe('Needs a look: 2');

      expect(textOf(jobRow('auth/account_purge'))).toContain('Account erasure');
      expect(textOf(find('ops-job-every', jobRow('auth/account_purge')))).toBe('every hour');
      expect(textOf(find('ops-job-last', jobRow('auth/account_purge')))).toBe('never');

      expect(textOf(find('ops-job-failure', jobRow('ai/quota_reconcile')))).toContain(
        'ledger unreachable',
      );
      expect(textOf(find('ops-job-failures', jobRow('ai/quota_reconcile')))).toBe('2');

      const media = textOf(find('ops-job-last', jobRow('media/orphan_content')));
      expect(media).toContain('administrator · check only');
      expect(media).toContain('scanned 40 · candidates 9');

      // A job the panel has no words for keeps its row under its id.
      expect(textOf(find('ops-job-id', jobRow('media/brand_new_sweep')))).toBe(
        'Media · brand_new_sweep',
      );
    });

    it("unfolds a job's history and pages it by the server cursor", async () => {
      await openJobs();
      const runsUrl = `${JOBS_URL}/ai/quota_reconcile/runs`;
      find<HTMLButtonElement>('ops-job-toggle', jobRow('ai/quota_reconcile'))!.click();

      const first = await next(runsUrl);
      expect(first.request.params.get('cursor')).toBeNull();
      first.flush({
        service: 'ai',
        job: 'quota_reconcile',
        items: [run({ runId: 'a', outcome: 'failed', error: 'ledger unreachable' })],
        nextCursor: 'c1',
      });
      await stable();
      expect(all('job-run')).toHaveLength(1);
      expect(textOf(find('job-run-error'))).toBe('ledger unreachable');

      find<HTMLButtonElement>('job-runs-more')!.click();
      const second = await next(runsUrl);
      expect(second.request.params.get('cursor')).toBe('c1');
      second.flush({
        service: 'ai',
        job: 'quota_reconcile',
        items: [run({ runId: 'b', summary: { raised: 0 } })],
        nextCursor: null,
      });
      await stable();
      expect(all('job-run')).toHaveLength(2);
      expect(find('job-runs-more')).toBeNull();
    });

    it('offers a retry when the read fails', async () => {
      await open('/operations/jobs');
      (await next(JOBS_URL)).flush(null, { status: 503, statusText: 'Unavailable' });
      await stable();
      expect(find('ops-jobs-failed')).not.toBeNull();

      find('ops-jobs-failed')!.querySelector('button')!.click();
      (await next(JOBS_URL)).flush(JOBS);
      await stable();
      expect(all('ops-job')).toHaveLength(4);
    });
  });

  describe('erasures', () => {
    it('reads the status from the URL and switches it', async () => {
      await open('/operations/erasures?status=overdue');
      const first = await next(ERASURES_URL);
      expect(first.request.params.get('status')).toBe('overdue');
      first.flush(ERASURES);
      await stable();

      expect(all('erasure-row').map((r) => r.getAttribute('data-status'))).toEqual([
        'overdue',
        'complete',
      ]);
      expect(textOf(find('erasure-row-missing'))).toBe('Analytics');
      expect(textOf(find('erasures-overdue-hours'))).toContain('24 h');

      find<HTMLButtonElement>('erasures-status-all')!.click();
      const second = await next(ERASURES_URL);
      expect(second.request.params.get('status')).toBeNull();
      second.flush(ERASURES);
      await stable();
      expect(url()).toBe('/operations/erasures');
    });

    it("unfolds an account's reports by service", async () => {
      await open('/operations/erasures');
      (await next(ERASURES_URL)).flush(ERASURES);
      await stable();

      find<HTMLButtonElement>('erasure-row-toggle')!.click();
      (await next(`${ERASURES_URL}/${USER}`)).flush(DETAIL);
      await stable();

      const services = all('erasure-service');
      expect(services.map((s) => s.getAttribute('data-reported'))).toEqual(['true', 'false']);
      expect(textOf(services[0])).toContain('enrollments 2');
      expect(textOf(find('erasure-service-outcome', services[1]))).toBe('waiting');
    });

    it('finds an account by id and says when the ledger never heard of it', async () => {
      await open('/operations/erasures');
      (await next(ERASURES_URL)).flush(ERASURES);
      await stable();

      type('erasures-user', 'not-an-id');
      find<HTMLButtonElement>('erasures-find')!.click();
      await stable();
      expect(find('erasures-user-invalid')).not.toBeNull();

      type('erasures-user', OTHER);
      find<HTMLButtonElement>('erasures-find')!.click();
      (await next(`${ERASURES_URL}/${OTHER}`)).flush(
        { code: 'ERASURE_NOT_FOUND' },
        { status: 404, statusText: 'Not Found' },
      );
      await stable();
      expect(url()).toBe(`/operations/erasures?user=${OTHER}`);
      expect(find('erasure-not-found')).not.toBeNull();
    });
  });

  describe('exports', () => {
    it('finds a user by e-mail and lists the archives; support cannot request one', async () => {
      await open('/operations/exports', 'support');
      expect(find('exports-no-user')).not.toBeNull();

      type('exports-user', 'Ola@Example.no');
      find<HTMLButtonElement>('exports-find')!.click();
      const lookup = await next(USERS_URL);
      expect(lookup.request.params.get('search')).toBe('Ola@Example.no');
      lookup.flush({
        items: [
          { id: OTHER, email: 'ola@example.no.other' },
          { id: USER, email: 'ola@example.no' },
        ],
        total: 2,
        page: 1,
        limit: 10,
      });

      const list = await next(EXPORTS_URL);
      expect(list.request.params.get('userId')).toBe(USER);
      list.flush({
        items: [
          exportRow(),
          exportRow({
            id: 'exp-0',
            status: 'failed',
            trigger: 'admin',
            failureReason: 'sections_missing',
            sizeBytes: null,
          }),
        ],
      });
      await stable();

      expect(url()).toBe(`/operations/exports?user=${USER}`);
      expect(textOf(find('exports-user-email'))).toBe('ola@example.no');
      const rows = all('export-row');
      expect(rows.map((r) => r.getAttribute('data-status'))).toEqual(['ready', 'failed']);
      expect(textOf(rows[0])).toContain('47 KB');
      expect(textOf(find('export-trigger', rows[1]))).toBe('support');
      expect(textOf(find('export-failure', rows[1]))).toBe('a service did not answer');
      expect(find('exports-request')).toBeNull();
    });

    it('says so when no account has the e-mail', async () => {
      await open('/operations/exports');
      type('exports-user', 'nobody@example.no');
      find<HTMLButtonElement>('exports-find')!.click();
      (await next(USERS_URL)).flush({ items: [], total: 0, page: 1, limit: 10 });
      await stable();
      expect(find('exports-find-problem')?.getAttribute('data-problem')).toBe('noAccount');
      expect(url()).toBe('/operations/exports');
    });

    it('lets super make an extra archive with a reason', async () => {
      await open(`/operations/exports?user=${USER}`);
      (await next(EXPORTS_URL)).flush({ items: [] });
      await stable();
      expect(find('exports-empty')).not.toBeNull();

      find<HTMLButtonElement>('exports-request')!.click();
      await vi.waitFor(async () => {
        await stable();
        expect(inPage('exports-request-note')?.isConnected).toBe(true);
      });
      const reason = inPage<HTMLTextAreaElement>('reason-input')!;
      reason.value = 'ticket #1234';
      reason.dispatchEvent(new Event('input'));
      await stable();
      inPage<HTMLButtonElement>('reason-confirm')!.click();

      const post = await next(EXPORTS_URL, 'POST');
      expect(post.request.body).toEqual({ userId: USER, reason: 'ticket #1234' });
      const created = exportRow({ id: 'exp-2', trigger: 'admin', status: 'pending' });
      post.flush(created, { status: 202, statusText: 'Accepted' });

      (await next(EXPORTS_URL)).flush({ items: [created] });
      await stable();
      expect(find('exports-requested')).not.toBeNull();
      expect(all('export-row').map((r) => r.getAttribute('data-status'))).toEqual(['pending']);

      // On its way: read again until it settles, then stop.
      (await next(EXPORTS_URL)).flush({ items: [{ ...created, status: 'collecting' }] });
      (await next(EXPORTS_URL)).flush({ items: [{ ...created, status: 'ready' }] });
      await stable();
      expect(all('export-row').map((r) => r.getAttribute('data-status'))).toEqual(['ready']);
      await new Promise((resolve) => setTimeout(resolve, 60));
      await stable();
      http.expectNone((r) => r.url === EXPORTS_URL);
    });

    it('reads the list again when the same user is looked up again', async () => {
      await open(`/operations/exports?user=${USER}`);
      (await next(EXPORTS_URL)).flush({ items: [exportRow()] });
      await stable();

      find<HTMLButtonElement>('exports-find')!.click();
      (await next(EXPORTS_URL)).flush({ items: [exportRow(), exportRow({ id: 'exp-9' })] });
      await stable();
      expect(all('export-row')).toHaveLength(2);
    });
  });
});
