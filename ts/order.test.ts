import { createBasketStore } from './basket';
import { getTimeSlots, getUpcomingDays, initOrderForm } from './order';

function setupOrderDom(): void {
  document.body.innerHTML = `
    <section id="order-section">
      <form id="order-form">
        <input type="radio" name="order-type" value="today-order" checked />
        <input type="radio" name="order-type" value="pre-order" />
        <div id="order-day-field" class="order-field">
          <select id="order-day"></select>
        </div>
        <div class="order-field"><select id="order-time"></select></div>
        <div class="order-field"><select id="order-item-select"></select></div>
        <div class="order-field">
          <input id="order-quantity" type="number" min="1" max="10" value="1" />
        </div>
        <button id="order-add-item" type="button">Add</button>
        <div id="order-add-more"><span id="order-add-more-summary"></span></div>
        <p id="order-schedule-notice"></p>
        <div id="order-summary" hidden>
          <ul id="order-summary-body"></ul>
          <span id="order-summary-total"></span>
        </div>
        <div class="order-field"><input id="order-name" type="text" /></div>
        <p id="order-form-help"></p>
        <p id="order-status"></p>
        <button type="submit">Send order</button>
      </form>
    </section>
  `;
}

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

describe('initOrderForm', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T09:00:00Z')); // Saturday 9am
    window.sessionStorage.clear();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    window.dispatchEvent(new Event('pagehide'));
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('returns null when required form elements are missing', () => {
    expect(initOrderForm()).toBeNull();
  });

  test('canOrderToday and item options reflect Saturday morning availability', () => {
    setupOrderDom();
    const controller = initOrderForm({ basketStore: createBasketStore() })!;

    expect(controller.canOrderToday({ weekday: 'Saturday', time: 9 })).toBe(
      true
    );
    expect(controller.canOrderToday({ weekday: 'Saturday', time: 13.5 })).toBe(
      false
    );
    expect(controller.canOrderToday({ weekday: 'Sunday', time: 9 })).toBe(
      false
    );

    const itemValues = Array.from(
      document.querySelectorAll<HTMLOptionElement>('#order-item-select option')
    ).map((opt) => opt.value);

    expect(itemValues).toEqual([
      '',
      'Chin Chin',
      'Butter Croissants',
      'Banana Bread::slice',
      'Banana Bread::loaf',
    ]);
  });

  test('pre-order mode populates upcoming bake days and excludes walk-in-only items', () => {
    setupOrderDom();
    initOrderForm({ basketStore: createBasketStore() });

    const preorderRadio = document.querySelector<HTMLInputElement>(
      'input[value="pre-order"]'
    )!;
    preorderRadio.checked = true;
    preorderRadio.dispatchEvent(new Event('change', { bubbles: true }));

    // Saturday 9am: Sunday is closed and skipped, so Monday is two days away
    // and must not be labelled "Tomorrow (Monday)".
    const dayOptions = Array.from(
      document.querySelectorAll<HTMLOptionElement>('#order-day option')
    )
      .filter((opt) => opt.value !== '')
      .map((opt) => ({ value: opt.value, label: opt.textContent }));
    expect(dayOptions).toEqual([
      { value: 'Monday', label: 'Monday' },
      { value: 'Tuesday', label: 'Tuesday' },
      { value: 'Wednesday', label: 'Wednesday' },
      { value: 'Thursday', label: 'Thursday' },
      { value: 'Friday', label: 'Friday' },
    ]);

    const daySelect = document.getElementById('order-day') as HTMLSelectElement;
    daySelect.value = 'Monday';
    daySelect.dispatchEvent(new Event('change', { bubbles: true }));

    const itemValues = Array.from(
      document.querySelectorAll<HTMLOptionElement>('#order-item-select option')
    ).map((opt) => opt.value);
    expect(itemValues).toContain('Chin Chin');
    expect(itemValues).not.toContain('Butter Croissants');
  });

  test('refreshAvailability switches from today-order to pre-order when slots end', () => {
    setupOrderDom();
    const controller = initOrderForm({ basketStore: createBasketStore() })!;

    const todayRadio = document.querySelector<HTMLInputElement>(
      'input[value="today-order"]'
    )!;
    const preorderRadio = document.querySelector<HTMLInputElement>(
      'input[value="pre-order"]'
    )!;

    expect(todayRadio.checked).toBe(true);
    const result = controller.refreshAvailability({
      weekday: 'Saturday',
      time: 13.5,
    });

    expect(result).toEqual({ switchedToPreorder: true });
    expect(todayRadio.disabled).toBe(true);
    expect(preorderRadio.checked).toBe(true);
  });

  test('validates empty submissions and builds a WhatsApp link for valid orders', () => {
    setupOrderDom();
    const basketStore = createBasketStore();
    initOrderForm({ basketStore });

    const form = document.getElementById('order-form') as HTMLFormElement;
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    expect(document.getElementById('order-name-error')?.textContent).toBe(
      'Please enter your name.'
    );

    // Add item to basket, pick time slot, fill name, and submit
    const itemSelect = document.getElementById(
      'order-item-select'
    ) as HTMLSelectElement;
    itemSelect.value = 'Chin Chin';
    document.getElementById('order-add-item')!.click();

    const timeSelect = document.getElementById(
      'order-time'
    ) as HTMLSelectElement;
    timeSelect.value = timeSelect.options[1]?.value ?? '';

    const nameInput = document.getElementById('order-name') as HTMLInputElement;
    nameInput.value = 'Ama Mensah';

    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    expect(openSpy).toHaveBeenCalledTimes(1);
    const link = document.querySelector<HTMLAnchorElement>(
      '#order-status a[href^="https://wa.me/"]'
    );
    expect(link).not.toBeNull();
    expect(decodeURIComponent(link!.href)).toContain('Ama Mensah');
    expect(decodeURIComponent(link!.href)).toContain('Chin Chin');
  });

  test('reconciles Friday-only basket items out when the day rolls over to Saturday', () => {
    jest.setSystemTime(new Date('2026-12-18T10:00:00Z')); // Friday 10am
    setupOrderDom();

    const basketStore = createBasketStore();
    const controller = initOrderForm({ basketStore })!;

    basketStore.add('Sourdough Loaf', 1); // Tuesday & Friday only
    basketStore.add('Chin Chin', 1); // Daily

    expect(basketStore.has('Sourdough Loaf')).toBe(true);

    controller.refreshAvailability({ weekday: 'Saturday', time: 9 });

    expect(basketStore.has('Sourdough Loaf')).toBe(false);
    expect(basketStore.has('Chin Chin')).toBe(true);
    const scheduleNotice = document.getElementById(
      'order-schedule-notice'
    )?.textContent;
    expect(scheduleNotice).toContain('Sourdough Loaf');
    // Chin Chin stays in the basket, so the notice must not list it as removed.
    expect(scheduleNotice).not.toContain('Chin Chin');
  });
});
