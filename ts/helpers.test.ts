import {
  buildWhatsAppUrl,
  createAccessibleBakePrice,
  createAccessiblePrice,
  findBakeItem,
  formatBakeSchedule,
  formatCurrency,
  formatDayList,
  formatHour,
  formatPrice,
  formatSlotTime,
  formatTime12Hour,
  getAvailableToday,
  getBakeryMonthDay,
  getBakeryNow,
  getDefaultDay,
  getItemPrice,
  getItemsForDay,
  getNextBakeDay,
  getOpenStatus,
  getOpenStatusSentence,
  getPreOrderItemsForDay,
  getProductMax,
  isBakeItemActiveOnDate,
  isBakeryOpen,
  isBeforeClosingToday,
  isItemAvailableOnDay,
  validateContactMessage,
  validateCustomerName,
} from './helpers';
import type { BakeItem } from './types';

function makeProduct(overrides: Partial<BakeItem> = {}): BakeItem {
  return {
    id: 'test-item',
    name: 'Test Item',
    description: 'Test description',
    schedule: { kind: 'daily' },
    pricing: { kind: 'single', price: 25 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 5 },
    image: '/images/test.webp',
    imageAlt: 'Test alt',
    ingredients: 'Flour, water',
    allergens: ['Wheat (gluten)'],
    dietaryPreferences: ['Vegetarian'],
    ...overrides,
  };
}

describe('currency and pricing helpers', () => {
  test('formatCurrency formats base amount and optional unit', () => {
    expect(formatCurrency(35)).toBe('GH₵ 35');
    expect(formatCurrency(20, '200g bag')).toBe('GH₵ 20 / 200g bag');
  });

  test('formatPrice handles single and slice-and-loaf pricing', () => {
    const single = makeProduct({ pricing: { kind: 'single', price: 35 } });
    const withUnit = makeProduct({
      pricing: { kind: 'single', price: 20, unitLabel: '200g bag' },
    });
    const sliceAndLoaf = makeProduct({
      pricing: { kind: 'slice-and-loaf', slicePrice: 15, loafPrice: 50 },
    });

    expect(formatPrice(single)).toBe('GH₵ 35');
    expect(formatPrice(withUnit)).toBe('GH₵ 20 / 200g bag');
    expect(formatPrice(sliceAndLoaf)).toBe('GH₵ 15 / slice · GH₵ 50 / loaf');
  });

  test('getItemPrice returns the matching variant price', () => {
    const single = makeProduct({ pricing: { kind: 'single', price: 30 } });
    const sliceAndLoaf = makeProduct({
      pricing: { kind: 'slice-and-loaf', slicePrice: 15, loafPrice: 50 },
    });

    expect(getItemPrice(single)).toBe(30);
    expect(getItemPrice(single, 'loaf')).toBe(30);
    expect(getItemPrice(sliceAndLoaf, 'slice')).toBe(15);
    expect(getItemPrice(sliceAndLoaf, 'loaf')).toBe(50);
  });

  test('createAccessiblePrice builds visual and screen-reader spans', () => {
    const el = createAccessiblePrice(20, {
      unit: '200g bag',
      className: 'price-tag',
    });

    expect(el.className).toBe('price-tag');
    const visual = el.querySelector('[aria-hidden="true"]');
    const sr = el.querySelector('.sr-only');
    expect(visual?.textContent).toBe('GH₵ 20 / 200g bag');
    expect(sr?.textContent).toBe('20 Ghana cedis per 200g bag');
  });

  test('createAccessibleBakePrice handles slice-and-loaf products', () => {
    const sliceAndLoaf = makeProduct({
      pricing: { kind: 'slice-and-loaf', slicePrice: 15, loafPrice: 50 },
    });

    const el = createAccessibleBakePrice(sliceAndLoaf, 'card-price');
    expect(el.className).toBe('card-price');
    expect(el.querySelector('[aria-hidden="true"]')?.textContent).toBe(
      'GH₵ 15 / slice · GH₵ 50 / loaf'
    );
    expect(el.querySelector('.sr-only')?.textContent).toBe(
      '15 Ghana cedis per slice, or 50 Ghana cedis per loaf'
    );
  });
});

