import { bakeDays } from './data';
import {
  createAccessiblePrice,
  createStepperIcon,
  findBakeItem,
  formatDayList,
  getItemPrice,
  getProductMax,
  isItemAvailableOnDay,
  type PriceVariant,
} from './helpers';
import type { BakeDay, BakeItem } from './types';
import type { BasketChangeMeta } from './today';

const DEFAULT_MIN = 1;
const DEFAULT_MAX = 10;
const STORAGE_KEY = 'corner-loaf-basket-v1';

export interface BasketEntry {
  key: string;
  product: BakeItem;
  variant: PriceVariant;
  qty: number;
}

export interface BasketAddResult {
  added: boolean;
  incremented: boolean;
  capped: boolean;
  alreadyAtMax: boolean;
  qty: number;
}

export interface FullBasketStore {
  readonly min: number;
  readonly max: number;
  readonly size: number;
  has(keyOrName: string): boolean;
  getQty(keyOrName: string): number;
  getEntries(): BasketEntry[];
  getTotalCount(): number;
  getTotalPrice(): number;
  getCommonBakeDays(): BakeDay[];
  add(
    nameOrKey: string,
    qtyToAdd?: number,
    meta?: { source?: string; day?: string | null; variant?: PriceVariant }
  ): BasketAddResult;
  increment(keyOrName: string, meta?: { source?: string }): BasketAddResult;
  decrement(
    keyOrName: string,
    options?: { removeAtMin?: boolean; source?: string }
  ): number;
  remove(keyOrName: string, meta?: { source?: string }): boolean;
  clear(meta?: { source?: string }): void;
  reconcileAllowed(
    allowedNames: Iterable<string>,
    meta?: { source?: string }
  ): string[];
  subscribe(listener: (meta?: BasketChangeMeta) => void): () => void;
}

export function makeBasketKey(name: string, variant: PriceVariant): string {
  return variant === 'single' ? name : `${name}::${variant}`;
}

export function parseBasketKey(keyOrName: string): {
  name: string;
  variant: PriceVariant | null;
} {
  const sepIndex = keyOrName.indexOf('::');
  if (sepIndex === -1) {
    return { name: keyOrName, variant: null };
  }
  const name = keyOrName.slice(0, sepIndex);
  const rawVariant = keyOrName.slice(sepIndex + 2);
  if (rawVariant === 'slice' || rawVariant === 'loaf') {
    return { name, variant: rawVariant };
  }
  return { name, variant: null };
}

function resolveVariant(
  product: BakeItem,
  requested?: PriceVariant | null
): PriceVariant {
  if (product.pricing.kind === 'single') return 'single';
  return requested === 'loaf' ? 'loaf' : 'slice';
}

export function formatVariantLabel(
  product: BakeItem,
  variant: PriceVariant
): string {
  if (product.pricing.kind === 'single') return product.name;
  return `${product.name} (${variant === 'loaf' ? 'Whole loaf' : 'Slice'})`;
}

function getUnitLabel(product: BakeItem, variant: PriceVariant): string {
  if (product.pricing.kind === 'single') {
    return product.pricing.unitLabel ?? '';
  }
  return variant === 'loaf' ? 'loaf' : 'slice';
}

function savePersistedItems(items: Map<string, number>): void {
  try {
    if (items.size === 0) {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(Array.from(items.entries()))
      );
    }
  } catch {
    // Ignore storage errors cleanly.
  }
}

function loadPersistedItems({
  min,
  max,
}: {
  min: number;
  max: number;
}): Map<string, number> {
  const restored = new Map<string, number>();
  let hadInvalid = false;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return restored;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return restored;
    }

    parsed.forEach((entry) => {
      if (!Array.isArray(entry) || entry.length !== 2) {
        hadInvalid = true;
        return;
      }
      const [rawKey, rawQty] = entry as [unknown, unknown];
      if (
        typeof rawKey !== 'string' ||
        typeof rawQty !== 'number' ||
        !Number.isInteger(rawQty) ||
        rawQty < min
      ) {
        hadInvalid = true;
        return;
      }

      const { name, variant } = parseBasketKey(rawKey);
      const product = findBakeItem(name);
      if (!product) {
        hadInvalid = true;
        return;
      }

      const resolvedKey = makeBasketKey(
        product.name,
        resolveVariant(product, variant)
      );
      const itemMax = getProductMax(product, max);
      const clamped = Math.min(itemMax, rawQty);
      if (clamped !== rawQty || resolvedKey !== rawKey) hadInvalid = true;
      restored.set(resolvedKey, clamped);
    });

    if (hadInvalid) {
      savePersistedItems(restored);
    }
  } catch {
    // Ignore storage errors (private mode, quota, or disabled storage).
  }
  return restored;
}

