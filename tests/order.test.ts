import { describe, expect, test } from '@jest/globals';
import { getTimeSlots, getUpcomingDays } from '../ts/order';

describe('getTimeSlots', () => {
  test('returns no slots on Sunday when the bakery is closed', () => {
    expect(getTimeSlots('Sunday')).toEqual([]);
  });

  test('starts at 7:00am and stops 30 minutes before Saturday 2:00pm close', () => {
    const slots = getTimeSlots('Saturday');

    expect(slots[0]).toEqual({ value: '7:00am', label: '7:00am' });
    expect(slots.at(-1)).toEqual({ value: '1:30pm', label: '1:30pm' });
    expect(slots).toHaveLength(14);
  });

  test('stops 30 minutes before weekday 5:00pm close', () => {
    const slots = getTimeSlots('Monday');

    expect(slots[0]).toEqual({ value: '7:00am', label: '7:00am' });
    expect(slots.at(-1)).toEqual({ value: '4:30pm', label: '4:30pm' });
    expect(slots).toHaveLength(20);
  });

  test('excludes slots at or before the cutoff time', () => {
    // At exactly 12:30pm on Saturday, only 1:00pm and 1:30pm remain.
    const slots = getTimeSlots('Saturday', 12.5);

    expect(slots.map((s) => s.value)).toEqual(['1:00pm', '1:30pm']);
  });

  test('returns no slots when current time is past the last Saturday slot', () => {
    expect(getTimeSlots('Saturday', 13.5)).toEqual([]);
  });
});

describe('getUpcomingDays', () => {
  test('labels offset 1 as Tomorrow and skips closed Sunday', () => {
    const days = getUpcomingDays('Friday', false, 1);

    expect(days[0]).toEqual({
      value: 'Saturday',
      label: 'Tomorrow (Saturday)',
    });
    expect(days.map((d) => d.value)).not.toContain('Sunday');
    expect(days[1]).toEqual({ value: 'Monday', label: 'Monday' });
  });

  test('includes next week same day prefixed with "Next" when includeNextSameDay is true', () => {
    const days = getUpcomingDays('Saturday', true, 1);

    expect(days.at(-1)).toEqual({
      value: 'Saturday',
      label: 'Next Saturday',
    });
    expect(days).toHaveLength(6);
  });

  test('skips Tomorrow when minNoticeDays is 2', () => {
    const days = getUpcomingDays('Thursday', false, 2);

    expect(days[0]).toEqual({ value: 'Saturday', label: 'Saturday' });
    expect(days.map((d) => d.value)).not.toContain('Friday');
  });

  test('never includes closed Sunday regardless of starting day', () => {
    const days = getUpcomingDays('Saturday', false, 1);

    expect(days.map((d) => d.value)).toEqual([
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
    ]);
  });
});
