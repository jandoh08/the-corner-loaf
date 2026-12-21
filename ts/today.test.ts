import { initBakes } from './today';

function setupTodayDom(): void {
  document.body.innerHTML = `
    <div id="day-pills"></div>
    <h3 id="day-label"></h3>
    <p id="day-status"></p>
    <p id="bakes-note-message"></p>
    <p id="bakes-note-spoken"></p>
    <details id="allergen-filter">
      <summary>Filter <span id="allergen-filter-count" hidden>0</span></summary>
      <div id="allergen-filter-options"></div>
      <div id="dietary-filter-options"></div>
    </details>
    <div id="today-products"></div>
  `;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-19T09:00:00Z')); // Saturday 9am
  document.body.innerHTML = '';
});

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  jest.useRealTimers();
});

describe('initBakes', () => {
  test('returns null when required DOM containers are missing', () => {
    expect(initBakes()).toBeNull();
  });

  test('renders Saturday cards, schedule tags, and day status on Saturday morning', () => {
    setupTodayDom();
    initBakes();

    expect(document.querySelector('.day-label-name')?.textContent).toBe(
      'Saturday'
    );
    expect(document.querySelector('.day-label-today-badge')?.textContent).toBe(
      'Today'
    );

    const tags = Array.from(
      document.querySelectorAll('#today-products .product-tag')
    ).map((el) => el.textContent);
    expect(tags).toEqual(['Walk-in only']);

    const productsText = document.getElementById('today-products')?.textContent;
    expect(productsText).toContain('Chin Chin');
    expect(productsText).toContain('Butter Croissants');
    expect(productsText).toContain('Banana Bread');
    expect(productsText).not.toContain('Sourdough Loaf');
  });

  test('filters All Bakes by dietary/preorder filters and resets empty state', () => {
    setupTodayDom();
    initBakes();

    const allRadio = document.querySelector<HTMLInputElement>(
      '#day-pills input[value="All Bakes"]'
    )!;
    allRadio.checked = true;
    allRadio.dispatchEvent(new Event('change', { bubbles: true }));

    expect(document.getElementById('day-status')?.textContent).toBe(
      'All bakes: 6 bakes'
    );
    const allScheduleTags = Array.from(
      document.querySelectorAll('#today-products .product-tag')
    ).map((el) => el.textContent);
    expect(allScheduleTags).toContain('Baked every day (Monday to Saturday)');
    expect(allScheduleTags).toContain('Saturdays only');
    expect(allScheduleTags).toContain('Baked: Thursday & Saturday');

    // Vegan filter -> only Sourdough Loaf
    const veganCheckbox = document.querySelector<HTMLInputElement>(
      'input[data-menu-filter="vegan"]'
    )!;
    veganCheckbox.checked = true;
    veganCheckbox.dispatchEvent(new Event('change', { bubbles: true }));

    expect(document.getElementById('day-status')?.textContent).toBe(
      'All bakes: 1 bake after filters'
    );
    expect(
      document.querySelectorAll('#today-products .product-tag').length
    ).toBe(1);
    const veganProductsText =
      document.getElementById('today-products')?.textContent;
    expect(veganProductsText).toContain('Sourdough Loaf');
    for (const nonVegan of [
      'Whole Wheat Loaf',
      'Chin Chin',
      'Butter Croissants',
      'Banana Bread',
      'Meat Pies',
    ]) {
      expect(veganProductsText).not.toContain(nonVegan);
    }

    // Exclude Wheat (gluten) as well -> 0 matches, shows empty state + Clear filters
    const wheatCheckbox = document.querySelector<HTMLInputElement>(
      'input[data-allergen="Wheat (gluten)"]'
    )!;
    wheatCheckbox.checked = true;
    wheatCheckbox.dispatchEvent(new Event('change', { bubbles: true }));

    expect(document.getElementById('day-status')?.textContent).toBe(
      'All Bakes: no bakes match selected filters'
    );
    const resetBtn = document.querySelector<HTMLButtonElement>(
      '[data-reset-filter="true"]'
    );
    expect(resetBtn).not.toBeNull();

    resetBtn!.click();
    expect(document.getElementById('day-status')?.textContent).toBe(
      'All bakes: 6 bakes'
    );
  });

  test('refreshTimeState moves Today badge and the menu to Saturday when the day rolls over from Friday', () => {
    jest.setSystemTime(new Date('2026-12-18T10:00:00Z')); // Friday 10am
    setupTodayDom();
    const controller = initBakes()!;

    expect(document.querySelector('.day-label-name')?.textContent).toBe(
      'Friday'
    );

    controller.refreshTimeState({ weekday: 'Saturday', time: 9 });

    const satInput = document.querySelector<HTMLInputElement>(
      '#day-pills input[value="Saturday"]'
    );
    const satLabel = satInput?.closest('label');
    expect(satLabel?.textContent).toContain('Today');

    // The menu itself must follow the rollover, not just the badge.
    expect(satInput?.checked).toBe(true);
    expect(document.querySelector('.day-label-name')?.textContent).toBe(
      'Saturday'
    );
    const productsText = document.getElementById('today-products')?.textContent;
    expect(productsText).toContain('Chin Chin');
    expect(productsText).toContain('Butter Croissants');
    expect(productsText).toContain('Banana Bread');
    expect(productsText).not.toContain('Sourdough Loaf');
  });

  test('refreshTimeState keeps a day the customer picked manually across a rollover', () => {
    jest.setSystemTime(new Date('2026-12-18T10:00:00Z')); // Friday 10am
    setupTodayDom();
    const controller = initBakes()!;

    const tueInput = document.querySelector<HTMLInputElement>(
      '#day-pills input[value="Tuesday"]'
    )!;
    tueInput.checked = true;
    tueInput.dispatchEvent(new Event('change', { bubbles: true }));
    expect(document.querySelector('.day-label-name')?.textContent).toBe(
      'Tuesday'
    );

    controller.refreshTimeState({ weekday: 'Saturday', time: 9 });

    expect(document.querySelector('.day-label-name')?.textContent).toBe(
      'Tuesday'
    );
    const satLabel = document
      .querySelector('#day-pills input[value="Saturday"]')
      ?.closest('label');
    expect(satLabel?.textContent).toContain('Today');
  });
});
