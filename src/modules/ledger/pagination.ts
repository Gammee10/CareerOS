export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 100;
export const MAX_SAFE_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / MAX_PAGE_SIZE);

/** Parse a 1-based query parameter string into a safe page integer, or `undefined`. */
export function parsePageParam(raw: string | null | undefined): number | undefined {
  if (!raw) return undefined;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_SAFE_PAGE) {
    return undefined;
  }
  return parsed;
}

/** Normalize page and pageSize into safe integer bounds that cannot overflow SQL offset. */
export function normalizePagination(options: { page?: number; pageSize?: number } = {}): {
  page: number;
  pageSize: number;
  offset: number;
} {
  const rawPageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
  const truncatedSize = Number.isFinite(rawPageSize) ? Math.trunc(rawPageSize) : DEFAULT_PAGE_SIZE;
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, truncatedSize));

  const rawPage = options.page ?? 1;
  const truncatedPage = Number.isFinite(rawPage) ? Math.trunc(rawPage) : 1;
  const page =
    Number.isSafeInteger(truncatedPage) && truncatedPage >= 1 && truncatedPage <= MAX_SAFE_PAGE
      ? truncatedPage
      : 1;

  return {
    page,
    pageSize,
    offset: (page - 1) * pageSize,
  };
}
