import {
  createBasketStore,
  formatVariantLabel,
  makeBasketKey,
  parseBasketKey,
} from './basket';
import { bakeDays } from './data';
import { findBakeItem } from './helpers';

const STORAGE_KEY = 'corner-loaf-basket-v1';

beforeEach(() => {
  window.sessionStorage.clear();
});

describe('basket keys and variant labels', () => {
  test('makeBasketKey omits suffix for single and appends ::variant for slice/loaf', () => {
    expect(makeBasketKey('Sourdough Loaf', 'single')).toBe('Sourdough Loaf');
    expect(makeBasketKey('Banana Bread', 'slice')).toBe('Banana Bread::slice');
    expect(makeBasketKey('Banana Bread', 'loaf')).toBe('Banana Bread::loaf');
  });

  test('parseBasketKey parses plain names, valid variants, and rejects unknown variants', () => {
    expect(parseBasketKey('Sourdough Loaf')).toEqual({
      name: 'Sourdough Loaf',
      variant: null,
    });
    expect(parseBasketKey('Banana Bread::slice')).toEqual({
      name: 'Banana Bread',
      variant: 'slice',
    });
    expect(parseBasketKey('Banana Bread::loaf')).toEqual({
      name: 'Banana Bread',
      variant: 'loaf',
    });
    expect(parseBasketKey('Banana Bread::box')).toEqual({
      name: 'Banana Bread',
      variant: null,
    });
  });

  test('formatVariantLabel formats single and slice-and-loaf products', () => {
    const sourdough = findBakeItem('Sourdough Loaf')!;
    const bananaBread = findBakeItem('Banana Bread')!;

    expect(formatVariantLabel(sourdough, 'single')).toBe('Sourdough Loaf');
    expect(formatVariantLabel(bananaBread, 'slice')).toBe(
      'Banana Bread (Slice)'
    );
    expect(formatVariantLabel(bananaBread, 'loaf')).toBe(
      'Banana Bread (Whole loaf)'
    );
  });
});

describe('basket sessionStorage persistence', () => {
  test('restores valid entries, normalizes variant keys, clamps quantities, and drops invalid rows', () => {
    window.sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify([
        ['Sourdough Loaf', 2],
        ['Banana Bread', 99],
        ['Unknown Item', 3],
        ['Chin Chin', 0],
        ['bad-entry'],
      ])
    );

    const store = createBasketStore();

    expect(store.size).toBe(2);
    expect(store.getQty('Sourdough Loaf')).toBe(2);
    expect(store.getQty('Banana Bread::slice')).toBe(10);

    const persisted = JSON.parse(
      window.sessionStorage.getItem(STORAGE_KEY) ?? '[]'
    );
    expect(persisted).toEqual([
      ['Sourdough Loaf', 2],
      ['Banana Bread::slice', 10],
    ]);
  });

  test('handles corrupt or non-array sessionStorage values gracefully', () => {
    window.sessionStorage.setItem(STORAGE_KEY, '{not valid json');
    expect(createBasketStore().size).toBe(0);

    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ a: 1 }));
    expect(createBasketStore().size).toBe(0);
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  test('persists mutations and clears storage key when emptied', () => {
    const store = createBasketStore();
    store.add('Chin Chin', 2);

    expect(
      JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? '[]')
    ).toEqual([['Chin Chin', 2]]);

    store.clear();
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
});

describe('createBasketStore', () => {
  test('add rejects unknown items and tracks slice/loaf variants separately', () => {
    const store = createBasketStore();

    expect(store.add('Missing Item', 1)).toEqual({
      added: false,
      incremented: false,
      capped: false,
      alreadyAtMax: false,
      qty: 0,
    });

    const first = store.add('Banana Bread', 2, { variant: 'slice' });
    expect(first).toEqual({
      added: true,
      incremented: false,
      capped: false,
      alreadyAtMax: false,
      qty: 2,
    });

    store.add('Banana Bread', 1, { variant: 'loaf' });
    expect(store.size).toBe(2);
    expect(store.getQty('Banana Bread::slice')).toBe(2);
    expect(store.getQty('Banana Bread::loaf')).toBe(1);
    expect(store.getQty('Banana Bread')).toBe(3);
    expect(store.getTotalCount()).toBe(3);
    expect(store.getTotalPrice()).toBe(2 * 15 + 1 * 50);
  });

  test('add caps at max and reports alreadyAtMax on further adds', () => {
    const store = createBasketStore({ max: 4 });

    expect(store.add('Sourdough Loaf', 3)).toEqual({
      added: true,
      incremented: false,
      capped: false,
      alreadyAtMax: false,
      qty: 3,
    });

    expect(store.add('Sourdough Loaf', 3)).toEqual({
      added: true,
      incremented: true,
      capped: true,
      alreadyAtMax: false,
      qty: 4,
    });

    expect(store.increment('Sourdough Loaf')).toEqual({
      added: false,
      incremented: false,
      capped: true,
      alreadyAtMax: true,
      qty: 4,
    });
  });

  test('decrement respects removeAtMin option and remove deletes entries', () => {
    const store = createBasketStore({ min: 1 });
    store.add('Chin Chin', 2);

    expect(store.decrement('Chin Chin')).toBe(1);
    expect(store.decrement('Chin Chin')).toBe(1);
    expect(store.decrement('Chin Chin', { removeAtMin: true })).toBe(0);
    expect(store.has('Chin Chin')).toBe(false);
    expect(store.decrement('Chin Chin')).toBe(0);

    store.add('Sourdough Loaf', 1);
    expect(store.remove('Sourdough Loaf')).toBe(true);
    expect(store.remove('Sourdough Loaf')).toBe(false);
  });

  test('getCommonBakeDays intersects bake days across basket entries', () => {
    const store = createBasketStore();
    expect(store.getCommonBakeDays()).toEqual([...bakeDays]);

    store.add('Sourdough Loaf', 1); // Tue, Fri
    store.add('Meat Pies', 1); // Wed, Fri
    expect(store.getCommonBakeDays()).toEqual(['Friday']);
  });

  test('reconcileAllowed removes disallowed entries and deduplicates removed names', () => {
    const store = createBasketStore();
    store.add('Banana Bread', 1, { variant: 'slice' });
    store.add('Banana Bread', 1, { variant: 'loaf' });
    store.add('Chin Chin', 1);

    const removed = store.reconcileAllowed(['Chin Chin']);
    expect(removed).toEqual(['Banana Bread']);
    expect(store.getEntries().map((e) => e.product.name)).toEqual([
      'Chin Chin',
    ]);
  });

  test('subscribe notifies listeners, supports unsubscribe, and isolates errors', () => {
    const store = createBasketStore();
    const broken = jest.fn(() => {
      throw new Error('listener boom');
    });
    const healthy = jest.fn();

    store.subscribe(broken);
    const unsubscribe = store.subscribe(healthy);

    store.add('Chin Chin', 1, { source: 'menu' });
    expect(broken).toHaveBeenCalledTimes(1);
    expect(healthy).toHaveBeenCalledWith({
      type: 'add',
      itemName: 'Chin Chin',
      source: 'menu',
    });

    unsubscribe();
    store.increment('Chin Chin');
    expect(healthy).toHaveBeenCalledTimes(1);
  });
});