describe('clock and open-status helpers', () => {
  test('formatTime12Hour, formatHour, and formatSlotTime format hours cleanly', () => {
    expect(formatHour(7)).toBe('7am');
    expect(formatHour(12)).toBe('12pm');
    expect(formatHour(17)).toBe('5pm');
    expect(formatHour(0)).toBe('12am');
    expect(formatSlotTime(7.5)).toBe('7:30am');
    expect(formatTime12Hour(14, { includeMinutes: true })).toBe('2:00pm');
  });

  test('getBakeryNow resolves Africa/Accra weekday and decimal hour', () => {
    // 2026-12-19 is a Saturday; 09:30 UTC === 09:30 Africa/Accra
    const satMorning = new Date('2026-12-19T09:30:00Z');
    expect(getBakeryNow(satMorning)).toEqual({
      weekday: 'Saturday',
      time: 9.5,
    });
  });

  test('getBakeryNow throws RangeError on invalid Date', () => {
    expect(() => getBakeryNow(new Date('invalid'))).toThrow(RangeError);
  });

  test('isBakeryOpen respects opening and closing boundaries', () => {
    expect(isBakeryOpen({ weekday: 'Saturday', time: 7 })).toBe(true);
    expect(isBakeryOpen({ weekday: 'Saturday', time: 13.99 })).toBe(true);
    expect(isBakeryOpen({ weekday: 'Saturday', time: 14 })).toBe(false);
    expect(isBakeryOpen({ weekday: 'Monday', time: 6.99 })).toBe(false);
    expect(isBakeryOpen({ weekday: 'Sunday', time: 10 })).toBe(false);
  });

  test('getOpenStatus and getOpenStatusSentence describe open, pre-open, and closed states', () => {
    expect(getOpenStatus({ weekday: 'Saturday', time: 9 })).toBe(
      'Open now · Closes 2pm'
    );
    expect(getOpenStatus({ weekday: 'Monday', time: 6 })).toBe(
      'Closed · Opens today at 7am'
    );
    expect(getOpenStatus({ weekday: 'Friday', time: 18 })).toBe(
      'Closed · Opens tomorrow at 7am'
    );
    expect(getOpenStatus({ weekday: 'Saturday', time: 15 })).toBe(
      'Closed · Opens Monday at 7am'
    );
    expect(getOpenStatus({ weekday: 'Sunday', time: 11 })).toBe(
      'Closed · Opens tomorrow at 7am'
    );

    expect(getOpenStatusSentence({ weekday: 'Saturday', time: 15 })).toBe(
      'The bakery is closed right now and opens on Monday at 7am.'
    );
    expect(getOpenStatusSentence({ weekday: 'Sunday', time: 11 })).toBe(
      'The bakery is closed right now and opens tomorrow at 7am.'
    );
  });
});

