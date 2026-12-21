import { ALL_BAKES, bakeDays, bakeItems } from './data';
import {
  createAccessibleBakePrice,
  createStepperIcon,
  findBakeItem,
  formatCurrency,
  formatBakeSchedule,
  formatDayList,
  getBakeryNow,
  getDefaultDay,
  getItemsForDay,
  getNextBakeDay,
  getOpenStatusSentence,
  getProductMax,
  isBakeItemActiveOnDate,
  isBeforeClosingToday,
  isItemAvailableOnDay,
  type BakeryNow,
  type NowInput,
} from './helpers';
import type { Allergen, BakeDay, BakeItem } from './types';

export type SelectableDay = BakeDay | typeof ALL_BAKES;

export type MenuFilter =
  'preorder' | 'dairy-free' | 'egg-free' | 'vegetarian' | 'vegan';

export interface BasketChangeMeta {
  type?: string;
  itemName?: string;
  removed?: string[];
  source?: string;
  day?: string | null;
}

export interface BasketStore {
  readonly max: number;
  readonly size: number;
  getQty(itemName: string): number;
  getTotalCount(): number;
  add(
    itemName: string,
    qty: number,
    options?: { source?: string; day?: string | null }
  ): { added: boolean; alreadyAtMax?: boolean };
  subscribe(listener: (meta?: BasketChangeMeta) => void): () => void;
}

export interface InitBakesOptions {
  basketStore?: BasketStore;
  onFirstBasketAdd?: (info: { itemName: string; day: string | null }) => void;
  onAnnounce?: (message: string) => void;
  canOrderToday?: (now?: NowInput) => boolean;
}

interface TodayElements {
  pills: HTMLElement;
  products: HTMLElement;
  label: HTMLElement | null;
  status: HTMLElement | null;
  noteMessage: HTMLElement | null;
  statusSpoken: HTMLElement | null;
}

const ADDED_FEEDBACK_MS = 1200;

const MENU_FILTERS: readonly { id: MenuFilter; label: string }[] = [
  { id: 'preorder', label: 'Pre-orderable' },
  { id: 'dairy-free', label: 'Dairy-free' },
  { id: 'egg-free', label: 'Egg-free' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
];

const DAY_ABBREVIATIONS: Record<BakeDay, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
  Saturday: 'Sat',
};

export function formatWeeklyMenuDays(item: BakeItem): string {
  if (item.schedule.kind === 'daily') return 'Mon–Sat';

  const { schedule } = item;
  const days = schedule.days === 'daily' ? bakeDays : schedule.days;
  const dayList = days.map((day) => DAY_ABBREVIATIONS[day]).join(', ');
  return schedule.kind === 'seasonal'
    ? `${schedule.season} (${dayList})`
    : dayList;
}

export function formatWeeklyMenu(): string {
  const lines = bakeItems
    .filter((item) => isBakeItemActiveOnDate(item))
    .map((item) => {
      const name =
        item.pricing.kind === 'single' && item.pricing.unitLabel
          ? `${item.name} (${item.pricing.unitLabel})`
          : item.name;
      const price =
        item.pricing.kind === 'single'
          ? formatCurrency(item.pricing.price)
          : `${formatCurrency(item.pricing.slicePrice)}/slice · ${formatCurrency(item.pricing.loafPrice)}/loaf`;
      const walkInNote = item.preOrder.available ? '' : ' · Walk-in only';
      return `${name} — ${price} (${formatWeeklyMenuDays(item)}${walkInNote})`;
    });

  return ['The Corner Loaf — This Week’s Menu', ...lines].join('\n');
}

export function getAvailableAllergens(): Allergen[] {
  return Array.from(new Set(bakeItems.flatMap((item) => item.allergens)));
}

function isSelectableDay(value: string): value is SelectableDay {
  return value === ALL_BAKES || bakeDays.some((day) => day === value);
}

function matchesMenuFilter(product: BakeItem, filter: MenuFilter): boolean {
  switch (filter) {
    case 'preorder':
      return product.preOrder.available;
    case 'dairy-free':
      return !product.allergens.includes('Dairy');
    case 'egg-free':
      return !product.allergens.includes('Eggs');
    case 'vegetarian':
      return product.dietaryPreferences?.includes('Vegetarian') ?? false;
    case 'vegan':
      return (
        (product.dietaryPreferences?.includes('Vegan') ?? false) &&
        !product.allergens.includes('Dairy') &&
        !product.allergens.includes('Eggs')
      );
  }
}

export function matchesMenuFilters(
  product: BakeItem,
  excludedAllergens: ReadonlySet<Allergen>,
  selectedFilters: ReadonlySet<MenuFilter>
): boolean {
  return (
    !product.allergens.some((allergen) => excludedAllergens.has(allergen)) &&
    Array.from(selectedFilters).every((filter) =>
      matchesMenuFilter(product, filter)
    )
  );
}

