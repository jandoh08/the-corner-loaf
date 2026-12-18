import { afterEach, describe, expect, test } from '@jest/globals';
import { renderOpeningHours } from '../ts/contact';
import { openingHours, type OpeningHours, type Weekday } from '../ts/data';

const originalHours: Record<Weekday, OpeningHours | null> = {
  ...openingHours,
};

afterEach(() => {
  Object.assign(openingHours, originalHours);
  document.body.innerHTML = '';
});

function readRenderedRows(): Array<{
  term: string | null;
  detail: string | null;
}> {
  return Array.from(document.querySelectorAll('.contact-hours-row')).map(
    (row) => ({
      term: row.querySelector('dt')?.textContent ?? null,
      detail: row.querySelector('dd')?.textContent ?? null,
    })
  );
}

describe('renderOpeningHours', () => {
  test('does nothing when #contact-hours is missing from the DOM', () => {
    expect(() => renderOpeningHours()).not.toThrow();
  });

  test('groups identical consecutive days and lists Sunday closed last', () => {
    document.body.innerHTML = '<dl id="contact-hours"></dl>';

    renderOpeningHours();

    expect(readRenderedRows()).toEqual([
      { term: 'Monday to Friday', detail: '7am to 5pm' },
      { term: 'Saturday', detail: '7am to 2pm' },
      { term: 'Sunday', detail: 'Closed' },
    ]);
  });

  test('joins exactly two consecutive identical days with "and"', () => {
    document.body.innerHTML = '<dl id="contact-hours"></dl>';
    openingHours.Monday = { open: 8, close: 16 };
    openingHours.Tuesday = { open: 8, close: 16 };

    renderOpeningHours();

    expect(readRenderedRows()[0]).toEqual({
      term: 'Monday and Tuesday',
      detail: '8am to 4pm',
    });
  });

  test('replaces existing rows instead of duplicating them when re-rendered', () => {
    document.body.innerHTML =
      '<dl id="contact-hours"><div class="contact-hours-row"><dt>Old</dt><dd>Old</dd></div></dl>';

    renderOpeningHours();

    expect(readRenderedRows()).toHaveLength(3);
    expect(readRenderedRows()[0]?.term).toBe('Monday to Friday');
  });
});
