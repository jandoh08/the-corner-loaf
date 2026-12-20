import { bakeItems } from './data';
import {
  formatWeeklyMenu,
  formatWeeklyMenuDays,
  getAvailableAllergens,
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
