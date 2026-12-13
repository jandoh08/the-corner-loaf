import {
  type BakeDay,
  type BakeItem,
  type BakeVariant,
  bakeDays,
  getBakeDays,
  getBakeItemPrice,
} from './data.js';
import {
  createAccessiblePrice,
  createStepperIcon,
  findBakeItem,
  formatDayList,
} from './helpers.js';

const DEFAULT_MIN = 1;
const DEFAULT_MAX = 10;
const STORAGE_KEY = 'corner-loaf-basket-v1';

export type BasketMeta = Record<string, unknown>;

export interface BasketEntry {
  product: BakeItem;
  qty: number;
  variant?: BakeVariant;
}

export type AddResult =
  | {
      added: false;
      incremented: false;
      capped: false;
      alreadyAtMax: false;
      qty: 0;
    }
  | {
      added: false;
      incremented: false;
      capped: true;
      alreadyAtMax: true;
      qty: number;
    }
  | {
      added: true;
      incremented: boolean;
      capped: boolean;
      alreadyAtMax: false;
      qty: number;
    };

export interface BasketStore {
  readonly min: number;
  readonly max: number;
  readonly size: number;
  add(name: string, qtyToAdd?: number, meta?: BasketMeta): AddResult;
  increment(name: string, meta?: BasketMeta): AddResult;
  decrement(
    name: string,
    options?: BasketMeta & { removeAtMin?: boolean }
  ): number;
  remove(name: string, meta?: BasketMeta): boolean;
  clear(meta?: BasketMeta): void;
  getQty(name: string, variant?: BakeVariant): number;
  getEntries(): BasketEntry[];
  getTotalCount(): number;
  getTotalPrice(): number;
  getCommonBakeDays(): BakeDay[];
  reconcileAllowed(allowedNames: Iterable<string>, meta?: BasketMeta): string[];
  subscribe(listener: (meta: BasketMeta) => void): () => void;
  has(name: string, variant?: BakeVariant): boolean;
}

interface CreateBasketStoreOptions {
  min?: number;
  max?: number;
}

interface QuantityBounds {
  min: number;
  max: number;
}

interface BasketDrawerOptions {
  store?: BasketStore | null;
  onProceedToOrder?: () => void;
  onBrowseMenu?: () => void;
}

export interface BasketDrawerController {
  open(returnFocusEl?: Element | null): void;
  close(options?: { restoreFocus?: boolean }): void;
  announce(message: string): void;
}

function isStoredEntry(entry: unknown): entry is [string, number] {
  return (
    Array.isArray(entry) &&
    entry.length === 2 &&
    typeof entry[0] === 'string' &&
    typeof entry[1] === 'number'
  );
}

function getProductMax(product: BakeItem, fallback: number): number {
  return product.preOrder.available
    ? Math.min(fallback, product.preOrder.maxQuantity)
    : fallback;
}

function makeBasketKey(name: string, variant?: BakeVariant): string {
  return variant ? `${name}::${variant}` : name;
}

function getMetaVariant(meta: BasketMeta): BakeVariant | undefined {
  return meta.variant === 'slice' || meta.variant === 'loaf'
    ? meta.variant
    : undefined;
}

function parseBasketKey(key: string): {
  name: string;
  variant?: BakeVariant;
} {
  const separator = key.lastIndexOf('::');
  if (separator === -1) return { name: key };
  const name = key.slice(0, separator);
  const variant = key.slice(separator + 2);
  return variant === 'slice' || variant === 'loaf'
    ? { name, variant }
    : { name: key };
}

