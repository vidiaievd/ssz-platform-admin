import { Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { adminJobsList } from '../../../api/operations/functions';
import { JobOverviewDto } from '../../../api/operations/models/job-overview-dto';
import { JobRunDto } from '../../../api/operations/models/job-run-dto';
import { OperationsApi } from '../../../api/operations/operations-api';
import { LanguageService } from '../../../core/i18n/language.service';
import { formatMoment } from '../../schools/card/journal/journal-format';
import { stateOf } from '../../schools/card/plan/school-plan.data';
import {
  JOB_HEALTH_SEVERITY,
  JobHealth,
  PeriodText,
  RUN_OUTCOME_SEVERITY,
  isKnownJob,
  isKnownService,
  jobHealth,
  periodText,
  summaryText,
} from '../ops-model';
import { JobRunsPanel } from './job-runs.panel';

/**
 * `/operations/jobs` — "Service → Jobs" (plan 96, step 18): every timer of the platform with its
 * last run, as the services report them (`ops.job.reported` → operations-service). Silent jobs
 * (nothing for three periods, or never) come first, then those whose last run failed — the
 * server's order. A row unfolds its history. Read only: a job is run and set up in its service.
 */
@Component({
  selector: 'app-ops-jobs-page',
  imports: [TranslocoPipe, ButtonDirective, Skeleton, Tag, JobRunsPanel],
  template: `
    <section class="flex flex-col gap-4" data-testid="ops-jobs">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-semibold">{{ 'operations.jobs.title' | transloco }}</h2>
        @if (counts(); as c) {
          @if (c.attention > 0) {
            <p-tag
              severity="danger"
              data-testid="ops-jobs-attention"
              [value]="'operations.jobs.attention' | transloco: { count: c.attention }"
            />
          } @else {
            <p-tag
              severity="success"
              data-testid="ops-jobs-attention"
              [value]="'operations.jobs.allFine' | transloco"
            />
          }
        }
        <button
          type="button"
          pButton
          size="small"
          severity="secondary"
          class="ml-auto"
          data-testid="ops-jobs-refresh"
          [attr.aria-label]="'operations.refresh' | transloco"
          (click)="reload()"
        >
          <i class="pi pi-refresh" aria-hidden="true"></i>
        </button>
      </div>

      <p class="text-muted-color text-sm">{{ 'operations.jobs.intro' | transloco }}</p>

      @switch (state().kind) {
        @case ('loading') {
          @for (i of [1, 2, 3, 4, 5]; track i) {
            <p-skeleton height="2.5rem" />
          }
        }
        @case ('error') {
          <p class="text-sm" role="alert" data-testid="ops-jobs-failed">
            {{ 'operations.jobs.failed' | transloco }} ·
            <button type="button" class="text-primary underline" (click)="reload()">
              {{ 'schools.retry' | transloco }}
            </button>
          </p>
        }
        @default {
          <div class="border-border overflow-x-auto rounded-md border">
            <table class="w-full min-w-[56rem] text-sm" data-testid="ops-jobs-table">
              <caption class="sr-only">
                {{
                  'operations.jobs.title' | transloco
                }}
              </caption>
              <thead>
                <tr class="border-border text-muted-color border-b text-left text-xs">
                  <th scope="col" class="px-3 py-2 font-medium">
                    {{ 'operations.jobs.columns.job' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">
                    {{ 'operations.jobs.columns.every' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">
                    {{ 'operations.jobs.columns.state' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">
                    {{ 'operations.jobs.columns.lastRun' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2 font-medium">
                    {{ 'operations.jobs.columns.lastFailure' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2 text-right font-medium">
                    {{ 'operations.jobs.columns.failures7d' | transloco }}
                  </th>
                  <th scope="col" class="px-3 py-2"><span class="sr-only">—</span></th>
                </tr>
              </thead>
              <tbody>
                @for (row of rows(); track row.key) {
                  @let job = row.job;
                  @let open = expanded().has(row.key);
                  <tr
                    class="border-border border-b align-top"
                    data-testid="ops-job"
                    [attr.data-job]="row.key"
                    [attr.data-health]="row.health"
                  >
                    <td class="px-3 py-2">
                      <div class="flex flex-col gap-0.5">
                        <span class="font-medium">
                          @if (row.known) {
                            {{ 'operations.jobs.names.' + job.job + '.title' | transloco }}
                          } @else {
                            {{ job.job }}
                          }
                        </span>
                        @if (row.known) {
                          <span class="text-muted-color text-xs">
                            {{ 'operations.jobs.names.' + job.job + '.what' | transloco }}
                          </span>
                        }
                        <span class="text-muted-color font-mono text-xs" data-testid="ops-job-id">
                          @if (row.knownService) {
                            {{ 'operations.services.' + job.service | transloco }}
                          } @else {
                            {{ job.service }}
                          }
                          · {{ job.job }}
                        </span>
                      </div>
                    </td>
                    <td class="px-3 py-2 whitespace-nowrap" data-testid="ops-job-every">
                      {{ 'operations.period.' + row.period.key | transloco: { n: row.period.n } }}
                    </td>
                    <td class="px-3 py-2 whitespace-nowrap" data-testid="ops-job-health">
                      <p-tag
                        [severity]="healthSeverity[row.health]"
                        [value]="'operations.health.' + row.health | transloco"
                      />
                    </td>
                    <td class="px-3 py-2 text-xs" data-testid="ops-job-last">
                      @if (job.lastRun; as run) {
                        <span class="block whitespace-nowrap">{{ moment(run.finishedAt) }}</span>
                        <span class="text-muted-color block">
                          {{ 'operations.triggers.' + run.trigger | transloco }}
                          @if (run.mode) {
                            · {{ 'operations.modes.' + run.mode | transloco }}
                          }
                          ·
                          <p-tag
                            [severity]="outcomeSeverity[run.outcome]"
                            [value]="'operations.outcomes.' + run.outcome | transloco"
                          />
                        </span>
                        @if (summary(run); as s) {
                          <span class="text-muted-color block font-mono">{{ s }}</span>
                        }
                      } @else {
                        <span class="text-muted-color">{{
                          'operations.jobs.never' | transloco
                        }}</span>
                      }
                    </td>
                    <td class="px-3 py-2 text-xs" data-testid="ops-job-failure">
                      @if (job.lastFailure; as failure) {
                        <span class="block whitespace-nowrap">{{
                          moment(failure.finishedAt)
                        }}</span>
                        @if (failure.error) {
                          <span class="text-muted-color block break-words">{{
                            failure.error
                          }}</span>
                        }
                      } @else {
                        <span class="text-muted-color">—</span>
                      }
                    </td>
                    <td
                      class="px-3 py-2 text-right tabular-nums"
                      [class.text-red-600]="job.failures7d > 0"
                      data-testid="ops-job-failures"
                    >
                      {{ job.failures7d }}
                    </td>
                    <td class="px-3 py-2 text-right">
                      <button
                        type="button"
                        pButton
                        size="small"
                        severity="secondary"
                        [text]="true"
                        [attr.aria-expanded]="open"
                        [attr.aria-controls]="'ops-job-history-' + $index"
                        data-testid="ops-job-toggle"
                        (click)="toggle(row.key)"
                      >
                        <i
                          class="pi"
                          [class.pi-chevron-down]="!open"
                          [class.pi-chevron-up]="open"
                          aria-hidden="true"
                        ></i>
                        {{ 'operations.jobs.history' | transloco }}
                      </button>
                    </td>
                  </tr>
                  @if (open) {
                    <tr class="border-border border-b" [id]="'ops-job-history-' + $index">
                      <td colspan="7" class="bg-surface-50 dark:bg-surface-900 px-3 py-3">
                        <app-job-runs-panel [service]="job.service" [job]="job.job" />
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>
          @if (generatedAt(); as at) {
            <p class="text-muted-color text-xs" data-testid="ops-jobs-generated">
              {{ 'operations.jobs.generatedAt' | transloco: { when: moment(at) } }}
            </p>
          }
        }
      }
    </section>
  `,
})
export class OpsJobsPage {
  private readonly api = inject(OperationsApi);
  private readonly lang = inject(LanguageService).current;

  protected readonly healthSeverity = JOB_HEALTH_SEVERITY;
  protected readonly outcomeSeverity = RUN_OUTCOME_SEVERITY;

  private readonly resource = rxResource({ stream: () => this.api.invoke(adminJobsList) });
  protected readonly state = computed(() => stateOf(this.resource));

  /** Rows with their history open, by `service/job`. */
  protected readonly expanded = signal<ReadonlySet<string>>(new Set());

  protected readonly rows = computed<JobRow[]>(() => {
    const state = this.state();
    if (state.kind !== 'ready') return [];
    return state.value.items.map((job) => ({
      key: `${job.service}/${job.job}`,
      job,
      health: jobHealth(job),
      period: periodText(job.expectedEveryMinutes),
      known: isKnownJob(job.service, job.job),
      knownService: isKnownService(job.service),
    }));
  });

  /** Rows that need a look: never reported, silent or failed last time. */
  protected readonly counts = computed(() => {
    if (this.state().kind !== 'ready') return null;
    const attention = this.rows().filter((r) =>
      (['never', 'silent', 'failed'] as JobHealth[]).includes(r.health),
    ).length;
    return { attention };
  });

  protected readonly generatedAt = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.value.generatedAt : null;
  });

  protected reload(): void {
    this.resource.reload();
  }

  protected toggle(key: string): void {
    this.expanded.update((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected moment(iso: string): string {
    return formatMoment(iso, this.lang());
  }

  protected summary(run: JobRunDto): string | null {
    return summaryText(run.summary);
  }
}

interface JobRow {
  readonly key: string;
  readonly job: JobOverviewDto;
  readonly health: JobHealth;
  readonly period: PeriodText;
  readonly known: boolean;
  readonly knownService: boolean;
}
