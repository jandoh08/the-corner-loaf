import { bakeItems } from './data';
import {
  formatWeeklyMenu,
  formatWeeklyMenuDays,
  getAvailableAllergens,
  initBakes,
  matchesMenuFilters,
  type MenuFilter,
} from './today';
import type { Allergen, BakeItem } from './types';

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
    dietaryPreferences: ['Vegetarian'],
    ...overrides,
  };
}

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

describe('formatWeeklyMenuDays', () => {
  it('formats daily schedules as Mon–Sat', () => {
    const item = makeItem({ schedule: { kind: 'daily' } });

    expect(formatWeeklyMenuDays(item)).toBe('Mon–Sat');
  });

  it('abbreviates specific bake days separated by commas', () => {
    const item = makeItem({
      schedule: { kind: 'specific-days', days: ['Tuesday', 'Friday'] },
    });

    expect(formatWeeklyMenuDays(item)).toBe('Tue, Fri');
  });

  it('includes the season name for seasonal items with specific days', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: ['Saturday'],
      },
    });

    expect(formatWeeklyMenuDays(item)).toBe('Harmattan (Sat)');
  });

  it('lists all six bake days when a seasonal item is baked daily', () => {
    const item = makeItem({
      schedule: {
        kind: 'seasonal',
        season: 'December',
        from: '12-01',
        until: '12-31',
        days: 'daily',
      },
    });

    expect(formatWeeklyMenuDays(item)).toBe(
      'December (Mon, Tue, Wed, Thu, Fri, Sat)'
    );
  });
});

describe('formatWeeklyMenu', () => {
  it('includes the heading, unit labels, slice/loaf pricing, and walk-in-only notes', () => {
    const lines = formatWeeklyMenu().split('\n');

    expect(lines[0]).toBe('The Corner Loaf — This Week’s Menu');
    expect(lines).toHaveLength(bakeItems.length + 1);
    expect(lines).toContain('Chin Chin (200g bag) — GH₵ 20 (Mon–Sat)');
    expect(lines).toContain('Butter Croissants — GH₵ 18 (Sat · Walk-in only)');
    expect(lines).toContain(
      'Banana Bread — GH₵ 15/slice · GH₵ 50/loaf (Thu, Sat)'
    );
  });

  it('excludes off-season seasonal items while keeping active items', async () => {
    const seasonalItem: BakeItem = makeItem({
      id: 'harmattan-spice-loaf',
      name: 'Harmattan Spice Loaf',
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: ['Saturday'],
      },
    });

    const loadMenuAt = async (isoDate: string): Promise<string> => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date(isoDate));
      let result = '';
      try {
        await jest.isolateModulesAsync(async () => {
          const actualData =
            jest.requireActual<typeof import('./data')>('./data');
          jest.doMock('./data', () => ({
            ...actualData,
            bakeItems: [...actualData.bakeItems, seasonalItem],
          }));
          const { formatWeeklyMenu: loadMenu } = await import('./today');
          result = loadMenu();
        });
      } finally {
        jest.dontMock('./data');
        jest.useRealTimers();
      }
      return result;
    };

    const juneMenu = await loadMenuAt('2026-06-15T09:00:00Z');
    expect(juneMenu).toContain('The Corner Loaf — This Week’s Menu');
    expect(juneMenu).toContain('Sourdough Loaf');
    expect(juneMenu).not.toContain('Harmattan Spice Loaf');

    const decMenu = await loadMenuAt('2026-12-20T09:00:00Z');
    expect(decMenu).toContain('Harmattan Spice Loaf');
  });

  it('returns only the heading when all items are off-season', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-06-15T09:00:00Z'));

    const offSeasonOnly: BakeItem = makeItem({
      id: 'harmattan-only',
      name: 'Harmattan Spice Loaf',
      schedule: {
        kind: 'seasonal',
        season: 'Harmattan',
        from: '12-01',
        until: '02-28',
        days: ['Saturday'],
      },
    });

    let menu = '';
    try {
      await jest.isolateModulesAsync(async () => {
        const actualData =
          jest.requireActual<typeof import('./data')>('./data');
        jest.doMock('./data', () => ({
          ...actualData,
          bakeItems: [offSeasonOnly],
        }));
        const { formatWeeklyMenu: loadMenu } = await import('./today');
        menu = loadMenu();
      });
    } finally {
      jest.dontMock('./data');
      jest.useRealTimers();
    }

    expect(menu).toBe('The Corner Loaf — This Week’s Menu');
  });
});

describe('getAvailableAllergens', () => {
  it('returns unique allergens from bakeItems in first-seen order', () => {
    expect(getAvailableAllergens()).toEqual([
      'Wheat (gluten)',
      'Dairy',
      'Eggs',
    ]);
  });
});

describe('matchesMenuFilters', () => {
  it('matches when no allergens are excluded and no filters are selected', () => {
    const item = makeItem();

    expect(
      matchesMenuFilters(item, new Set<Allergen>(), new Set<MenuFilter>())
    ).toBe(true);
  });

  it('excludes an item containing any excluded allergen', () => {
    const item = makeItem({ allergens: ['Wheat (gluten)', 'Dairy'] });

    expect(
      matchesMenuFilters(
        item,
        new Set<Allergen>(['Dairy']),
        new Set<MenuFilter>()
      )
    ).toBe(false);
  });

  it('requires every selected filter to pass', () => {
    const walkInDairyFree = makeItem({
      preOrder: { available: false, reason: 'Morning only' },
      allergens: ['Wheat (gluten)'],
    });

    expect(
      matchesMenuFilters(
        walkInDairyFree,
        new Set<Allergen>(),
        new Set<MenuFilter>(['dairy-free', 'preorder'])
      )
    ).toBe(false);
  });

  it('rejects a vegan-tagged item if it still lists Dairy or Eggs as an allergen', () => {
    const mislabeled = makeItem({
      allergens: ['Wheat (gluten)', 'Dairy'],
      dietaryPreferences: ['Vegetarian', 'Vegan'],
    });

    expect(
      matchesMenuFilters(
        mislabeled,
        new Set<Allergen>(),
        new Set<MenuFilter>(['vegan'])
      )
    ).toBe(false);
  });
});

describe('initBakes', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-19T09:00:00Z')); // Saturday 9am
    document.body.innerHTML = '';
  });

  afterEach(() => {
    window.dispatchEvent(new Event('pagehide'));
    jest.useRealTimers();
  });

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