function savePersistedItems(items: ReadonlyMap<string, number>): void {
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

function loadPersistedItems({ min, max }: QuantityBounds): Map<string, number> {
  const restored = new Map();
  let hadInvalid = false;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return restored;
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return restored;
    }

    parsed.forEach((entry: unknown) => {
      if (!isStoredEntry(entry)) {
        hadInvalid = true;
        return;
      }
      const [key, rawQty] = entry;
      const { name } = parseBasketKey(key);
      const product = findBakeItem(name);
      if (
        typeof key !== 'string' ||
        !product ||
        typeof rawQty !== 'number' ||
        !Number.isInteger(rawQty) ||
        rawQty < min
      ) {
        hadInvalid = true;
        return;
      }
      const clamped = Math.min(getProductMax(product, max), rawQty);
      if (clamped !== rawQty) hadInvalid = true;
      restored.set(key, clamped);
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
  const days = getBakeDays(product);
  if (days.length === bakeDays.length) {
    return 'Baked Mon–Sat';
  }
  if (days.length === 1) {
    return `${days[0]}s only`;
  }
  return `Baked: ${formatDayList(days)}`;
}

export function createBasketStore({
  min = DEFAULT_MIN,
  max = DEFAULT_MAX,
}: CreateBasketStoreOptions = {}): BasketStore {
  const items = loadPersistedItems({ min, max });
  const listeners = new Set<(meta: BasketMeta) => void>();

  const notify = (meta: BasketMeta = {}) => {
    savePersistedItems(items);
    listeners.forEach((listener) => {
      try {
        listener(meta);
      } catch {
        // Isolate subscriber errors so other UI surfaces still stay in sync.
      }
    });
  };

  const getQty = (name: string, variant?: BakeVariant): number =>
    items.get(makeBasketKey(name, variant)) ?? 0;

  const getEntries = (): BasketEntry[] => {
    const entries: BasketEntry[] = [];
    items.forEach((qty, name) => {
      const parsed = parseBasketKey(name);
      const product = findBakeItem(parsed.name);
      if (product) {
        entries.push(
          parsed.variant
            ? { product, qty, variant: parsed.variant }
            : { product, qty }
        );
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
      (sum, { product, qty, variant }) =>
        sum + getBakeItemPrice(product, variant).amount * qty,
      0
    );

  const getCommonBakeDays = (): BakeDay[] => {
    const entries = getEntries();
    if (entries.length === 0) return [...bakeDays];
    return bakeDays.filter((day) =>
      entries.every(({ product }) => getBakeDays(product).includes(day))
    );
  };

  const add = (
    name: string,
    qtyToAdd = 1,
    meta: BasketMeta = {}
  ): AddResult => {
    const product = findBakeItem(name);
    if (!product) {
      return {
        added: false,
        incremented: false,
        capped: false,
        alreadyAtMax: false,
        qty: 0,
      };
    }

    const variant = getMetaVariant(meta);
    const key = makeBasketKey(name, variant);
    const existing = getQty(name, variant);
    const productMax = getProductMax(product, max);
    if (existing >= productMax) {
      return {
        added: false,
        incremented: false,
        capped: true,
        alreadyAtMax: true,
        qty: existing,
      };
    }

    const step = Math.max(1, Math.trunc(Number(qtyToAdd) || 1));
    const nextQty = Math.min(productMax, existing + step);
    items.set(key, nextQty);
    notify({ type: 'add', itemName: name, ...meta });

    return {
      added: true,
      incremented: existing > 0,
      capped: existing + step > productMax,
      alreadyAtMax: false,
      qty: nextQty,
    };
  };

  const increment = (name: string, meta: BasketMeta = {}): AddResult =>
    add(name, 1, meta);

  const decrement = (
    name: string,
    {
      removeAtMin = false,
      ...meta
    }: BasketMeta & { removeAtMin?: boolean } = {}
  ): number => {
    const variant = getMetaVariant(meta);
    const key = makeBasketKey(name, variant);
    const current = items.get(key);
    if (current === undefined) return 0;

    if (current <= min) {
      if (removeAtMin) {
        items.delete(key);
        notify({ type: 'remove', itemName: name, ...meta });
        return 0;
      }
      return current;
    }

    const nextQty = current - 1;
    items.set(key, nextQty);
    notify({ type: 'update', itemName: name, ...meta });
    return nextQty;
  };

  const remove = (name: string, meta: BasketMeta = {}): boolean => {
    const variant = getMetaVariant(meta);
    const key = makeBasketKey(name, variant);
    if (!items.has(key)) return false;
    items.delete(key);
    notify({ type: 'remove', itemName: name, ...meta });
    return true;
  };

  const clear = (meta: BasketMeta = {}): void => {
    if (items.size === 0) return;
    items.clear();
    notify({ type: 'clear', ...meta });
  };

  const reconcileAllowed = (
    allowedNames: Iterable<string>,
    meta: BasketMeta = {}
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

  const subscribe = (listener: (meta: BasketMeta) => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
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
    has(name: string, variant?: BakeVariant): boolean {
      return items.has(makeBasketKey(name, variant));
    },
  };
}

function createDrawerItem(
  product: BakeItem,
  qty: number,
  variant: BakeVariant | undefined,
  { min, max }: QuantityBounds
): HTMLLIElement {
  const row = document.createElement('li');
  row.className = 'basket-drawer-item';
  row.dataset.drawerItem = product.name;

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
  title.textContent = variant ? `${product.name} (${variant})` : product.name;

  const { amount, unitLabel } = getBakeItemPrice(product, variant);
  const subtotal = createAccessiblePrice(amount * qty, {
    className: 'basket-drawer-item-subtotal',
  });

  header.append(title, subtotal);

  const meta = document.createElement('p');
  meta.className = 'basket-drawer-item-meta';
  meta.append(
    createAccessiblePrice(amount, unitLabel ? { unit: unitLabel } : {}),
    ` · ${formatScheduleHint(product)}`
  );

  const itemMax = getProductMax(product, max);
  const controls = document.createElement('div');
  controls.className = 'basket-drawer-item-controls';

  const stepper = document.createElement('div');
  stepper.className = 'order-basket-stepper';

  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'order-basket-step-btn';
  decBtn.dataset.drawerAction = 'decrement';
  decBtn.dataset.itemName = product.name;
  if (variant) decBtn.dataset.variant = variant;
  decBtn.setAttribute('aria-label', `Decrease quantity of ${product.name}`);
  decBtn.appendChild(createStepperIcon('minus'));
  decBtn.disabled = qty <= min;

  const qtyEl = document.createElement('span');
  qtyEl.className = 'order-basket-qty';
  qtyEl.textContent = String(qty);

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'order-basket-step-btn';
  incBtn.dataset.drawerAction = 'increment';
  incBtn.dataset.itemName = product.name;
  if (variant) incBtn.dataset.variant = variant;
  incBtn.setAttribute('aria-label', `Increase quantity of ${product.name}`);
  incBtn.appendChild(createStepperIcon('plus'));
  incBtn.disabled = qty >= itemMax;

  stepper.append(decBtn, qtyEl, incBtn);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'order-basket-remove';
  removeBtn.dataset.drawerAction = 'remove';
  removeBtn.dataset.itemName = product.name;
  if (variant) removeBtn.dataset.variant = variant;
  removeBtn.setAttribute('aria-label', `Remove ${product.name} from basket`);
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
}: BasketDrawerOptions = {}): BasketDrawerController | null {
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

  const announce = (message: string): void => {
    if (!liveStatus) return;
    liveStatus.textContent = '';
    requestAnimationFrame(() => {
      liveStatus.textContent = message;
    });
  };

  const renderTrigger = () => {
    const count = store.getTotalCount();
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
    entries.forEach(({ product, qty, variant }) => {
      list.appendChild(
        createDrawerItem(product, qty, variant, {
          min: store.min,
          max: store.max,
        })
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

  const open = (returnFocusEl = document.activeElement) => {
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

  const close = ({ restoreFocus = true } = {}) => {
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
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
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

    const itemName = button.dataset.itemName;
    if (!itemName) return;
    const rawVariant = button.dataset.variant;
    const variant =
      rawVariant === 'slice' || rawVariant === 'loaf' ? rawVariant : undefined;
    const product = findBakeItem(itemName);
    const itemMax = product ? getProductMax(product, store.max) : store.max;
    const meta = variant ? { source: 'drawer', variant } : { source: 'drawer' };

    if (action === 'increment') {
      const result = store.increment(itemName, meta);
      announce(`${itemName}: ${result.qty}`);
      const targetAction = result.qty >= itemMax ? 'decrement' : 'increment';
      drawer
        .querySelector<HTMLElement>(
          `[data-drawer-action="${targetAction}"][data-item-name="${CSS.escape(itemName)}"]`
        )
        ?.focus();
    } else if (action === 'decrement') {
      const nextQty = store.decrement(itemName, meta);
      announce(`${itemName}: ${nextQty}`);
      const targetAction = nextQty <= store.min ? 'increment' : 'decrement';
      drawer
        .querySelector<HTMLElement>(
          `[data-drawer-action="${targetAction}"][data-item-name="${CSS.escape(itemName)}"]`
        )
        ?.focus();
    } else if (action === 'remove') {
      store.remove(itemName, meta);
      announce(`Removed ${itemName} from basket.`);
      const nextRemove = drawer.querySelector<HTMLElement>(
        '[data-drawer-action="remove"]'
      );
      (nextRemove || closeBtn).focus();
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
