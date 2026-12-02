/**
 * Tabs of the "Service" section (plan 96, step 18). Each tab is its own address under
 * `/operations`; `/operations` itself opens the first one.
 */
export const OPERATIONS_TABS = ['jobs', 'erasures', 'exports'] as const;

export type OperationsTab = (typeof OPERATIONS_TABS)[number];

export const DEFAULT_OPERATIONS_TAB: OperationsTab = 'jobs';
