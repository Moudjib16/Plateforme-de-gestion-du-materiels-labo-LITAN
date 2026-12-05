export type Pagination = { page: number; pageSize: number; skip: number; take: number };

const DEFAULTS = { page: 1, pageSize: 20, maxPageSize: 100 };

/** Lit `page` / `pageSize` d'une URL sans jamais dépasser les bornes. */
export function parsePagination(
  searchParams: URLSearchParams,
  maxPageSize = DEFAULTS.maxPageSize,
): Pagination {
  const page = Math.max(1, toInt(searchParams.get("page"), DEFAULTS.page));
  const pageSize = Math.min(maxPageSize, Math.max(1, toInt(searchParams.get("pageSize"), DEFAULTS.pageSize)));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

function toInt(value: string | null, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}
