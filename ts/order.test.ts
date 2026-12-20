import { getTimeSlots, getUpcomingDays } from './order';

describe('getTimeSlots', () => {
  it('returns an empty list on Sunday when the bakery is closed', () => {
    expect(getTimeSlots('Sunday')).toEqual([]);
  });

  it('returns 30-minute slots up to 30 minutes before Saturday close (7:00am to 1:30pm)', () => {
    const slots = getTimeSlots('Saturday');

    expect(slots).toHaveLength(14);
    expect(slots[0]).toEqual({ value: '7:00am', label: '7:00am' });
    expect(slots[slots.length - 1]).toEqual({
      value: '1:30pm',
      label: '1:30pm',
    });
  });

  it('returns 30-minute slots for weekday hours (7:00am to 4:30pm)', () => {
    const slots = getTimeSlots('Monday');

    expect(slots).toHaveLength(20);
    expect(slots[0]).toEqual({ value: '7:00am', label: '7:00am' });
    expect(slots[slots.length - 1]).toEqual({
      value: '4:30pm',
      label: '4:30pm',
    });
  });

  it('includes only slots strictly after the given time', () => {
    const slots = getTimeSlots('Saturday', 12.5);

    expect(slots).toEqual([
      { value: '1:00pm', label: '1:00pm' },
      { value: '1:30pm', label: '1:30pm' },
    ]);
  });

  it('returns an empty list when after is at or past the last slot', () => {
    expect(getTimeSlots('Saturday', 13.5)).toEqual([]);
    expect(getTimeSlots('Saturday', 14)).toEqual([]);
  });
});

describe('getUpcomingDays', () => {
  it('labels the next day as Tomorrow and skips Sunday', () => {
    expect(getUpcomingDays('Friday')).toEqual([
      { value: 'Saturday', label: 'Tomorrow (Saturday)' },
      { value: 'Monday', label: 'Monday' },
      { value: 'Tuesday', label: 'Tuesday' },
      { value: 'Wednesday', label: 'Wednesday' },
      { value: 'Thursday', label: 'Thursday' },
    ]);
  });

  it('skips Sunday without labeling Monday as Tomorrow when called on Saturday', () => {
    expect(getUpcomingDays('Saturday')).toEqual([
      { value: 'Monday', label: 'Monday' },
      { value: 'Tuesday', label: 'Tuesday' },
      { value: 'Wednesday', label: 'Wednesday' },
      { value: 'Thursday', label: 'Thursday' },
      { value: 'Friday', label: 'Friday' },
    ]);
  });

  it('includes the same weekday next week when includeNextSameDay is true', () => {
    const days = getUpcomingDays('Saturday', true);

    expect(days).toHaveLength(6);
    expect(days[days.length - 1]).toEqual({
      value: 'Saturday',
      label: 'Next Saturday',
    });
  });

  it('respects minNoticeDays and labels days 7 or more offsets ahead as Next', () => {
    expect(getUpcomingDays('Monday', false, 2)).toEqual([
      { value: 'Wednesday', label: 'Wednesday' },
      { value: 'Thursday', label: 'Thursday' },
      { value: 'Friday', label: 'Friday' },
      { value: 'Saturday', label: 'Saturday' },
      { value: 'Monday', label: 'Next Monday' },
    ]);
  });
});