function formatScheduleHint(product: BakeItem): string {
  switch (product.schedule.kind) {
    case 'daily':
      return 'Baked Mon–Sat';
    case 'specific-days':
      return product.schedule.days.length === 1
        ? `${product.schedule.days[0]}s only`
        : `Baked: ${formatDayList(product.schedule.days)}`;
    case 'seasonal': {
      const daysText =
        product.schedule.days === 'daily'
          ? 'Mon–Sat'
          : formatDayList(product.schedule.days);
      return `${product.schedule.season} (${daysText})`;
    }
  }
}

export function createBasketStore({
  min = DEFAULT_MIN,
  max = DEFAULT_MAX,
}: { min?: number; max?: number } = {}): FullBasketStore {
  const items = loadPersistedItems({ min, max });
  const listeners = new Set<(meta?: BasketChangeMeta) => void>();

  const notify = (meta: BasketChangeMeta = {}) => {
    savePersistedItems(items);
    listeners.forEach((listener) => {
      try {
        listener(meta);
      } catch {
        // Isolate subscriber errors so other UI surfaces still stay in sync.
      }
    });
  };

  const getQty = (keyOrName: string): number => {
    if (items.has(keyOrName)) return items.get(keyOrName) ?? 0;

    let total = 0;
    items.forEach((qty, key) => {
      if (parseBasketKey(key).name === keyOrName) {
        total += qty;
      }
    });
    return total;
  };

  const getEntries = (): BasketEntry[] => {
    const entries: BasketEntry[] = [];
    items.forEach((qty, key) => {
      const { name, variant } = parseBasketKey(key);
      const product = findBakeItem(name);
      if (product) {
        entries.push({
          key,
          product,
          variant: resolveVariant(product, variant),
          qty,
        });
      }
    });
    return entries;
  };

  const getTotalCount = (): number => {
    let total = 0;
    items.forEach((qty) => {
      total += qty;
    });
    return total;
  };

  const getTotalPrice = (): number =>
    getEntries().reduce(
      (sum, { product, variant, qty }) =>
        sum + getItemPrice(product, variant) * qty,
      0
    );

  const getCommonBakeDays = (): BakeDay[] => {
    const entries = getEntries();
    if (entries.length === 0) return [...bakeDays];
    return bakeDays.filter((day) =>
      entries.every(({ product }) => isItemAvailableOnDay(product, day))
    );
  };

  const add = (
    nameOrKey: string,
    qtyToAdd = 1,
    meta: { source?: string; day?: string | null; variant?: PriceVariant } = {}
  ): BasketAddResult => {
    const parsed = parseBasketKey(nameOrKey);
    const product = findBakeItem(parsed.name);
    if (!product) {
      return {
        added: false,
        incremented: false,
        capped: false,
        alreadyAtMax: false,
        qty: 0,
      };
    }

    const variant = resolveVariant(product, meta.variant ?? parsed.variant);
    const key = makeBasketKey(product.name, variant);
    const itemMax = getProductMax(product, max);
    const existing = items.get(key) ?? 0;

    if (existing >= itemMax) {
      return {
        added: false,
        incremented: false,
        capped: true,
        alreadyAtMax: true,
        qty: existing,
      };
    }

    const step = Math.max(1, Math.trunc(Number(qtyToAdd) || 1));
    const nextQty = Math.min(itemMax, existing + step);
    items.set(key, nextQty);
    notify({ type: 'add', itemName: product.name, ...meta });

    return {
      added: true,
      incremented: existing > 0,
      capped: existing + step > itemMax,
      alreadyAtMax: false,
      qty: nextQty,
    };
  };

  const increment = (
    keyOrName: string,
    meta: { source?: string } = {}
  ): BasketAddResult => add(keyOrName, 1, meta);

  const decrement = (
    keyOrName: string,
    {
      removeAtMin = false,
      ...meta
    }: { removeAtMin?: boolean; source?: string } = {}
  ): number => {
    const current = items.get(keyOrName);
    if (current === undefined) return 0;

    const { name } = parseBasketKey(keyOrName);

    if (current <= min) {
      if (removeAtMin) {
        items.delete(keyOrName);
        notify({ type: 'remove', itemName: name, ...meta });
        return 0;
      }
      return current;
    }

    const nextQty = current - 1;
    items.set(keyOrName, nextQty);
    notify({ type: 'update', itemName: name, ...meta });
    return nextQty;
  };

  const remove = (
    keyOrName: string,
    meta: { source?: string } = {}
  ): boolean => {
    if (!items.has(keyOrName)) return false;
    const { name } = parseBasketKey(keyOrName);
    items.delete(keyOrName);
    notify({ type: 'remove', itemName: name, ...meta });
    return true;
  };

  const clear = (meta: { source?: string } = {}): void => {
    if (items.size === 0) return;
    items.clear();
    notify({ type: 'clear', ...meta });
  };

  const reconcileAllowed = (
    allowedNames: Iterable<string>,
    meta: { source?: string } = {}
  ): string[] => {
    const allowedSet = new Set(allowedNames);
    const removed: string[] = [];

    Array.from(items.keys()).forEach((key) => {
      const { name } = parseBasketKey(key);
      if (!allowedSet.has(name)) {
        items.delete(key);
        if (!removed.includes(name)) removed.push(name);
      }
    });

    if (removed.length > 0) {
      notify({ type: 'reconcile', removed, ...meta });
    }

    return removed;
  };

  const subscribe = (
    listener: (meta?: BasketChangeMeta) => void
  ): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    min,
    max,
    add,
    increment,
    decrement,
    remove,
    clear,
    getQty,
    getEntries,
    getTotalCount,
    getTotalPrice,
    getCommonBakeDays,
    reconcileAllowed,
    subscribe,
    get size() {
      return items.size;
    },
    has(keyOrName: string) {
      return items.has(keyOrName);
    },
  };
}