function createScheduleTag(product: BakeItem): HTMLSpanElement {
  const tag = document.createElement('span');
  tag.className = 'product-tag';

  switch (product.schedule.kind) {
    case 'daily':
      tag.textContent = 'Baked every day (Monday to Saturday)';
      break;
    case 'specific-days':
      tag.textContent =
        product.schedule.days.length === 1
          ? `${product.schedule.days[0]}s only`
          : `Baked: ${formatDayList(product.schedule.days)}`;
      break;
    case 'seasonal': {
      const daysText =
        product.schedule.days === 'daily'
          ? 'Monday to Saturday'
          : formatDayList(product.schedule.days);
      tag.textContent = `${product.schedule.season}: ${daysText}`;
      break;
    }
  }

  return tag;
}

function createSliceAndLoafPrice(
  product: BakeItem,
  extraClass = ''
): HTMLSpanElement {
  if (product.pricing.kind === 'single') {
    return createAccessibleBakePrice(product, 'product-price');
  }

  const container = document.createElement('span');
  container.className = extraClass
    ? `product-price ${extraClass}`
    : 'product-price';

  const lines = document.createElement('span');
  lines.className = 'product-price-lines';
  lines.setAttribute('aria-hidden', 'true');

  const slicePrice = document.createElement('span');
  slicePrice.className = 'product-price-line';
  slicePrice.textContent = formatCurrency(product.pricing.slicePrice, 'slice');

  const loafPrice = document.createElement('span');
  loafPrice.className = 'product-price-line';
  loafPrice.textContent = formatCurrency(product.pricing.loafPrice, 'loaf');

  lines.append(slicePrice, loafPrice);

  const accessiblePrice = document.createElement('span');
  accessiblePrice.className = 'sr-only';
  accessiblePrice.textContent = `${product.pricing.slicePrice} Ghana cedis per slice, or ${product.pricing.loafPrice} Ghana cedis per loaf`;

  container.append(lines, accessiblePrice);
  return container;
}

function createProductDialogPrice(product: BakeItem): HTMLSpanElement {
  return createSliceAndLoafPrice(product, 'product-dialog-price');
}

function createBasketControl(
  product: BakeItem,
  {
    day,
    today,
    todayAvailable,
    inBasketQty,
    pendingQty,
    justAdded,
    max,
  }: {
    day: SelectableDay;
    today: BakeryNow['weekday'];
    todayAvailable: boolean;
    inBasketQty: number;
    pendingQty: number;
    justAdded: boolean;
    max: number;
  }
): HTMLElement {
  const isAll = day === ALL_BAKES;
  const isOrderToday = isAll
    ? todayAvailable && isItemAvailableOnDay(product, today)
    : day === today && todayAvailable;
  const targetDay = isAll ? (isOrderToday ? today : '') : day;
  const itemMax = getProductMax(product, max);
  const remaining = Math.max(0, itemMax - inBasketQty);

  if (justAdded) {
    const confirmedBtn = document.createElement('button');
    confirmedBtn.type = 'button';
    confirmedBtn.className = 'product-order-btn product-order-btn--added';
    confirmedBtn.dataset.basketAdded = product.name;
    confirmedBtn.textContent = 'Added to basket';
    return confirmedBtn;
  }

  if (pendingQty && remaining > 0) {
    const clampedPending = Math.min(remaining, Math.max(1, pendingQty));

    const picker = document.createElement('div');
    picker.className = 'product-picker';
    picker.dataset.basketPicker = product.name;
    picker.dataset.orderDay = targetDay;

    const control = document.createElement('div');
    control.className = 'product-qty-control';

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'product-qty-btn';
    if (clampedPending <= 1) {
      decBtn.dataset.pickerCancel = product.name;
      decBtn.setAttribute('aria-label', `Cancel adding ${product.name}`);
      decBtn.appendChild(createStepperIcon('close'));
    } else {
      decBtn.dataset.pickerDec = product.name;
      decBtn.setAttribute('aria-label', `Decrease quantity of ${product.name}`);
      decBtn.appendChild(createStepperIcon('minus'));
    }

    const value = document.createElement('span');
    value.className = 'product-qty-value';
    value.textContent = String(clampedPending);

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'product-qty-btn';
    incBtn.dataset.pickerInc = product.name;
    incBtn.setAttribute('aria-label', `Increase quantity of ${product.name}`);
    incBtn.appendChild(createStepperIcon('plus'));
    incBtn.disabled = clampedPending >= remaining;

    control.append(decBtn, value, incBtn);

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'product-confirm-btn';
    confirmBtn.dataset.pickerConfirm = product.name;
    confirmBtn.dataset.orderDay = targetDay;

    const confirmSr = document.createElement('span');
    confirmSr.className = 'sr-only';
    confirmSr.textContent = ` adding ${clampedPending} ${product.name} to basket`;

    confirmBtn.append('Confirm', confirmSr);

    picker.append(control, confirmBtn);
    return picker;
  }

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'product-order-btn';
  button.dataset.basketOpen = product.name;
  button.dataset.orderDay = targetDay;

  if (remaining === 0) {
    button.disabled = true;
    button.textContent = `Max in basket (${itemMax})`;
    return button;
  }

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = ` — ${product.name}`;

  button.append('Add to basket', sr);
  return button;
}

