import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { OPERATIONS_TABS } from './operations-tabs';

/**
 * `/operations/:tab` — the "Service" section (plan 96, step 18): what operations-service collects
 * from the other services — job reports, erasure confirmations, data archives. Read only, except
 * an extra archive by `super`; nothing here runs or retries another service's work.
 */
@Component({
  selector: 'app-operations-section-page',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TranslocoPipe],
  template: `
    <div class="flex flex-col gap-4">
      <h1 class="text-2xl font-semibold" data-testid="page-title">
        {{ 'nav.operations' | transloco }}
      </h1>

      <nav
        class="border-border flex gap-1 overflow-x-auto border-b"
        [attr.aria-label]="'operations.tabsLabel' | transloco"
        data-testid="operations-tabs"
      >
        @for (tab of tabs; track tab) {
          <a
            class="text-muted-color hover:text-fg -mb-px border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap"
            routerLinkActive="!border-primary !text-fg"
            ariaCurrentWhenActive="page"
            [routerLink]="['/operations', tab]"
            [attr.data-testid]="'operations-tab-' + tab"
          >
            {{ 'operations.tabs.' + tab | transloco }}
          </a>
        }
      </nav>

      <router-outlet />
    </div>
  `,
})
export class OperationsSectionPage {
  protected readonly tabs = OPERATIONS_TABS;
}