function createDrawerItem(
  entry: BasketEntry,
  { min, max }: { min: number; max: number }
): HTMLLIElement {
  const { key, product, variant, qty } = entry;
  const displayName = formatVariantLabel(product, variant);
  const unitPrice = getItemPrice(product, variant);
  const unitLabel = getUnitLabel(product, variant);

  const row = document.createElement('li');
  row.className = 'basket-drawer-item';
  row.dataset.drawerItem = key;

  const thumb = document.createElement('img');
  thumb.className = 'basket-drawer-thumb';
  thumb.src = product.image;
  thumb.alt = '';
  thumb.width = 56;
  thumb.height = 56;

  const main = document.createElement('div');
  main.className = 'basket-drawer-item-main';

  const header = document.createElement('div');
  header.className = 'basket-drawer-item-header';

  const title = document.createElement('span');
  title.className = 'basket-drawer-item-name';
  title.textContent = displayName;

  const subtotal = createAccessiblePrice(unitPrice * qty, {
    className: 'basket-drawer-item-subtotal',
  });

  header.append(title, subtotal);

  const meta = document.createElement('p');
  meta.className = 'basket-drawer-item-meta';
  meta.append(
    createAccessiblePrice(unitPrice, { unit: unitLabel }),
    ` · ${formatScheduleHint(product)}`
  );

  const controls = document.createElement('div');
  controls.className = 'basket-drawer-item-controls';

  const stepper = document.createElement('div');
  stepper.className = 'order-basket-stepper';

  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'order-basket-step-btn';
  decBtn.dataset.drawerAction = 'decrement';
  decBtn.dataset.itemName = key;
  decBtn.setAttribute('aria-label', `Decrease quantity of ${displayName}`);
  decBtn.appendChild(createStepperIcon('minus'));
  decBtn.disabled = qty <= min;

  const qtyEl = document.createElement('span');
  qtyEl.className = 'order-basket-qty';
  qtyEl.textContent = String(qty);

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'order-basket-step-btn';
  incBtn.dataset.drawerAction = 'increment';
  incBtn.dataset.itemName = key;
  incBtn.setAttribute('aria-label', `Increase quantity of ${displayName}`);
  incBtn.appendChild(createStepperIcon('plus'));
  const itemMax = getProductMax(product, max);
  incBtn.disabled = qty >= itemMax;

  stepper.append(decBtn, qtyEl, incBtn);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'order-basket-remove';
  removeBtn.dataset.drawerAction = 'remove';
  removeBtn.dataset.itemName = key;
  removeBtn.setAttribute('aria-label', `Remove ${displayName} from basket`);
  removeBtn.textContent = 'Remove';

  controls.append(stepper, removeBtn);
  main.append(header, meta, controls);
  row.append(thumb, main);
  return row;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function initBasketDrawer({
  store,
  onProceedToOrder,
  onBrowseMenu,
}: {
  store?: FullBasketStore;
  onProceedToOrder?: () => void;
  onBrowseMenu?: () => void;
} = {}): {
  open: (returnFocusEl?: Element | null) => void;
  close: (options?: { restoreFocus?: boolean }) => void;
  announce: (message: string) => void;
} | null {
  const trigger = document.getElementById('basket-trigger');
  const countBadge = document.getElementById('basket-count');
  const backdrop = document.getElementById('basket-backdrop');
  const drawer = document.getElementById('basket-drawer');
  const closeBtn = document.getElementById('basket-close');
  const content = document.getElementById('basket-content');
  const footer = document.getElementById('basket-footer');
  const totalEl = document.getElementById('basket-total');
  const proceedBtn = document.getElementById('basket-proceed');
  const clearBtn = document.getElementById('basket-clear');
  const liveStatus = document.getElementById('basket-live-status');

  if (
    !store ||
    !trigger ||
    !countBadge ||
    !backdrop ||
    !drawer ||
    !closeBtn ||
    !content ||
    !footer ||
    !totalEl ||
    !proceedBtn ||
    !clearBtn
  ) {
    return null;
  }

  let isOpen = false;
  let lastFocusedBeforeOpen: Element | null = null;

  const announce = (message: string) => {
    if (!liveStatus) return;
    liveStatus.textContent = '';
    requestAnimationFrame(() => {
      liveStatus.textContent = message;
    });
  };

  const renderTrigger = () => {
    const count = store.size;
    countBadge.textContent = String(count);
    trigger.dataset.hasItems = String(count > 0);
    trigger.setAttribute(
      'aria-label',
      `Open basket, ${count} ${count === 1 ? 'item' : 'items'}`
    );
  };

  const renderDrawer = () => {
    const entries = store.getEntries();

    if (entries.length === 0) {
      const emptyWrap = document.createElement('div');
      emptyWrap.className = 'basket-empty';

      const emptyText = document.createElement('p');
      emptyText.textContent =
        'Your basket is empty. Add fresh bakes from the menu to get started.';

      const browseBtn = document.createElement('button');
      browseBtn.type = 'button';
      browseBtn.className = 'basket-browse-btn';
      browseBtn.dataset.drawerAction = 'browse';
      browseBtn.textContent = 'Browse menu';

      emptyWrap.append(emptyText, browseBtn);
      content.replaceChildren(emptyWrap);
      footer.hidden = true;
      totalEl.replaceChildren();
      return;
    }

    const fragment = document.createDocumentFragment();

    const commonDays = store.getCommonBakeDays();
    const scheduleBanner = document.createElement('p');
    if (commonDays.length === 0) {
      scheduleBanner.className = 'basket-schedule-warning';
      scheduleBanner.textContent =
        'No single day bakes all these items together. Remove an item below so your basket shares a pick-up day, or choosing a day in the order form will remove unavailable items.';
    } else {
      scheduleBanner.className = 'basket-schedule-info';
      const daySummary =
        commonDays.length === bakeDays.length
          ? 'Monday to Saturday'
          : formatDayList(commonDays);
      scheduleBanner.textContent = `Available for pick-up: ${daySummary}`;
    }
    fragment.appendChild(scheduleBanner);

    const list = document.createElement('ul');
    list.className = 'basket-drawer-list';
    entries.forEach((entry) => {
      list.appendChild(
        createDrawerItem(entry, { min: store.min, max: store.max })
      );
    });
    fragment.appendChild(list);

    content.replaceChildren(fragment);
    footer.hidden = false;

    const totalLabel = document.createElement('span');
    totalLabel.textContent = 'Total';
    totalEl.replaceChildren(
      totalLabel,
      createAccessiblePrice(store.getTotalPrice(), {
        className: 'order-summary-amount',
      })
    );
  };

  const renderAll = () => {
    renderTrigger();
    renderDrawer();
  };

  const open = (returnFocusEl: Element | null = document.activeElement) => {
    if (isOpen) return;
    isOpen = true;
    lastFocusedBeforeOpen = returnFocusEl;
    renderDrawer();
    backdrop.hidden = false;
    drawer.hidden = false;
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      drawer.classList.add('is-open');
    });
    trigger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('has-drawer-open');
    closeBtn.focus();
  };

  const close = ({ restoreFocus = true }: { restoreFocus?: boolean } = {}) => {
    if (!isOpen) return;
    isOpen = false;
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
    backdrop.hidden = true;
    drawer.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('has-drawer-open');
    if (restoreFocus) {
      (lastFocusedBeforeOpen instanceof HTMLElement
        ? lastFocusedBeforeOpen
        : trigger
      ).focus();
    }
  };

  trigger.addEventListener('click', () => {
    if (isOpen) close();
    else open(trigger);
  });

  closeBtn.addEventListener('click', () => close());
  backdrop.addEventListener('click', () => close());

  document.addEventListener('keydown', (event) => {
    if (!isOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }

    if (event.key === 'Tab') {
      const focusables = Array.from(
        drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables.at(-1);
      if (!first) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  });

  content.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('[data-drawer-action]');
    if (!button) return;

    const action = button.dataset.drawerAction;
    if (action === 'browse') {
      close({ restoreFocus: false });
      onBrowseMenu?.();
      return;
    }

    const itemKey = button.dataset.itemName;
    if (!itemKey) return;

    const { name } = parseBasketKey(itemKey);

    if (action === 'increment') {
      const entry = store.getEntries().find((e) => e.key === itemKey);
      const itemMax = entry
        ? getProductMax(entry.product, store.max)
        : store.max;
      const result = store.increment(itemKey, { source: 'drawer' });
      announce(`${name}: ${result.qty}`);
      const targetAction = result.qty >= itemMax ? 'decrement' : 'increment';
      drawer
        .querySelector<HTMLElement>(
          `[data-drawer-action="${targetAction}"][data-item-name="${CSS.escape(itemKey)}"]`
        )
        ?.focus();
    } else if (action === 'decrement') {
      const nextQty = store.decrement(itemKey, { source: 'drawer' });
      announce(`${name}: ${nextQty}`);
      const targetAction = nextQty <= store.min ? 'increment' : 'decrement';
      drawer
        .querySelector<HTMLElement>(
          `[data-drawer-action="${targetAction}"][data-item-name="${CSS.escape(itemKey)}"]`
        )
        ?.focus();
    } else if (action === 'remove') {
      store.remove(itemKey, { source: 'drawer' });
      announce(`Removed ${name} from basket.`);
      const nextRemove = drawer.querySelector<HTMLElement>(
        '[data-drawer-action="remove"]'
      );
      (nextRemove ?? closeBtn).focus();
    }
  });

  clearBtn.addEventListener('click', () => {
    store.clear({ source: 'drawer' });
    announce('Cleared basket.');
    closeBtn.focus();
  });

  proceedBtn.addEventListener('click', () => {
    close({ restoreFocus: false });
    onProceedToOrder?.();
  });

  store.subscribe(renderAll);
  renderAll();

  return { open, close, announce };
}