function createProductCard(
  product: BakeItem,
  {
    day,
    today,
    todayAvailable,
    basketStore,
    pendingSelections,
    addedFeedback,
  }: {
    day: SelectableDay;
    today: BakeryNow['weekday'];
    todayAvailable: boolean;
    basketStore: BasketStore | undefined;
    pendingSelections: Map<string, number>;
    addedFeedback: Map<string, ReturnType<typeof setTimeout>>;
  }
): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'product-item';

  const card = document.createElement('article');
  card.className = 'product-card';
  card.dataset.productName = product.name;

  const image = document.createElement('img');
  image.className = 'product-image';
  image.src = product.image;
  image.alt = product.imageAlt;
  // All current product WebP assets in public/images/ share 300x402 intrinsic dimensions
  image.width = 300;
  image.height = 402;

  const details = document.createElement('div');
  details.className = 'product-details';

  const header = document.createElement('div');
  header.className = 'product-header';

  const name = document.createElement('h4');
  name.className = 'product-name';
  const detailsButton = document.createElement('button');
  detailsButton.type = 'button';
  detailsButton.className = 'product-details-trigger';
  detailsButton.dataset.productDetails = product.name;
  detailsButton.dataset.productDay = day;
  detailsButton.setAttribute('aria-haspopup', 'dialog');
  detailsButton.setAttribute('aria-label', `${product.name} details`);
  detailsButton.textContent = product.name;
  name.appendChild(detailsButton);

  const price =
    product.pricing.kind === 'single'
      ? createAccessibleBakePrice(product, 'product-price')
      : createSliceAndLoafPrice(product, 'product-price--stacked');

  header.append(name, price);

  const description = document.createElement('p');
  description.className = 'product-description';
  description.textContent = product.description;

  const tags = document.createElement('div');
  tags.className = 'product-tags';

  if (day === ALL_BAKES) {
    tags.appendChild(createScheduleTag(product));
  }

  if (!product.preOrder.available) {
    const walkInTag = document.createElement('span');
    walkInTag.className = 'product-tag';
    walkInTag.textContent = 'Walk-in only';
    tags.appendChild(walkInTag);
  }

  const footer = document.createElement('div');
  footer.className = 'product-footer';

  const detailsCue = document.createElement('span');
  detailsCue.className = 'product-details-cue';
  detailsCue.setAttribute('aria-hidden', 'true');
  detailsCue.textContent = 'Details';
  footer.appendChild(detailsCue);

  const controlSlot = document.createElement('div');
  controlSlot.className = 'product-action-slot';
  controlSlot.dataset.actionSlot = product.name;
  controlSlot.appendChild(
    createBasketControl(product, {
      day,
      today,
      todayAvailable,
      inBasketQty: basketStore ? basketStore.getQty(product.name) : 0,
      pendingQty: pendingSelections.get(product.name) ?? 0,
      justAdded: addedFeedback.has(product.name),
      max: basketStore ? basketStore.max : 10,
    })
  );

  footer.appendChild(controlSlot);

  details.append(header, description);
  if (tags.hasChildNodes()) details.appendChild(tags);
  details.appendChild(footer);
  card.append(image, details);
  item.appendChild(card);
  return item;
}

function createDayPill(
  day: SelectableDay,
  { isToday, isSelected }: { isToday: boolean; isSelected: boolean }
): HTMLLabelElement {
  const label = document.createElement('label');
  label.className = 'day-pill';

  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'bake-day';
  input.value = day;
  input.checked = isSelected;
  input.className = 'sr-only day-pill-input';

  const text = document.createElement('span');
  text.className = 'day-pill-text';

  const short = document.createElement('span');
  short.className = 'day-pill-label';
  short.setAttribute('aria-hidden', 'true');
  short.textContent = day === ALL_BAKES ? 'All' : day.slice(0, 3);

  const full = document.createElement('span');
  full.className = 'sr-only';
  full.textContent =
    day === ALL_BAKES
      ? 'All bakes for the week'
      : isToday
        ? `${day} (today)`
        : day;

  text.append(short, full);

  if (isToday) {
    const marker = document.createElement('span');
    marker.className = 'day-pill-today';
    marker.setAttribute('aria-hidden', 'true');
    marker.textContent = 'Today';

    text.appendChild(marker);
  }

  label.append(input, text);
  return label;
}

function getDayItems(day: SelectableDay): readonly BakeItem[] {
  return day === ALL_BAKES
    ? bakeItems.filter((product) => isBakeItemActiveOnDate(product))
    : getItemsForDay(day);
}

