import { Component, computed, inject, signal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Paginator, PaginatorState } from 'primeng/paginator';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { map } from 'rxjs';
import { adminErasuresList } from '../../../api/operations/functions';
import { OperationsApi } from '../../../api/operations/operations-api';
import { LanguageService } from '../../../core/i18n/language.service';
import { formatMoment } from '../../schools/card/journal/journal-format';
import { stateOf } from '../../schools/card/plan/school-plan.data';
import { isKnownService, isUuid } from '../ops-model';
import { ErasureDetailPanel } from './erasure-detail.panel';
import {
  ERASURES_PAGE_SIZE,
  ERASURE_SEVERITY,
  ERASURE_STATUSES,
  ErasureStatus,
  ErasuresQuery,
  parseErasuresQuery,
  toErasuresQueryParams,
} from './erasure-status';

/**
 * `/operations/erasures` — "Service → Erasure" (plan 96, step 18): every deleted account and which
 * of the twelve services confirmed its erasure (`ops.user.erased`). Open ones first, oldest first —
 * so the overdue lead; then complete ones, newest first (the server's order). A row unfolds the
 * services; an id typed in the box opens that account. Read only: a silent service is chased there.
 */
@Component({
  selector: 'app-erasures-page',
  imports: [
    TranslocoPipe,
    ButtonDirective,
    InputText,
    Paginator,
    Skeleton,
    Tag,
    ErasureDetailPanel,
  ],
  template: `
    <section class="flex flex-col gap-4" data-testid="ops-erasures">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-base font-semibold">{{ 'operations.erasures.title' | transloco }}</h2>
        <button
          type="button"
          pButton
          size="small"
          severity="secondary"
          class="ml-auto"
          data-testid="erasures-refresh"
          [attr.aria-label]="'operations.refresh' | transloco"
          (click)="resource.reload()"
        >
          <i class="pi pi-refresh" aria-hidden="true"></i>
        </button>
      </div>

      <p class="text-muted-color text-sm">{{ 'operations.erasures.intro' | transloco }}</p>

      <div class="flex flex-wrap items-center gap-2">
        <div
          class="flex flex-wrap gap-1"
          role="group"
          [attr.aria-label]="'operations.erasures.filterLabel' | transloco"
        >
          <button
            type="button"
            pButton
            size="small"
            severity="secondary"
            [outlined]="query().status !== null"
            [attr.aria-pressed]="query().status === null"
            data-testid="erasures-status-all"
            (click)="setStatus(null)"
          >
            {{ 'operations.erasures.all' | transloco }}
          </button>
          @for (status of statuses; track status) {
            <button
              type="button"
              pButton
              size="small"
              severity="secondary"
              [outlined]="query().status !== status"
              [attr.aria-pressed]="query().status === status"
              [attr.data-testid]="'erasures-status-' + status"
              (click)="setStatus(status)"
            >
              {{ 'operations.erasures.status.' + status | transloco }}
            </button>
          }
        </div>

        <form class="ml-auto flex flex-wrap items-center gap-2" (submit)="findUser($event)">
          <input
            pInputText
            class="w-full font-mono text-xs sm:w-80"
            [value]="userText()"
            [placeholder]="'operations.userIdPlaceholder' | transloco"
            [attr.aria-label]="'operations.erasures.findLabel' | transloco"
            [invalid]="userInvalid()"
            data-testid="erasures-user"
            (input)="onUserInput($event)"
          />
          <button type="submit" pButton size="small" data-testid="erasures-find">
            {{ 'operations.find' | transloco }}
          </button>
        </form>
      </div>
      @if (userInvalid()) {
        <p class="text-xs text-red-600 dark:text-red-400" data-testid="erasures-user-invalid">
          {{ 'operations.userIdInvalid' | transloco }}
        </p>
      }

      @if (query().user; as user) {
        <article
          class="border-border flex flex-col gap-2 rounded-md border p-4"
          data-testid="erasure-found"
        >
          <div class="flex items-center gap-2">
            <h3 class="text-sm font-semibold">{{ 'operations.erasures.account' | transloco }}</h3>
            <button
              type="button"
              pButton
              size="small"
              severity="secondary"
              [text]="true"
              class="ml-auto"
              data-testid="erasure-found-close"
              [attr.aria-label]="'operations.close' | transloco"
              (click)="closeUser()"
            >
              <i class="pi pi-times" aria-hidden="true"></i>
            </button>
          </div>
          <app-erasure-detail-panel [userId]="user" />
        </article>
      }

      @switch (state().kind) {
        @case ('loading') {
          @for (i of [1, 2, 3]; track i) {
            <p-skeleton height="2.5rem" />
          }
        }
        @case ('error') {
          <p class="text-sm" role="alert" data-testid="erasures-failed">
            {{ 'operations.erasures.failed' | transloco }} ·
            <button type="button" class="text-primary underline" (click)="resource.reload()">
              {{ 'schools.retry' | transloco }}
            </button>
          </p>
        }
        @default {
          @if (page(); as p) {
            <p class="text-muted-color text-xs" data-testid="erasures-overdue-hours">
              {{ 'operations.erasures.overdueAfter' | transloco: { hours: p.overdueHours } }}
            </p>
            @if (p.items.length === 0) {
              <p class="text-muted-color text-sm" data-testid="erasures-empty">
                {{ 'operations.erasures.empty' | transloco }}
              </p>
            } @else {
              <div class="border-border overflow-x-auto rounded-md border">
                <table class="w-full min-w-[48rem] text-sm" data-testid="erasures-table">
                  <caption class="sr-only">
                    {{
                      'operations.erasures.title' | transloco
                    }}
                  </caption>
                  <thead>
                    <tr class="border-border text-muted-color border-b text-left text-xs">
                      <th scope="col" class="px-3 py-2 font-medium">
                        {{ 'operations.erasures.columns.user' | transloco }}
                      </th>
                      <th scope="col" class="px-3 py-2 font-medium">
                        {{ 'operations.erasures.columns.status' | transloco }}
                      </th>
                      <th scope="col" class="px-3 py-2 font-medium">
                        {{ 'operations.erasures.columns.deletedAt' | transloco }}
                      </th>
                      <th scope="col" class="px-3 py-2 font-medium">
                        {{ 'operations.erasures.columns.reported' | transloco }}
                      </th>
                      <th scope="col" class="px-3 py-2 font-medium">
                        {{ 'operations.erasures.columns.missing' | transloco }}
                      </th>
                      <th scope="col" class="px-3 py-2"><span class="sr-only">—</span></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of p.items; track row.userId) {
                      @let open = expanded().has(row.userId);
                      <tr
                        class="border-border border-b align-top"
                        data-testid="erasure-row"
                        [attr.data-user]="row.userId"
                        [attr.data-status]="row.status"
                      >
                        <td class="px-3 py-2 font-mono text-xs">{{ row.userId }}</td>
                        <td class="px-3 py-2">
                          <p-tag
                            [severity]="severities[row.status]"
                            [value]="'operations.erasures.status.' + row.status | transloco"
                          />
                        </td>
                        <td class="px-3 py-2 text-xs whitespace-nowrap">
                          {{ moment(row.deletedAt ?? row.openedAt) }}
                          @if (row.completedAt) {
                            <span class="text-muted-color block">
                              {{
                                'operations.erasures.completedAt'
                                  | transloco: { when: moment(row.completedAt) }
                              }}
                            </span>
                          }
                        </td>
                        <td class="px-3 py-2 tabular-nums" data-testid="erasure-row-reported">
                          {{ row.reported }} / {{ row.expected }}
                        </td>
                        <td class="px-3 py-2 text-xs" data-testid="erasure-row-missing">
                          @for (s of row.missing; track s; let last = $last) {
                            @if (knownService(s)) {
                              {{ 'operations.services.' + s | transloco }}
                            } @else {
                              <span class="font-mono">{{ s }}</span>
                            }
                            @if (!last) {
                              ,
                            }
                          } @empty {
                            <span class="text-muted-color">—</span>
                          }
                        </td>
                        <td class="px-3 py-2 text-right">
                          <button
                            type="button"
                            pButton
                            size="small"
                            severity="secondary"
                            [text]="true"
                            [attr.aria-expanded]="open"
                            data-testid="erasure-row-toggle"
                            (click)="toggle(row.userId)"
                          >
                            <i
                              class="pi"
                              [class.pi-chevron-down]="!open"
                              [class.pi-chevron-up]="open"
                              aria-hidden="true"
                            ></i>
                            {{ 'operations.erasures.services' | transloco }}
                          </button>
                        </td>
                      </tr>
                      @if (open) {
                        <tr class="border-border border-b">
                          <td colspan="6" class="bg-surface-50 dark:bg-surface-900 px-3 py-3">
                            <app-erasure-detail-panel [userId]="row.userId" />
                          </td>
                        </tr>
                      }
                    }
                  </tbody>
                </table>
              </div>
              @if (p.total > pageSize) {
                <p-paginator
                  [first]="(query().page - 1) * pageSize"
                  [rows]="pageSize"
                  [totalRecords]="p.total"
                  data-testid="erasures-paginator"
                  (onPageChange)="onPage($event)"
                />
              }
            }
          }
        }
      }
    </section>
  `,
})
export class ErasuresPage {
  private readonly api = inject(OperationsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly lang = inject(LanguageService).current;

  protected readonly statuses = ERASURE_STATUSES;
  protected readonly severities = ERASURE_SEVERITY;
  protected readonly pageSize = ERASURES_PAGE_SIZE;

  protected readonly query = toSignal(this.route.queryParamMap.pipe(map(parseErasuresQuery)), {
    requireSync: true,
  });

  /** What the list is read by; opening an account (`user`) does not read it again. */
  private readonly listParams = computed(
    () => ({ status: this.query().status, page: this.query().page }),
    { equal: (a, b) => a.status === b.status && a.page === b.page },
  );

  protected readonly resource = rxResource({
    params: () => this.listParams(),
    stream: ({ params }) =>
      this.api.invoke(adminErasuresList, {
        ...(params.status ? { status: params.status } : {}),
        page: params.page,
        limit: ERASURES_PAGE_SIZE,
      }),
  });
  protected readonly state = computed(() => stateOf(this.resource));
  protected readonly page = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.value : null;
  });

  protected readonly expanded = signal<ReadonlySet<string>>(new Set());
  protected readonly userText = signal(this.query().user ?? '');
  protected readonly userInvalid = signal(false);

  protected setStatus(status: ErasureStatus | null): void {
    this.navigate({ ...this.query(), status, page: 1 });
  }

  protected onPage(event: PaginatorState): void {
    const page = Math.floor((event.first ?? 0) / ERASURES_PAGE_SIZE) + 1;
    if (page !== this.query().page) this.navigate({ ...this.query(), page });
  }

  protected onUserInput(event: Event): void {
    this.userText.set((event.target as HTMLInputElement).value);
    this.userInvalid.set(false);
  }

  protected findUser(event: Event): void {
    event.preventDefault();
    const value = this.userText().trim();
    if (!isUuid(value)) {
      this.userInvalid.set(value !== '');
      return;
    }
    this.navigate({ ...this.query(), user: value.toLowerCase() });
  }

  protected closeUser(): void {
    this.userText.set('');
    this.navigate({ ...this.query(), user: null });
  }

  protected toggle(userId: string): void {
    this.expanded.update((set) => {
      const next = new Set(set);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  protected knownService(service: string): boolean {
    return isKnownService(service);
  }

  protected moment(iso: string): string {
    return formatMoment(iso, this.lang());
  }

  private navigate(query: ErasuresQuery): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: toErasuresQueryParams(query),
    });
  }
}
