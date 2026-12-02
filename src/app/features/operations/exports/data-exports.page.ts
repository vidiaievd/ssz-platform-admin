import {
  Component,
  DestroyRef,
  InjectionToken,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { EMPTY, Subscription, map } from 'rxjs';
import { adminDataExportsList, adminDataExportsRequest } from '../../../api/operations/functions';
import { DataExportAdminDto } from '../../../api/operations/models/data-export-admin-dto';
import { OperationsApi } from '../../../api/operations/operations-api';
import { AdminUsersApi } from '../../../core/auth/admin-users.api';
import { IfLevelDirective } from '../../../core/auth/if-level.directive';
import { LanguageService } from '../../../core/i18n/language.service';
import { ReasonDialog } from '../../../shared/reason-dialog/reason-dialog';
import { formatMoment } from '../../schools/card/journal/journal-format';
import { stateOf } from '../../schools/card/plan/school-plan.data';
import { isUuid, parseUserRef, sizeText } from '../ops-model';

const STATUS_SEVERITY: Readonly<
  Record<DataExportAdminDto['status'], 'info' | 'success' | 'danger' | 'secondary'>
> = {
  pending: 'info',
  collecting: 'info',
  ready: 'success',
  failed: 'danger',
  expired: 'secondary',
};

/** The e-mail lookup asks auth for this many accounts and keeps the exact match only. */
const EMAIL_LOOKUP_LIMIT = 10;

/** While an archive is waiting or being collected, the list is read again this often (ms). */
export const EXPORTS_POLL_MS = new InjectionToken<number>('EXPORTS_POLL_MS', {
  factory: () => 5_000,
});

/** What the "find a user" box ended with, besides a found account (that goes to the URL). */
type LookupProblem = 'invalid' | 'noAccount' | 'failed';

/**
 * `/operations/exports?user=<id>` — "Service → Exports" (plan 96, step 18): one user's archive
 * requests (90 days, newest first) and, for `super`, an extra archive past the learner's 30-day
 * limit, with a reason that lands in the admin journal. The archive itself reaches only the learner
 * (a letter and their «Security» screen) — the panel never gets a link. A user is found by id or by
 * the full e-mail (auth's list; a deleted account is found by id only).
 */
@Component({
  selector: 'app-data-exports-page',
  imports: [
    TranslocoPipe,
    RouterLink,
    ButtonDirective,
    InputText,
    Skeleton,
    Tag,
    IfLevelDirective,
    ReasonDialog,
  ],
  template: `
    <section class="flex flex-col gap-4" data-testid="ops-exports">
      <h2 class="text-base font-semibold">{{ 'operations.exports.title' | transloco }}</h2>
      <p class="text-muted-color text-sm">{{ 'operations.exports.intro' | transloco }}</p>

      <form class="flex flex-wrap items-center gap-2" (submit)="find($event)">
        <input
          pInputText
          class="w-full text-sm sm:w-96"
          [value]="text()"
          [placeholder]="'operations.exports.findPlaceholder' | transloco"
          [attr.aria-label]="'operations.exports.findLabel' | transloco"
          [invalid]="problem() === 'invalid'"
          data-testid="exports-user"
          (input)="onInput($event)"
        />
        <button
          type="submit"
          pButton
          size="small"
          [disabled]="looking()"
          data-testid="exports-find"
        >
          @if (looking()) {
            <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
          }
          {{ 'operations.find' | transloco }}
        </button>
      </form>
      @if (problem(); as p) {
        <p class="text-sm" role="alert" data-testid="exports-find-problem" [attr.data-problem]="p">
          {{ 'operations.exports.problems.' + p | transloco }}
        </p>
      }

      @if (userId(); as user) {
        <article
          class="border-border flex flex-col gap-3 rounded-md border p-4"
          data-testid="exports-user-card"
        >
          <div class="flex flex-wrap items-center gap-2">
            <h3 class="text-sm font-semibold">
              @if (email(); as e) {
                <span data-testid="exports-user-email">{{ e }}</span>
              }
              <span class="text-muted-color ml-1 font-mono text-xs" data-testid="exports-user-id">{{
                user
              }}</span>
            </h3>
            <a
              class="text-primary text-xs underline"
              [routerLink]="['/users', user]"
              data-testid="exports-user-link"
              >{{ 'operations.exports.openCard' | transloco }}</a
            >
            <button
              *appIfLevel="'super'"
              type="button"
              pButton
              size="small"
              class="ml-auto"
              data-testid="exports-request"
              (click)="dialogOpen.set(true)"
            >
              {{ 'operations.exports.request.open' | transloco }}
            </button>
          </div>

          @if (requested(); as r) {
            <p
              role="status"
              class="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-800 dark:bg-emerald-950"
              data-testid="exports-requested"
            >
              {{ 'operations.exports.request.done' | transloco: { when: moment(r.requestedAt) } }}
            </p>
          }

          @switch (state().kind) {
            @case ('loading') {
              <p-skeleton height="2.5rem" />
              <p-skeleton height="2.5rem" />
            }
            @case ('error') {
              <p class="text-sm" role="alert" data-testid="exports-failed">
                {{ 'operations.exports.failed' | transloco }} ·
                <button type="button" class="text-primary underline" (click)="resource.reload()">
                  {{ 'schools.retry' | transloco }}
                </button>
              </p>
            }
            @default {
              @if (items().length === 0) {
                <p class="text-muted-color text-sm" data-testid="exports-empty">
                  {{ 'operations.exports.empty' | transloco }}
                </p>
              } @else {
                <div class="border-border overflow-x-auto rounded-md border">
                  <table class="w-full min-w-[48rem] text-xs" data-testid="exports-table">
                    <caption class="sr-only">
                      {{
                        'operations.exports.title' | transloco
                      }}
                    </caption>
                    <thead>
                      <tr class="border-border text-muted-color border-b text-left">
                        <th scope="col" class="px-3 py-2 font-medium">
                          {{ 'operations.exports.columns.requested' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 font-medium">
                          {{ 'operations.exports.columns.by' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 font-medium">
                          {{ 'operations.exports.columns.status' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 font-medium">
                          {{ 'operations.exports.columns.finished' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 font-medium">
                          {{ 'operations.exports.columns.expires' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 text-right font-medium">
                          {{ 'operations.exports.columns.size' | transloco }}
                        </th>
                        <th scope="col" class="px-3 py-2 text-right font-medium">
                          {{ 'operations.exports.columns.files' | transloco }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of items(); track row.id) {
                        <tr
                          class="border-border border-b align-top last:border-b-0"
                          data-testid="export-row"
                          [attr.data-status]="row.status"
                        >
                          <td class="px-3 py-2 whitespace-nowrap">{{ moment(row.requestedAt) }}</td>
                          <td class="px-3 py-2" data-testid="export-trigger">
                            {{ 'operations.exports.trigger.' + row.trigger | transloco }}
                          </td>
                          <td class="px-3 py-2" data-testid="export-status">
                            <p-tag
                              [severity]="severities[row.status]"
                              [value]="'operations.exports.status.' + row.status | transloco"
                            />
                            @if (row.failureReason) {
                              <span
                                class="text-muted-color mt-1 block"
                                data-testid="export-failure"
                              >
                                {{ 'operations.exports.failure.' + row.failureReason | transloco }}
                              </span>
                            }
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            {{ row.finishedAt ? moment(row.finishedAt) : '—' }}
                          </td>
                          <td class="px-3 py-2 whitespace-nowrap">
                            {{ row.expiresAt ? moment(row.expiresAt) : '—' }}
                          </td>
                          <td class="px-3 py-2 text-right tabular-nums">
                            {{ size(row.sizeBytes) }}
                          </td>
                          <td class="px-3 py-2 text-right tabular-nums">{{ row.filesCount }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
          }
        </article>

        <app-reason-dialog
          [(visible)]="dialogOpen"
          [header]="'operations.exports.request.title' | transloco"
          [confirmLabel]="'operations.exports.request.confirm' | transloco"
          level="super"
          [action]="request"
          (done)="onRequested($event)"
        >
          <p class="text-sm" data-testid="exports-request-note">
            {{ 'operations.exports.request.note' | transloco }}
          </p>
        </app-reason-dialog>
      } @else if (!problem()) {
        <p class="text-muted-color text-sm" data-testid="exports-no-user">
          {{ 'operations.exports.noUser' | transloco }}
        </p>
      }
    </section>
  `,
})
export class DataExportsPage {
  private readonly api = inject(OperationsApi);
  private readonly users = inject(AdminUsersApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly lang = inject(LanguageService).current;

  protected readonly severities = STATUS_SEVERITY;

  /** The account in the URL (`?user=`); a bad value is ignored. */
  protected readonly userId = toSignal(
    this.route.queryParamMap.pipe(
      map((params) => {
        const user = params.get('user');
        return user && isUuid(user) ? user.toLowerCase() : null;
      }),
    ),
    { requireSync: true },
  );

  protected readonly resource = rxResource({
    params: () => this.userId() ?? undefined,
    stream: ({ params: userId }) => this.api.invoke(adminDataExportsList, { userId }),
  });
  protected readonly state = computed(() => stateOf(this.resource));
  protected readonly items = computed(() => {
    const state = this.state();
    return state.kind === 'ready' ? state.value.items : [];
  });

  protected readonly text = signal(this.userId() ?? '');
  protected readonly problem = signal<LookupProblem | null>(null);
  protected readonly looking = signal(false);
  /** The e-mail the account was found by; known only after a lookup from this page. */
  private readonly found = signal<{ id: string; email: string } | null>(null);
  protected readonly email = computed(() => {
    const found = this.found();
    return found && found.id === this.userId() ? found.email : null;
  });

  protected readonly dialogOpen = signal(false);
  /** The extra archive made from here, until another user is opened. */
  protected readonly requested = signal<DataExportAdminDto | null>(null);
  private lookup: Subscription | null = null;
  private readonly pollMs = inject(EXPORTS_POLL_MS);

  /** An archive is still on its way: its row changes by itself (collection takes seconds). */
  private readonly inProgress = computed(() =>
    this.items().some((row) => row.status === 'pending' || row.status === 'collecting'),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => this.lookup?.unsubscribe());
    // Keyed on every answer (not on `inProgress`, which stays true from one read to the next),
    // and never while a read is going.
    effect((onCleanup) => {
      this.resource.value();
      if (this.resource.isLoading() || !this.inProgress()) return;
      const timer = setTimeout(() => this.resource.reload(), this.pollMs);
      onCleanup(() => clearTimeout(timer));
    });
  }

  protected readonly request = (reason: string) => {
    const userId = this.userId();
    return userId ? this.api.invoke(adminDataExportsRequest, { body: { userId, reason } }) : EMPTY;
  };

  protected onInput(event: Event): void {
    this.text.set((event.target as HTMLInputElement).value);
    this.problem.set(null);
  }

  protected find(event: Event): void {
    event.preventDefault();
    const ref = parseUserRef(this.text());
    this.lookup?.unsubscribe();
    if (ref.kind === 'invalid') {
      this.problem.set(this.text().trim() === '' ? null : 'invalid');
      return;
    }
    if (ref.kind === 'id') {
      this.open(ref.id);
      return;
    }
    this.looking.set(true);
    const wanted = ref.email.toLowerCase();
    this.lookup = this.users.list({ search: ref.email, limit: EMAIL_LOOKUP_LIMIT }).subscribe({
      next: (page) => {
        this.looking.set(false);
        const match = page.items.find((u) => u.email.toLowerCase() === wanted);
        if (!match) {
          this.problem.set('noAccount');
          return;
        }
        this.found.set({ id: match.id, email: match.email });
        this.open(match.id);
      },
      error: () => {
        this.looking.set(false);
        this.problem.set('failed');
      },
    });
  }

  protected onRequested(created: DataExportAdminDto): void {
    this.requested.set(created);
    this.resource.reload();
  }

  protected moment(iso: string): string {
    return formatMoment(iso, this.lang());
  }

  protected size(bytes: number | null | undefined): string {
    return sizeText(bytes);
  }

  private open(userId: string): void {
    this.problem.set(null);
    if (userId === this.userId()) {
      // The same user again: the URL does not change, so read the list again here.
      this.resource.reload();
      return;
    }
    this.requested.set(null);
    void this.router.navigate([], { relativeTo: this.route, queryParams: { user: userId } });
  }
}