function renderDay(
  day: SelectableDay,
  today: BakeryNow['weekday'],
  todayAvailable: boolean,
  items: readonly BakeItem[],
  hasFilters: boolean,
  elements: TodayElements,
  basketStore: BasketStore | undefined,
  pendingSelections: Map<string, number>,
  addedFeedback: Map<string, ReturnType<typeof setTimeout>>
): void {
  const isAll = day === ALL_BAKES;

  if (elements.label) {
    elements.label.replaceChildren();

    const titleGroup = document.createElement('span');
    titleGroup.className = 'day-label-heading';

    const name = document.createElement('span');
    name.className = 'day-label-name';
    name.textContent = isAll ? 'All Bakes This Week' : day;
    titleGroup.appendChild(name);

    if (day === today) {
      const todayBadge = document.createElement('span');
      todayBadge.className = 'day-label-today-badge';
      todayBadge.setAttribute('aria-hidden', 'true');
      todayBadge.textContent = 'Today';
      titleGroup.appendChild(todayBadge);
    }

    elements.label.appendChild(titleGroup);
  }

  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'today-empty';

    const message = document.createElement('p');
    if (hasFilters) {
      message.textContent = isAll
        ? 'No bakes match your selected filters on the menu right now.'
        : `No bakes match your selected filters for ${day}.`;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'menu-filter-reset';
      resetBtn.dataset.resetFilter = 'true';
      resetBtn.textContent = 'Clear filters';

      empty.append(message, resetBtn);
    } else {
      const nextDay = day === ALL_BAKES ? null : getNextBakeDay(day);
      if (isAll) {
        message.textContent = 'No bakes are scheduled this week.';
      } else if (nextDay) {
        message.textContent = `Nothing is scheduled for ${day}. The next bakes are on ${nextDay}.`;
      } else {
        message.textContent = `Nothing is scheduled for ${day}.`;
      }
      empty.appendChild(message);
    }

    elements.products.replaceChildren(empty);
    return;
  }

  elements.products.replaceChildren(
    ...items.map((product) =>
      createProductCard(product, {
        day,
        today,
        todayAvailable,
        basketStore,
        pendingSelections,
        addedFeedback,
      })
    )
  );
}

function describeDay(
  day: SelectableDay,
  today: BakeryNow['weekday'],
  itemCount: number,
  hasFilters = false
): string {
  if (itemCount === 0) {
    return hasFilters
      ? `${day}: no bakes match selected filters`
      : `${day}: nothing scheduled`;
  }

  const countStr = `${itemCount} ${itemCount === 1 ? 'bake' : 'bakes'}`;
  const label = day === ALL_BAKES ? 'All bakes' : day;

  return `${label}${day === today ? ' (today)' : ''}: ${countStr}${hasFilters ? ' after filters' : ''}`;
}

function updateTodayMarker(
  pills: HTMLElement,
  selectedDay: SelectableDay,
  today: BakeryNow['weekday']
): void {
  const marker = pills.querySelector<HTMLElement>('.day-pill-today');
  if (marker) marker.hidden = selectedDay === today;
}

