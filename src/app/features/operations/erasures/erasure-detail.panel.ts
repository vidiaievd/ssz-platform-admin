import { Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { Skeleton } from 'primeng/skeleton';
import { Tag } from 'primeng/tag';
import { adminErasuresGet } from '../../../api/operations/functions';
import { ErasureServiceDto } from '../../../api/operations/models/erasure-service-dto';
import { OperationsApi } from '../../../api/operations/operations-api';
import { ApiError } from '../../../core/auth/api-error';
import { LanguageService } from '../../../core/i18n/language.service';
import { formatMoment } from '../../schools/card/journal/journal-format';
import { isKnownService, summaryText } from '../ops-model';
import { ERASURE_SEVERITY } from './erasure-status';

/**
 * One deleted account's erasure, service by service (`…/erasures/:userId`): who confirmed, what it
 * removed, when. A 404 means the ledger never heard of the user — said so, not as a failure.
 */
@Component({
  selector: 'app-erasure-detail-panel',
  imports: [TranslocoPipe, Skeleton, Tag],
  template: `
    <div class="flex flex-col gap-2" data-testid="erasure-detail">
      @if (resource.isLoading()) {
        <p-skeleton height="1.5rem" />
        <p-skeleton height="6rem" />
      } @else if (notFound()) {
        <p class="text-muted-color text-sm" data-testid="erasure-not-found">
          {{ 'operations.erasures.notFound' | transloco }}
        </p>
      } @else if (resource.error()) {
        <p class="text-sm" role="alert" data-testid="erasure-detail-failed">
          {{ 'operations.erasures.detailFailed' | transloco }} ·
          <button type="button" class="text-primary underline" (click)="resource.reload()">
            {{ 'schools.retry' | transloco }}
          </button>
        </p>
      } @else if (resource.value(); as detail) {
        <p class="flex flex-wrap items-center gap-2 text-sm">
          <span class="font-mono text-xs" data-testid="erasure-detail-user">{{
            detail.userId
          }}</span>
          <p-tag
            [severity]="severities[detail.status]"
            [value]="'operations.erasures.status.' + detail.status | transloco"
          />
          <span class="text-muted-color text-xs" data-testid="erasure-detail-count">
            {{
              'operations.erasures.reportedOf'
                | transloco: { reported: detail.reported, expected: detail.expected }
            }}
          </span>
        </p>
        <div class="border-border overflow-x-auto rounded-md border">
          <table class="w-full min-w-[36rem] text-xs">
            <caption class="sr-only">
              {{
                'operations.erasures.detailCaption' | transloco
              }}
            </caption>
            <thead>
              <tr class="border-border text-muted-color border-b text-left">
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.erasures.columns.service' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.erasures.columns.outcome' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.erasures.columns.removed' | transloco }}
                </th>
                <th scope="col" class="px-3 py-2 font-medium">
                  {{ 'operations.erasures.columns.erasedAt' | transloco }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (s of detail.services; track s.service) {
                <tr
                  class="border-border border-b last:border-b-0"
                  data-testid="erasure-service"
                  [attr.data-service]="s.service"
                  [attr.data-reported]="s.reported"
                >
                  <td class="px-3 py-2">
                    @if (knownService(s.service)) {
                      {{ 'operations.services.' + s.service | transloco }}
                    } @else {
                      <span class="font-mono">{{ s.service }}</span>
                    }
                  </td>
                  <td class="px-3 py-2" data-testid="erasure-service-outcome">
                    @if (s.reported) {
                      <p-tag
                        severity="success"
                        [value]="
                          'operations.erasures.outcomes.' + (s.outcome ?? 'erased') | transloco
                        "
                      />
                    } @else {
                      <p-tag
                        [severity]="detail.status === 'overdue' ? 'danger' : 'warn'"
                        [value]="'operations.erasures.waiting' | transloco"
                      />
                    }
                  </td>
                  <td class="px-3 py-2 font-mono">{{ counts(s) ?? '—' }}</td>
                  <td class="px-3 py-2 whitespace-nowrap">
                    {{ s.erasedAt ? moment(s.erasedAt) : '—' }}
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>
  `,
})
export class ErasureDetailPanel {
  readonly userId = input.required<string>();

  private readonly api = inject(OperationsApi);
  private readonly lang = inject(LanguageService).current;

  protected readonly severities = ERASURE_SEVERITY;

  protected readonly resource = rxResource({
    params: () => this.userId(),
    stream: ({ params: userId }) => this.api.invoke(adminErasuresGet, { userId }),
  });

  protected readonly notFound = computed(() => {
    const error = this.resource.error();
    return error ? ApiError.from(error).status === 404 : false;
  });

  protected knownService(service: string): boolean {
    return isKnownService(service);
  }

  protected counts(s: ErasureServiceDto): string | null {
    return summaryText(s.counts);
  }

  protected moment(iso: string): string {
    return formatMoment(iso, this.lang());
  }
}
