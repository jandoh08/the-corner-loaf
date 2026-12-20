import {
  formatDayList,
  getBakeryNow,
  getProductMax,
  isBakeItemActiveOnDate,
} from './helpers';
import type { BakeItem } from './types';

function makeItem(overrides: Partial<BakeItem> = {}): BakeItem {
  return {
    id: 'test-item',
    name: 'Test Loaf',
    description: 'Simple test item.',
    schedule: { kind: 'daily' },
    pricing: { kind: 'single', price: 20 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 5 },
    image: '/images/test.webp',
    imageAlt: 'Test loaf',
    ingredients: 'Flour, water, salt',
    allergens: ['Wheat (gluten)'],
    ...overrides,
  };
}

describe('formatDayList', () => {
  it('returns an empty string for an empty list', () => {
    expect(formatDayList([])).toBe('');
  });

  it('returns the single day unchanged', () => {
    expect(formatDayList(['Saturday'])).toBe('Saturday');
  });

  it('joins two days with an ampersand', () => {
    expect(formatDayList(['Tuesday', 'Friday'])).toBe('Tuesday & Friday');
  });

  it('joins three or more days with commas and a final ampersand', () => {
    expect(formatDayList(['Monday', 'Wednesday', 'Friday'])).toBe(
      'Monday, Wednesday & Friday'
    );
  });
});

describe('getProductMax', () => {
  it('returns fallbackMax for walk-in-only items', () => {
    const item = makeItem({
      preOrder: { available: false, reason: 'Morning only' },
    });

    expect(getProductMax(item, 10)).toBe(10);
  });

  it('throws a RangeError when maxQuantity is zero', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 0 },
    });

    expect(() => getProductMax(item, 10)).toThrow(RangeError);
  });

  it('throws a RangeError when maxQuantity is not an integer', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 2.5 },
    });

    expect(() => getProductMax(item, 10)).toThrow(RangeError);
  });

  it('returns the item maxQuantity when it is below the fallback cap', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 4 },
    });

    expect(getProductMax(item, 10)).toBe(4);
  });

  it('caps the returned quantity at fallbackMax when maxQuantity is higher', () => {
    const item = makeItem({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 15 },
    });

    expect(getProductMax(item, 10)).toBe(10);
  });
});

describe('isBakeItemActiveOnDate', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns true for non-seasonal items regardless of date', () => {
    const item = makeItem({ schedule: { kind: 'daily' } });

    expect(isBakeItemActiveOnDate(item, '06-15')).toBe(true);
  });

  it('includes the exact start and end dates of a same-year seasonal window', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Rainy Season',
        from: '05-01',
        until: '07-31',
        days: ['Saturday'],
      },
    });

    expect(isBakeItemActiveOnDate(item, '05-01')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '07-31')).toBe(true);
  });

  it('excludes the days immediately outside a same-year seasonal window', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Rainy Season',
        from: '05-01',
        until: '07-31',
        days: ['Saturday'],
      },
    });

    expect(isBakeItemActiveOnDate(item, '04-30')).toBe(false);
    expect(isBakeItemActiveOnDate(item, '08-01')).toBe(false);
  });

  it('handles a seasonal window that wraps across New Year', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: 'daily',
      },
    });

    expect(isBakeItemActiveOnDate(item, '12-20')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '01-15')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '02-28')).toBe(true);
    expect(isBakeItemActiveOnDate(item, '03-01')).toBe(false);
    expect(isBakeItemActiveOnDate(item, '11-30')).toBe(false);
  });

  it('uses the current Accra date when monthDay is omitted', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T09:00:00Z'));

    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: ['Saturday'],
      },
    });

    expect(isBakeItemActiveOnDate(item)).toBe(true);
  });

  it('returns false using the current Accra date when outside season', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-06-15T09:00:00Z'));

    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: ['Saturday'],
      },
    });

    expect(isBakeItemActiveOnDate(item)).toBe(false);
  });
});

describe('getAccraUtcFallback (via getBakeryNow)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('falls back to UTC weekday and decimal hour when formatToParts throws', () => {
    jest
      .spyOn(Intl.DateTimeFormat.prototype, 'formatToParts')
      .mockImplementation(() => {
        throw new Error('formatter failed');
      });

    // 2026-12-19 is a Saturday; 09:30 UTC === 09:30 Africa/Accra
    expect(getBakeryNow(new Date('2026-12-19T09:30:00Z'))).toEqual({
      weekday: 'Saturday',
      time: 9.5,
    });
  });
});
