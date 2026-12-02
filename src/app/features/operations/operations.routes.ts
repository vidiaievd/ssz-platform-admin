import { Route, Routes } from '@angular/router';
import { DEFAULT_OPERATIONS_TAB, OPERATIONS_TABS, OperationsTab } from './operations-tabs';

/** The component of every tab of the section. */
const TAB_COMPONENTS: Record<OperationsTab, Route['loadComponent']> = {
  jobs: () => import('./jobs/ops-jobs.page').then((m) => m.OpsJobsPage),
  erasures: () => import('./erasures/erasures.page').then((m) => m.ErasuresPage),
  exports: () => import('./exports/data-exports.page').then((m) => m.DataExportsPage),
};

export const OPERATIONS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./operations-section.page').then((m) => m.OperationsSectionPage),
    children: [
      ...OPERATIONS_TABS.map((tab) => ({
        path: tab,
        data: { tab },
        loadComponent: TAB_COMPONENTS[tab],
      })),
      // `/operations` and any unknown tab: the first tab, at its own address.
      { path: '**', redirectTo: DEFAULT_OPERATIONS_TAB },
    ],
  },
];
