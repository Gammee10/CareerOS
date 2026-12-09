import { describe, expect, it } from 'vitest';

import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  MAX_SAFE_PAGE,
  normalizePagination,
  parsePageParam,
} from './pagination';

describe('ledger pagination helpers', () => {
  it('parses valid 1-based integer page params and rejects invalid or huge values', () => {
    expect(parsePageParam(null)).toBeUndefined();
    expect(parsePageParam(undefined)).toBeUndefined();
    expect(parsePageParam('')).toBeUndefined();
    expect(parsePageParam('0')).toBeUndefined();
    expect(parsePageParam('-2')).toBeUndefined();
    expect(parsePageParam('1.5')).toBeUndefined();
    expect(parsePageParam('abc')).toBeUndefined();
    expect(parsePageParam('1e25')).toBeUndefined();
    expect(parsePageParam(String(MAX_SAFE_PAGE + 1))).toBeUndefined();
    expect(parsePageParam('1')).toBe(1);
    expect(parsePageParam('3')).toBe(3);
  });

  it('normalizes page and pageSize into safe SQL offset bounds', () => {
    expect(normalizePagination()).toEqual({ page: 1, pageSize: DEFAULT_PAGE_SIZE, offset: 0 });
    expect(normalizePagination({ page: 3, pageSize: 25 })).toEqual({
      page: 3,
      pageSize: 25,
      offset: 50,
    });
    expect(normalizePagination({ page: NaN, pageSize: NaN })).toEqual({
      page: 1,
      pageSize: DEFAULT_PAGE_SIZE,
      offset: 0,
    });
    expect(normalizePagination({ page: 1e25, pageSize: 500 })).toEqual({
      page: 1,
      pageSize: MAX_PAGE_SIZE,
      offset: 0,
    });
  });
});