export function initBakes({
  basketStore,
  onFirstBasketAdd,
  onAnnounce,
  canOrderToday = isBeforeClosingToday,
}: InitBakesOptions = {}): {
  refreshTimeState: (now?: BakeryNow) => void;
} | null {
  const pills = document.getElementById('day-pills');
  const products = document.getElementById('today-products');
  if (!pills || !products) return null;

  const elements: TodayElements = {
    pills,
    products,
    label: document.getElementById('day-label'),
    status: document.getElementById('day-status'),
    noteMessage: document.getElementById('bakes-note-message'),
    statusSpoken: document.getElementById('bakes-note-spoken'),
  };

  const copyMenuButtonElement = document.getElementById('copy-weekly-menu');
  const copyMenuButton =
    copyMenuButtonElement instanceof HTMLButtonElement
      ? copyMenuButtonElement
      : null;
  const copyMenuButtonLabel = document.getElementById('copy-weekly-menu-label');
  const copyMenuStatus = document.getElementById('weekly-menu-copy-status');
  let copyFeedbackTimeout: ReturnType<typeof setTimeout> | undefined;

  if (copyMenuButton && copyMenuButtonLabel) {
    copyMenuButton.addEventListener('click', async () => {
      if (copyFeedbackTimeout) clearTimeout(copyFeedbackTimeout);

      const resetCopyButton = () => {
        copyMenuButton.classList.remove('is-copied', 'is-copy-error');
        copyMenuButton.setAttribute('aria-label', "Copy this week's menu");
        copyMenuButtonLabel.textContent = 'Copy';
        if (copyMenuStatus) copyMenuStatus.textContent = '';
      };

      try {
        copyMenuButton.classList.remove('is-copied', 'is-copy-error');
        if (!navigator.clipboard?.writeText) {
          throw new Error('Clipboard access is unavailable.');
        }

        await navigator.clipboard.writeText(formatWeeklyMenu());
        copyMenuButton.classList.add('is-copied');
        copyMenuButton.setAttribute(
          'aria-label',
          'Weekly menu copied to clipboard'
        );
        copyMenuButtonLabel.textContent = 'Copied!';
        if (copyMenuStatus) {
          copyMenuStatus.textContent = 'Weekly menu copied to clipboard.';
        }
        copyFeedbackTimeout = setTimeout(resetCopyButton, 2000);
      } catch {
        copyMenuButton.classList.add('is-copy-error');
        copyMenuButton.setAttribute('aria-label', 'Copy failed');
        copyMenuButtonLabel.textContent = 'Failed';
        if (copyMenuStatus) {
          copyMenuStatus.textContent =
            'Could not copy the weekly menu. Check clipboard permissions and try again.';
        }
        copyFeedbackTimeout = setTimeout(resetCopyButton, 5000);
      }
    });
  }

  const allergenFilter =
    document.querySelector<HTMLDetailsElement>('#allergen-filter');
  const allergenFilterCount = allergenFilter?.querySelector<HTMLElement>(
    '#allergen-filter-count'
  );
  const allergenFilterTrigger =
    allergenFilter?.querySelector<HTMLElement>('summary');
  const excludedAllergens = new Set<Allergen>();
  const selectedFilters = new Set<MenuFilter>();
  const availableAllergens = getAvailableAllergens();

  if (allergenFilter) {
    const allergenOptions = allergenFilter.querySelector<HTMLElement>(
      '#allergen-filter-options'
    );
    if (allergenOptions) {
      allergenOptions.replaceChildren(
        ...availableAllergens.map((allergen) => {
          const label = document.createElement('label');
          label.className = 'allergen-filter-option';

          const input = document.createElement('input');
          input.type = 'checkbox';
          input.value = allergen;
          input.dataset.allergen = allergen;

          const text = document.createElement('span');
          text.textContent = allergen;

          label.append(input, text);
          return label;
        })
      );
    }

    const dietaryOptions = allergenFilter.querySelector<HTMLElement>(
      '#dietary-filter-options'
    );
    if (dietaryOptions) {
      dietaryOptions.replaceChildren(
        ...MENU_FILTERS.map(({ id, label: filterLabel }) => {
          const label = document.createElement('label');
          label.className = 'dietary-filter-option';

          const input = document.createElement('input');
          input.type = 'checkbox';
          input.value = id;
          input.dataset.menuFilter = id;

          const text = document.createElement('span');
          text.textContent = filterLabel;

          label.append(input, text);
          return label;
        })
      );
    }

    allergenFilter.hidden = availableAllergens.length === 0;
  }

  document.getElementById('today-loading')?.remove();

  const initialNow = getBakeryNow();
  let today = initialNow.weekday;
  let todayAvailable = Boolean(canOrderToday(initialNow));
  const { day: startDay, isToday } = getDefaultDay(initialNow);
  let selectedDay: SelectableDay = startDay;
  let showingDefaultNote = !isToday;
  // Once the customer picks a pill, rollovers must not override their choice.
  let customerChoseDay = false;
  const pendingSelections = new Map<string, number>();
  const addedFeedback = new Map<string, ReturnType<typeof setTimeout>>();

  const hasActiveFilters = () =>
    excludedAllergens.size > 0 || selectedFilters.size > 0;

  const syncFilterCount = () => {
    const count = excludedAllergens.size + selectedFilters.size;
    if (!allergenFilterCount) return;
    allergenFilterCount.textContent = String(count);
    allergenFilterCount.hidden = count === 0;
  };

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !allergenFilter?.open) return;
    allergenFilter.open = false;
    allergenFilterTrigger?.focus();
  });

  document.addEventListener('click', (event) => {
    if (
      !allergenFilter?.open ||
      !(event.target instanceof Node) ||
      allergenFilter.contains(event.target)
    ) {
      return;
    }
    allergenFilter.open = false;
  });

  const clearAddedFeedback = () => {
    addedFeedback.forEach((timerId) => clearTimeout(timerId));
    addedFeedback.clear();
  };

  const updateSpokenStatus = (now: BakeryNow = getBakeryNow()) => {
    if (!elements.statusSpoken) return;
    const spoken = [getOpenStatusSentence(now)];
    if (showingDefaultNote) spoken.push(`Showing ${selectedDay}'s bakes.`);
    elements.statusSpoken.textContent = spoken.join(' ');
  };

  if (showingDefaultNote && elements.noteMessage) {
    elements.noteMessage.textContent = `Showing ${startDay}'s bakes`;
  }

  updateSpokenStatus(initialNow);

  const selectableDays: SelectableDay[] = [...bakeDays, ALL_BAKES];

  const renderPills = () => {
    elements.pills.replaceChildren(
      ...selectableDays.map((day) =>
        createDayPill(day, {
          isToday: day === today,
          isSelected: day === selectedDay,
        })
      )
    );
  };

  const showDay = (
    day: SelectableDay,
    { preservePending = false }: { preservePending?: boolean } = {}
  ): number => {
    selectedDay = day;
    if (!preservePending) {
      pendingSelections.clear();
      clearAddedFeedback();
    }
    const items = getDayItems(day).filter((product) =>
      matchesMenuFilters(product, excludedAllergens, selectedFilters)
    );

    renderDay(
      day,
      today,
      todayAvailable,
      items,
      hasActiveFilters(),
      elements,
      basketStore,
      pendingSelections,
      addedFeedback
    );
    updateTodayMarker(elements.pills, day, today);

    return items.length;
  };

  const syncCardControl = (itemName: string) => {
    if (!basketStore) return;
    const slot = elements.products.querySelector(
      `[data-action-slot="${CSS.escape(itemName)}"]`
    );
    const product = findBakeItem(itemName);
    if (!slot || !product) return;

    const inBasketQty = basketStore.getQty(itemName);
    const itemMax = getProductMax(product, basketStore.max);
    const remaining = Math.max(0, itemMax - inBasketQty);
    let pendingQty = pendingSelections.get(itemName) ?? 0;
    if (pendingQty > 0) {
      if (remaining === 0) {
        pendingSelections.delete(itemName);
        pendingQty = 0;
      } else if (pendingQty > remaining) {
        pendingSelections.set(itemName, remaining);
        pendingQty = remaining;
      }
    }

    slot.replaceChildren(
      createBasketControl(product, {
        day: selectedDay,
        today,
        todayAvailable,
        inBasketQty,
        pendingQty,
        justAdded: addedFeedback.has(itemName),
        max: itemMax,
      })
    );
  };

  const syncAllCardControls = () => {
    if (!basketStore) return;
    const slots =
      elements.products.querySelectorAll<HTMLElement>('[data-action-slot]');
    slots.forEach((slot) => {
      const itemName = slot.dataset.actionSlot;
      if (itemName) syncCardControl(itemName);
    });
  };

  renderPills();
  showDay(startDay);

  const dialog = document.getElementById('product-dialog');
  const dialogTitle = document.getElementById('product-dialog-title');
  const dialogClose = document.getElementById('product-dialog-close');
  const dialogImage = document.getElementById('product-dialog-image');
  const dialogPrice = document.getElementById('product-dialog-price');
  const dialogDescription = document.getElementById(
    'product-dialog-description'
  );
  const dialogDays = document.getElementById('product-dialog-days');
  const dialogIngredients = document.getElementById(
    'product-dialog-ingredients'
  );
  const dialogAllergens = document.getElementById('product-dialog-allergens');
  const dialogDietaryRow = document.getElementById(
    'product-dialog-dietary-row'
  );
  const dialogDietary = document.getElementById('product-dialog-dietary');
  const dialogOrderButton = document.getElementById('product-dialog-order');
  let lastDialogTrigger: HTMLElement | null = null;

  const openProductDialog = (
    itemName: string,
    day: string,
    trigger: HTMLElement
  ) => {
    const product = findBakeItem(itemName);
    if (
      !product ||
      !(dialog instanceof HTMLDialogElement) ||
      typeof dialog.showModal !== 'function'
    ) {
      return;
    }

    lastDialogTrigger = trigger;
    if (dialogTitle) dialogTitle.textContent = product.name;
    if (dialogImage instanceof HTMLImageElement) {
      dialogImage.src = product.image;
      dialogImage.alt = product.imageAlt;
    }
    if (dialogPrice) {
      dialogPrice.replaceChildren(createProductDialogPrice(product));
    }
    if (dialogDescription) dialogDescription.textContent = product.description;
    if (dialogDays)
      dialogDays.textContent = formatBakeSchedule(product.schedule);
    if (dialogIngredients) {
      dialogIngredients.textContent = product.ingredients ?? 'Not listed';
    }
    if (dialogAllergens) {
      dialogAllergens.textContent = product.allergens.length
        ? product.allergens.join(', ')
        : 'None listed';
    }

    if (dialogDietary && dialogDietaryRow) {
      if (product.dietaryNote) {
        dialogDietary.textContent = product.dietaryNote;
        dialogDietaryRow.hidden = false;
      } else {
        dialogDietary.textContent = '';
        dialogDietaryRow.hidden = true;
      }
    }

    if (dialogOrderButton instanceof HTMLButtonElement) {
      const itemMax = basketStore
        ? getProductMax(product, basketStore.max)
        : 10;
      const alreadyAtMax =
        Boolean(basketStore) &&
        (basketStore?.getQty(product.name) ?? 0) >= itemMax;
      dialogOrderButton.textContent = alreadyAtMax
        ? `Max in basket (${itemMax})`
        : 'Add to basket';
      dialogOrderButton.setAttribute(
        'aria-label',
        alreadyAtMax
          ? `${product.name} is already at the basket limit`
          : `Add ${product.name} to basket`
      );
      dialogOrderButton.disabled = !basketStore || alreadyAtMax;
      dialogOrderButton.dataset.orderItem = product.name;
      dialogOrderButton.dataset.orderDay = day === ALL_BAKES ? '' : day;
    }

    dialog.showModal();
  };

  if (dialog instanceof HTMLDialogElement) {
    dialogClose?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      dialog.close();
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      lastDialogTrigger?.focus();
      lastDialogTrigger = null;
    });
    if (dialogOrderButton instanceof HTMLButtonElement) {
      dialogOrderButton.addEventListener('click', () => {
        const { orderItem, orderDay } = dialogOrderButton.dataset;
        if (!basketStore || !orderItem) return;

        const product = findBakeItem(orderItem);
        if (!product) return;
        const itemMax = getProductMax(product, basketStore.max);
        const wasEmpty = basketStore.size === 0;
        const preferredDay = orderDay || null;
        const result = basketStore.add(orderItem, 1, {
          source: 'menu',
          day: preferredDay,
        });

        if (!result.added) {
          dialogOrderButton.disabled = Boolean(result.alreadyAtMax);
          if (result.alreadyAtMax) {
            dialogOrderButton.textContent = `Max in basket (${itemMax})`;
          }
          return;
        }

        if (wasEmpty) {
          onFirstBasketAdd?.({ itemName: orderItem, day: preferredDay });
        }

        const count = basketStore.getTotalCount();
        onAnnounce?.(
          `Added 1 × ${orderItem} to basket. ${count} ${count === 1 ? 'item' : 'items'} in basket.`
        );
        dialog.close();
      });
    }
  }

  basketStore?.subscribe((meta) => {
    if (meta?.type === 'clear') {
      clearAddedFeedback();
    } else if (meta?.type === 'remove' && meta.itemName) {
      const timer = addedFeedback.get(meta.itemName);
      if (timer) {
        clearTimeout(timer);
        addedFeedback.delete(meta.itemName);
      }
    } else if (meta?.type === 'reconcile' && Array.isArray(meta.removed)) {
      meta.removed.forEach((name) => {
        const timer = addedFeedback.get(name);
        if (timer) {
          clearTimeout(timer);
          addedFeedback.delete(name);
        }
      });
    }
    syncAllCardControls();
  });

  elements.pills.addEventListener('change', (event) => {
    if (!(event.target instanceof Element)) return;
    const input = event.target.closest<HTMLInputElement>(
      'input[name="bake-day"]'
    );
    if (!input || !isSelectableDay(input.value)) return;

    customerChoseDay = true;
    const itemCount = showDay(input.value);

    if (elements.status) {
      elements.status.textContent = describeDay(
        selectedDay,
        today,
        itemCount,
        hasActiveFilters()
      );
    }

    showingDefaultNote = false;
    if (elements.noteMessage) {
      elements.noteMessage.textContent = '';
    }

    updateSpokenStatus();
  });

  allergenFilter?.addEventListener('change', (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) return;

    const allergen = availableAllergens.find(
      (candidate) => candidate === input.value
    );
    if (allergen) {
      if (input.checked) {
        excludedAllergens.add(allergen);
      } else {
        excludedAllergens.delete(allergen);
      }
    } else {
      const filter = MENU_FILTERS.find(
        (candidate) => candidate.id === input.value
      );
      if (!filter) return;

      if (input.checked) {
        selectedFilters.add(filter.id);
      } else {
        selectedFilters.delete(filter.id);
      }
    }

    syncFilterCount();
    const itemCount = showDay(selectedDay, { preservePending: true });
    if (elements.status) {
      elements.status.textContent = describeDay(
        selectedDay,
        today,
        itemCount,
        hasActiveFilters()
      );
    }
    updateSpokenStatus();
  });

  elements.products.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !(event.target instanceof Element)) return;
    const picker = event.target.closest<HTMLElement>('[data-basket-picker]');
    const itemName = picker?.dataset.basketPicker;
    if (!itemName) return;

    pendingSelections.delete(itemName);
    syncCardControl(itemName);
    elements.products
      .querySelector<HTMLElement>(
        `[data-basket-open="${CSS.escape(itemName)}"]`
      )
      ?.focus();
  });

  elements.products.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;

    const resetFilterBtn = event.target.closest<HTMLButtonElement>(
      '[data-reset-filter]'
    );
    if (resetFilterBtn) {
      excludedAllergens.clear();
      selectedFilters.clear();
      allergenFilter
        ?.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
        .forEach((input) => {
          input.checked = false;
        });
      syncFilterCount();
      const itemCount = showDay(selectedDay, { preservePending: true });
      allergenFilterTrigger?.focus();
      if (elements.status) {
        elements.status.textContent = describeDay(
          selectedDay,
          today,
          itemCount,
          hasActiveFilters()
        );
      }
      return;
    }

    const detailsButton = event.target.closest<HTMLElement>(
      '[data-product-details]'
    );
    if (detailsButton?.dataset.productDetails) {
      openProductDialog(
        detailsButton.dataset.productDetails,
        detailsButton.dataset.productDay ?? ALL_BAKES,
        detailsButton
      );
      return;
    }

    if (!basketStore) return;

    const openBtn = event.target.closest<HTMLElement>('[data-basket-open]');
    if (openBtn?.dataset.basketOpen) {
      const itemName = openBtn.dataset.basketOpen;
      const product = findBakeItem(itemName);
      if (!product) return;
      const itemMax = getProductMax(product, basketStore.max);
      const remaining = itemMax - basketStore.getQty(itemName);
      if (remaining <= 0) return;

      pendingSelections.set(itemName, 1);
      syncCardControl(itemName);
      elements.products
        .querySelector<HTMLElement>(
          `[data-picker-confirm="${CSS.escape(itemName)}"]`
        )
        ?.focus();
      return;
    }

    const incBtn = event.target.closest<HTMLElement>('[data-picker-inc]');
    if (incBtn?.dataset.pickerInc) {
      const itemName = incBtn.dataset.pickerInc;
      const product = findBakeItem(itemName);
      if (!product) return;
      const itemMax = getProductMax(product, basketStore.max);
      const remaining = itemMax - basketStore.getQty(itemName);
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.min(remaining, current + 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next >= remaining
          ? `[data-picker-confirm="${CSS.escape(itemName)}"]`
          : `[data-picker-inc="${CSS.escape(itemName)}"]`;
      elements.products.querySelector<HTMLElement>(targetSelector)?.focus();
      return;
    }

    const cancelBtn = event.target.closest<HTMLElement>('[data-picker-cancel]');
    if (cancelBtn?.dataset.pickerCancel) {
      const itemName = cancelBtn.dataset.pickerCancel;
      pendingSelections.delete(itemName);
      syncCardControl(itemName);
      elements.products
        .querySelector<HTMLElement>(
          `[data-basket-open="${CSS.escape(itemName)}"]`
        )
        ?.focus();
      return;
    }

    const decBtn = event.target.closest<HTMLElement>('[data-picker-dec]');
    if (decBtn?.dataset.pickerDec) {
      const itemName = decBtn.dataset.pickerDec;
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.max(1, current - 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next <= 1
          ? `[data-picker-cancel="${CSS.escape(itemName)}"]`
          : `[data-picker-dec="${CSS.escape(itemName)}"]`;
      elements.products.querySelector<HTMLElement>(targetSelector)?.focus();
      return;
    }

    const confirmBtn = event.target.closest<HTMLElement>(
      '[data-picker-confirm]'
    );
    if (confirmBtn?.dataset.pickerConfirm) {
      const itemName = confirmBtn.dataset.pickerConfirm;
      const product = findBakeItem(itemName);
      if (!product) return;
      const itemMax = getProductMax(product, basketStore.max);
      const remaining = Math.max(0, itemMax - basketStore.getQty(itemName));
      const qtyToAdd = Math.min(
        remaining,
        pendingSelections.get(itemName) ?? 1
      );
      pendingSelections.delete(itemName);
      if (qtyToAdd <= 0) {
        syncCardControl(itemName);
        return;
      }

      const wasEmpty = basketStore.size === 0;
      const preferredDay = confirmBtn.dataset.orderDay || null;

      const existingTimer = addedFeedback.get(itemName);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }
      const timerId = setTimeout(() => {
        addedFeedback.delete(itemName);
        const wasFocused =
          document.activeElement instanceof HTMLElement &&
          document.activeElement.dataset.basketAdded === itemName;
        syncCardControl(itemName);
        if (wasFocused) {
          elements.products
            .querySelector<HTMLElement>(
              `[data-basket-open="${CSS.escape(itemName)}"]`
            )
            ?.focus();
        }
      }, ADDED_FEEDBACK_MS);
      addedFeedback.set(itemName, timerId);

      basketStore.add(itemName, qtyToAdd, {
        source: 'menu',
        day: preferredDay,
      });

      if (wasEmpty) {
        onFirstBasketAdd?.({ itemName, day: preferredDay });
      }

      const count = basketStore.getTotalCount();
      onAnnounce?.(
        `Added ${qtyToAdd} × ${itemName} to basket. ${count} ${count === 1 ? 'item' : 'items'} in basket.`
      );

      elements.products
        .querySelector<HTMLElement>(
          `[data-basket-added="${CSS.escape(itemName)}"]`
        )
        ?.focus();
    }
  });

  window.addEventListener('pagehide', clearAddedFeedback);

  const refreshTimeState = (now: BakeryNow = getBakeryNow()) => {
    const nextToday = now.weekday;
    const nextTodayAvailable = Boolean(canOrderToday(now));
    const dayChanged = nextToday !== today;
    const availabilityChanged = nextTodayAvailable !== todayAvailable;

    today = nextToday;
    todayAvailable = nextTodayAvailable;

    if (dayChanged) {
      if (!customerChoseDay) {
        const nextDefault = getDefaultDay(now);
        selectedDay = nextDefault.day;
        showingDefaultNote = !nextDefault.isToday;
        if (elements.noteMessage) {
          elements.noteMessage.textContent = showingDefaultNote
            ? `Showing ${selectedDay}'s bakes`
            : '';
        }
      }
      renderPills();
    }

    if (dayChanged || availabilityChanged) {
      showDay(selectedDay);
    }

    updateSpokenStatus(now);
  };

  return { refreshTimeState };
}
