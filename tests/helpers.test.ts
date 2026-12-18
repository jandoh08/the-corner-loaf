import { afterEach, describe, expect, jest, test } from '@jest/globals';
import {
  formatDayList,
  getProductMax,
  isBakeItemActiveOnDate,
} from '../ts/helpers';
import type { BakeItem } from '../ts/types';

function makeItem(overrides: Partial<BakeItem> = {}): BakeItem {
  return {
    id: 'test-loaf',
    name: 'Test Loaf',
    description: 'A test loaf',
    schedule: { kind: 'daily' },
    pricing: { kind: 'single', price: 25 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: '/images/test.webp',
    imageAlt: 'Test loaf',
    ingredients: 'Flour, water, salt',
    allergens: ['Wheat (gluten)'],
    ...overrides,
  };
}

afterEach(() => {
  jest.useRealTimers();
});

describe('getProductMax', () => {
  test('returns the item maxQuantity when it is below the fallback cap', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 4 },
    });

    const result = getProductMax(item, 10);

    expect(result).toBe(4);
  });

  test('caps the returned quantity at fallbackMax when maxQuantity is higher', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 20 },
    });

    const result = getProductMax(item, 10);

    expect(result).toBe(10);
  });

  test('returns fallbackMax for walk-in-only items', () => {
    const item = makeItem({
      preOrder: { available: false, reason: 'Walk-in only' },
    });

    const result = getProductMax(item, 6);

    expect(result).toBe(6);
  });

  test('throws a RangeError when maxQuantity is zero', () => {
    const item = makeItem({
      name: 'Meat Pies',
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 0 },
    });

    expect(() => getProductMax(item)).toThrow(RangeError);
    expect(() => getProductMax(item)).toThrow(
      'Pre-order max quantity for Meat Pies must be a positive integer.'
    );
  });

  test('throws a RangeError when maxQuantity is not an integer', () => {
    const item = makeItem({
      name: 'Sourdough Loaf',
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 2.5 },
    });

    expect(() => getProductMax(item)).toThrow(RangeError);
  });
});

describe('formatDayList', () => {
  test('returns an empty string for an empty list', () => {
    expect(formatDayList([])).toBe('');
  });

  test('returns the single day unchanged', () => {
    expect(formatDayList(['Saturday'])).toBe('Saturday');
  });

  test('joins two days with an ampersand', () => {
    expect(formatDayList(['Thursday', 'Saturday'])).toBe('Thursday & Saturday');
  });

  test('joins three or more days with commas and a final ampersand', () => {
    expect(formatDayList(['Monday', 'Wednesday', 'Friday'])).toBe(
      'Monday, Wednesday & Friday'
    );
  });
});

describe('isBakeItemActiveOnDate', () => {
  test('returns true for non-seasonal items regardless of date', () => {
    const item = makeItem({ schedule: { kind: 'daily' } });

    expect(isBakeItemActiveOnDate(item, '01-01')).toBe(true);
  });

  test('includes the exact start and end dates of a same-year seasonal window', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '06-01',
        until: '08-31',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item, '06-01')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '08-31')).toBe(true);
  });

  test('excludes the days immediately outside a same-year seasonal window', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '06-01',
        until: '08-31',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item, '05-31')).toBe(false);
    expect(isBakeItemActiveOnDate(item, '09-01')).toBe(false);
  });

  test('handles a seasonal window that wraps across New Year', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Festive',
        from: '12-15',
        until: '01-10',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item, '12-20')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '01-05')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '12-14')).toBe(false);
    expect(isBakeItemActiveOnDate(item, '01-11')).toBe(false);
  });

  test('uses the current Accra date when monthDay is omitted', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-20T09:00:00Z'));
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Festive',
        from: '12-15',
        until: '01-10',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item)).toBe(true);
  });

  test('returns false using the current Accra date when outside season', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-15T09:00:00Z'));
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Festive',
        from: '12-15',
        until: '01-10',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item)).toBe(false);
  });
});
