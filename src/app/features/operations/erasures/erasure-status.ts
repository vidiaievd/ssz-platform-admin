import { ParamMap, Params } from '@angular/router';
import { isUuid } from '../ops-model';

/** Status of an erasure as operations-service counts it at read time. */
export const ERASURE_STATUSES = ['overdue', 'pending', 'complete'] as const;
export type ErasureStatus = (typeof ERASURE_STATUSES)[number];

export const ERASURE_SEVERITY: Readonly<Record<ErasureStatus, 'danger' | 'warn' | 'success'>> = {
  overdue: 'danger',
  pending: 'warn',
  complete: 'success',
};

/** Rows per page (the server takes 1–100). */
export const ERASURES_PAGE_SIZE = 25;

/** The "Erasure" tab as it is written in the URL: `status`, `page`, `user` (an opened account). */
export interface ErasuresQuery {
  /** null = every status. */
  readonly status: ErasureStatus | null;
  /** 1-based. */
  readonly page: number;
  /** An account looked up by id; null = none. */
  readonly user: string | null;
}

/** Bad values fall back silently, like every list of the panel. */
export function parseErasuresQuery(params: ParamMap): ErasuresQuery {
  const status = params.get('status');
  const page = Number(params.get('page'));
  const user = params.get('user');
  return {
    status: (ERASURE_STATUSES as readonly string[]).includes(status ?? '')
      ? (status as ErasureStatus)
      : null,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
    user: user && isUuid(user) ? user.toLowerCase() : null,
  };
}

/** Defaults are not written. */
export function toErasuresQueryParams(query: ErasuresQuery): Params {
  return {
    status: query.status ?? null,
    page: query.page > 1 ? query.page : null,
    user: query.user ?? null,
  };
}