describe('availability and schedule helpers', () => {
  test('getBakeryMonthDay formats MM-DD and rejects invalid dates', () => {
    expect(getBakeryMonthDay(new Date('2026-12-19T10:00:00Z'))).toBe('12-19');
    expect(() => getBakeryMonthDay(new Date('invalid'))).toThrow(RangeError);
  });

  test('isBakeItemActiveOnDate handles non-seasonal, standard seasonal, and year-wrap seasonal ranges', () => {
    const regular = makeProduct({ schedule: { kind: 'daily' } });
    const decSeasonal = makeProduct({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '12-31',
        days: 'daily',
      },
    });
    const wrapSeasonal = makeProduct({
      schedule: {
        kind: 'seasonal',
        season: 'Festive',
        from: '12-15',
        until: '01-15',
        days: ['Saturday'],
      },
    });

    expect(isBakeItemActiveOnDate(regular, '06-01')).toBe(true);
    expect(isBakeItemActiveOnDate(decSeasonal, '12-19')).toBe(true);
    expect(isBakeItemActiveOnDate(decSeasonal, '11-30')).toBe(false);
    expect(isBakeItemActiveOnDate(wrapSeasonal, '12-20')).toBe(true);
    expect(isBakeItemActiveOnDate(wrapSeasonal, '01-10')).toBe(true);
    expect(isBakeItemActiveOnDate(wrapSeasonal, '02-01')).toBe(false);
  });

  test('isItemAvailableOnDay enforces Sunday closure and schedule rules', () => {
    const daily = makeProduct({ schedule: { kind: 'daily' } });
    const satOnly = makeProduct({
      schedule: { kind: 'specific-days', days: ['Saturday'] },
    });

    expect(isItemAvailableOnDay(daily, 'Sunday')).toBe(false);
    expect(isItemAvailableOnDay(daily, 'Saturday')).toBe(true);
    expect(isItemAvailableOnDay(satOnly, 'Saturday')).toBe(true);
    expect(isItemAvailableOnDay(satOnly, 'Friday')).toBe(false);
  });

  test('getItemsForDay, getPreOrderItemsForDay, and getAvailableToday reflect Saturday menu', () => {
    const saturdayNames = getItemsForDay('Saturday').map((item) => item.name);
    expect(saturdayNames).toEqual([
      'Chin Chin',
      'Butter Croissants',
      'Banana Bread',
    ]);

    const saturdayPreOrderNames = getPreOrderItemsForDay('Saturday').map(
      (item) => item.name
    );
    expect(saturdayPreOrderNames).toEqual(['Chin Chin', 'Banana Bread']);

    const availableSat = getAvailableToday({ weekday: 'Saturday', time: 9 });
    expect(availableSat.map((item) => item.name)).toEqual(saturdayNames);
  });

  test('isBeforeClosingToday checks closing boundary and Sunday', () => {
    expect(isBeforeClosingToday({ weekday: 'Saturday', time: 13.5 })).toBe(
      true
    );
    expect(isBeforeClosingToday({ weekday: 'Saturday', time: 14 })).toBe(false);
    expect(isBeforeClosingToday({ weekday: 'Sunday', time: 9 })).toBe(false);
  });

  test('getDefaultDay returns today before closing and next bake day after closing', () => {
    expect(getDefaultDay({ weekday: 'Saturday', time: 10 })).toEqual({
      day: 'Saturday',
      isToday: true,
    });
    expect(getDefaultDay({ weekday: 'Friday', time: 18 })).toEqual({
      day: 'Saturday',
      isToday: false,
    });
    expect(getDefaultDay({ weekday: 'Saturday', time: 15 })).toEqual({
      day: 'Monday',
      isToday: false,
    });
    expect(getDefaultDay({ weekday: 'Sunday', time: 10 })).toEqual({
      day: 'Monday',
      isToday: false,
    });
  });

  test('formatDayList and formatBakeSchedule format day lists readably', () => {
    expect(formatDayList([])).toBe('');
    expect(formatDayList(['Saturday'])).toBe('Saturday');
    expect(formatDayList(['Tuesday', 'Friday'])).toBe('Tuesday & Friday');
    expect(formatDayList(['Monday', 'Wednesday', 'Friday'])).toBe(
      'Monday, Wednesday & Friday'
    );
    expect(formatBakeSchedule({ kind: 'daily' })).toBe('Monday to Saturday');
  });

  test('findBakeItem, getNextBakeDay, and getProductMax work with catalog items', () => {
    expect(findBakeItem('Sourdough Loaf')?.id).toBe('sourdough-loaf');
    expect(findBakeItem('Nonexistent')).toBeNull();
    expect(getNextBakeDay('Saturday')).toBe('Monday');

    const capped = makeProduct({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 4 },
    });
    expect(getProductMax(capped, 10)).toBe(4);
    expect(getProductMax(capped, 2)).toBe(2);
  });
});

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
    const item = makeProduct({
      preOrder: { available: false, reason: 'Morning only' },
    });

    expect(getProductMax(item, 10)).toBe(10);
  });

  it('throws a RangeError when maxQuantity is zero', () => {
    const item = makeProduct({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 0 },
    });

    expect(() => getProductMax(item, 10)).toThrow(RangeError);
  });

  it('throws a RangeError when maxQuantity is not an integer', () => {
    const item = makeProduct({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 2.5 },
    });

    expect(() => getProductMax(item, 10)).toThrow(RangeError);
  });

  it('returns the item maxQuantity when it is below the fallback cap', () => {
    const item = makeProduct({
      preOrder: { available: true, minNoticeDays: 1, maxQuantity: 4 },
    });

    expect(getProductMax(item, 10)).toBe(4);
  });

  it('caps the returned quantity at fallbackMax when maxQuantity is higher', () => {
    const item = makeProduct({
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
    const item = makeProduct({ schedule: { kind: 'daily' } });

    expect(isBakeItemActiveOnDate(item, '06-15')).toBe(true);
  });

  it('includes the exact start and end dates of a same-year seasonal window', () => {
    const item = makeProduct({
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
    const item = makeProduct({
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
    const item = makeProduct({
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

    const item = makeProduct({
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

    const item = makeProduct({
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

describe('form validators and WhatsApp URL builder', () => {
  test('validateCustomerName trims, normalizes spaces, and rejects invalid names', () => {
    expect(validateCustomerName('   ')).toEqual({
      valid: false,
      value: '',
      error: 'Please enter your name.',
    });
    expect(validateCustomerName('12345').valid).toBe(false);
    expect(validateCustomerName('A'.repeat(81)).valid).toBe(false);
    expect(validateCustomerName("  Ama   O'Connor-Mensah  ")).toEqual({
      valid: true,
      value: "Ama O'Connor-Mensah",
      error: '',
    });
  });

  test('validateContactMessage requires meaningful text within length limit', () => {
    expect(validateContactMessage('   ')).toEqual({
      valid: false,
      value: '',
      error: 'Please enter a message.',
    });
    expect(validateContactMessage('!!! ???').valid).toBe(false);
    expect(validateContactMessage('a'.repeat(1001)).valid).toBe(false);
    expect(validateContactMessage('  2 loaves please  ')).toEqual({
      valid: true,
      value: '2 loaves please',
      error: '',
    });
  });

  test('buildWhatsAppUrl encodes message text', () => {
    const url = buildWhatsAppUrl('Hello Corner Loaf!');
    expect(url).toBe('https://wa.me/233551000000?text=Hello%20Corner%20Loaf!');
  });
});
