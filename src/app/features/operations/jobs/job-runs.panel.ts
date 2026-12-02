import { Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { Subscription } from 'rxjs';
import { adminJobsRuns } from '../../../api/operations/functions';
import { JobRunDto } from '../../../api/operations/models/job-run-dto';
import { OperationsApi } from '../../../api/operations/operations-api';
import { LanguageService } from '../../../core/i18n/language.service';
import { formatMoment } from '../../schools/card/journal/journal-format';
import { RUN_OUTCOME_SEVERITY, durationText, summaryText } from '../ops-model';

/** Runs per page of the history. */
export const JOB_RUNS_PAGE = 20;

/**
 * The history of one job (`…/jobs/:service/:job/runs`, newest first, 90 days): "more" appends the
 * next page by the server cursor; a failed "more" keeps what is on screen.
 */
@Component({
  selector: 'app-job-runs-panel',
  imports: [TranslocoPipe, ButtonDirective, Skeleton, Tag],
  template: `
    <div class="flex flex-col gap-2" data-testid="job-runs">
      @if (items().length === 0 && loading()) {
        <p-skeleton height="1.5rem" />
        <p-skeleton height="1.5rem" />
      } @else if (items().length === 0 && failed()) {
        <p class="text-sm" role="alert" data-testid="job-runs-failed">
          {{ 'operations.jobs.historyFailed' | transloco }} ·
          <button type="button" class="text-primary underline" (click)="load()">
            {{ 'schools.retry' | transloco }}
          </button>
        </p>
      } @else if (items().length === 0) {
        <p class="text-muted-color text-sm" data-testid="job-runs-empty">
          {{ 'operations.jobs.noRuns' | transloco }}
        </p>
      } @else {
        <div class="border-border overflow-x-auto rounded-md border">
          <table class="w-full min-w-[40rem] text-xs">
            <caption class="sr-only">
              {{
                'operations.jobs.historyCaption' | transloco
              }}
            </caption>
            <thead>
              <tr class="border-border text-muted-color border-b text-left">
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.jobs.runs.started' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.jobs.runs.trigger' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.jobs.runs.duration' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.jobs.runs.summary' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.jobs.runs.outcome' | transloco }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (run of items(); track run.runId) {
                <tr
                  class="border-border border-b align-top last:border-b-0"
                  data-testid="job-run"
                  [attr.data-outcome]="run.outcome"
                >
                  <td class="px-3 py-2 whitespace-nowrap">{{ moment(run.startedAt) }}</td>
                  <td class="px-3 py-2">
                    {{ 'operations.triggers.' + run.trigger | transloco }}
                    @if (run.mode) {
                      <span class="text-muted-color">
                        · {{ 'operations.modes.' + run.mode | transloco }}
                      </span>
                    }
                  </td>
                  <td class="px-3 py-2 whitespace-nowrap tabular-nums">
                    {{ duration(run.durationMs) }}
                  </td>
                  <td class="px-3 py-2 font-mono" data-testid="job-run-summary">
                    {{ summary(run) ?? '—' }}
                  </td>
                  <td class="px-3 py-2">
                    <p-tag
                      [severity]="severities[run.outcome]"
                      [value]="'operations.outcomes.' + run.outcome | transloco"
                    />
                    @if (run.quiet) {
                      <span class="text-muted-color ml-1">
                        {{ 'operations.jobs.quiet' | transloco }}
                      </span>
                    }
                    @if (run.error) {
                      <span
                        class="text-muted-color mt-1 block break-words"
                        data-testid="job-run-error"
                        >{{ run.error }}</span
                      >
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (failed()) {
          <p class="text-sm" role="alert" data-testid="job-runs-more-failed">
            {{ 'operations.jobs.historyFailed' | transloco }}
          </p>
        }
        @if (nextCursor()) {
          <div>
            <button
              type="button"
              pButton
              size="small"
              severity="secondary"
              [disabled]="loading()"
              data-testid="job-runs-more"
              (click)="load()"
            >
              @if (loading()) {
                <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
              }
              {{ 'operations.more' | transloco }}
            </button>
          </div>
        }
      }
    </div>
  `,
})
export class JobRunsPanel implements OnInit {
  readonly service = input.required<string>();
  readonly job = input.required<string>();

  private readonly api = inject(OperationsApi);
  private readonly lang = inject(LanguageService).current;

  protected readonly severities = RUN_OUTCOME_SEVERITY;
  protected readonly items = signal<JobRunDto[]>([]);
  protected readonly nextCursor = signal<string | null>(null);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  private running: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.running?.unsubscribe());
  }

  ngOnInit(): void {
    this.load();
  }

  /** The first page, or the next one after what is shown. */
  protected load(): void {
    if (this.loading()) return;
    this.loading.set(true);
    this.failed.set(false);
    const cursor = this.nextCursor();
    this.running = this.api
      .invoke(adminJobsRuns, {
        service: this.service(),
        job: this.job(),
        limit: JOB_RUNS_PAGE,
        ...(cursor ? { cursor } : {}),
      })
      .subscribe({
        next: (page) => {
          this.loading.set(false);
          this.items.update((items) => [...items, ...page.items]);
          this.nextCursor.set(page.nextCursor ?? null);
        },
        error: () => {
          this.loading.set(false);
          this.failed.set(true);
        },
      });
  }

  protected moment(iso: string): string {
    return formatMoment(iso, this.lang());
  }

  protected duration(ms: number): string {
    return durationText(ms);
  }

  protected summary(run: JobRunDto): string | null {
    return summaryText(run.summary);
  }
}
