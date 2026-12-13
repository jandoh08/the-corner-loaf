import {
  type Allergen,
  type DietaryPreference,
  type BakeItem,
  type Weekday,
  ALL_BAKES,
  bakeDays,
  bakeItems,
  dietaryPreferences,
  getBakeDays,
  getBakeItemPrice,
} from './data.js';
import type { BasketStore } from './basket.js';
import type { BakeryTime } from './helpers.js';
import {
  createAccessiblePrice,
  createStepperIcon,
  findBakeItem,
  formatDayList,
  getBakeryNow,
  getDefaultDay,
  getItemsForDay,
  getNextBakeDay,
  getOpenStatusSentence,
  isBeforeClosingToday,
} from './helpers.js';

const ADDED_FEEDBACK_MS = 1200;

type MenuDay = Weekday | typeof ALL_BAKES;

interface BasketControlOptions {
  day: MenuDay;
  today: Weekday;
  todayAvailable: boolean;
  inBasketQty: number;
  pendingQty: number;
  justAdded: boolean;
  max: number;
}

interface ProductCardOptions {
  day: MenuDay;
  today: Weekday;
  todayAvailable: boolean;
  basketStore: BasketStore | null | undefined;
  pendingSelections: Map<string, number>;
  addedFeedback: Map<string, number>;
}

interface BakesElements {
  pills: HTMLElement;
  products: HTMLElement;
  label: HTMLElement | null;
  status: HTMLElement | null;
  noteMessage: HTMLElement | null;
  statusSpoken: HTMLElement | null;
}

function getAvailableAllergens(): Allergen[] {
  return Array.from(new Set(bakeItems.flatMap((item) => item.allergens)));
}

function createEmptyMenuItem(message: string): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'today-empty-item';

  const text = document.createElement('p');
  text.className = 'today-empty';
  text.textContent = message;
  item.appendChild(text);

  return item;
}

interface BasketSelection {
  itemName: string;
  day: string | null;
}

interface InitBakesOptions {
  basketStore?: BasketStore | null;
  onFirstBasketAdd?: (selection: BasketSelection) => void;
  onAnnounce?: (message: string) => void;
  canOrderToday?: (now: BakeryTime) => boolean;
}

interface BakesController {
  refreshTimeState(now?: BakeryTime): void;
}

function getProductMax(product: BakeItem, fallback: number): number {
  return product.preOrder.available
    ? Math.min(fallback, product.preOrder.maxQuantity)
    : fallback;
}

function getBasketProductQty(
  basketStore: BasketStore,
  product: BakeItem
): number {
  return product.pricing.kind === 'slice-and-loaf'
    ? basketStore.getQty(product.name, 'slice')
    : basketStore.getQty(product.name);
}

function createScheduleTag(product: BakeItem): HTMLSpanElement {
  const tag = document.createElement('span');
  tag.className = 'product-tag';
  const days = getBakeDays(product);

  if (days.length === bakeDays.length) {
    tag.textContent = 'Baked every day (Monday to Saturday)';
  } else if (days.length === 1) {
    tag.textContent = `${days[0]}s only`;
  } else {
    tag.textContent = `Baked: ${formatDayList(days)}`;
  }

  return tag;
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
  }: BasketControlOptions
): HTMLElement {
  const isAll = day === ALL_BAKES;
  const productDays = getBakeDays(product);
  const isOrderToday = isAll
    ? todayAvailable && today !== 'Sunday' && productDays.includes(today)
    : day === today && todayAvailable;
  const targetDay = isAll ? (isOrderToday ? today : '') : day;
  const productMax = getProductMax(product, max);
  const remaining = Math.max(0, productMax - inBasketQty);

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
    button.textContent = `Max in basket (${productMax})`;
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
  }: ProductCardOptions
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

  let price: HTMLElement;
  if (product.pricing.kind === 'slice-and-loaf') {
    const slice = getBakeItemPrice(product, 'slice');
    const loaf = getBakeItemPrice(product, 'loaf');
    price = document.createElement('span');
    price.className = 'product-price product-price--variants';
    price.textContent = `GH₵ ${slice.amount} slice · GH₵ ${loaf.amount} loaf`;
  } else {
    const { amount, unitLabel } = getBakeItemPrice(product);
    price = createAccessiblePrice(amount, {
      ...(unitLabel ? { unit: unitLabel } : {}),
      className: 'product-price',
    });
  }

  header.append(name, price);

  const description = document.createElement('p');
  description.className = 'product-description';
  description.textContent = product.description;

  const footer = document.createElement('div');
  footer.className = 'product-footer';

  if (day === ALL_BAKES) {
    footer.appendChild(createScheduleTag(product));
  }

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
      inBasketQty: basketStore ? getBasketProductQty(basketStore, product) : 0,
      pendingQty: pendingSelections.get(product.name) ?? 0,
      justAdded: addedFeedback.has(product.name),
      max: basketStore ? basketStore.max : 10,
    })
  );

  footer.appendChild(controlSlot);

  details.append(header, description, footer);
  card.append(image, details);
  item.appendChild(card);
  return item;
}

function createDayPill(
  day: MenuDay,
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

    text.append(marker);
  }

  label.append(input, text);
  return label;
}

function getDayItems(day: MenuDay): BakeItem[] {
  return day === ALL_BAKES ? bakeItems : getItemsForDay(day);
}

function renderDay(
  day: MenuDay,
  today: Weekday,
  todayAvailable: boolean,
  items: BakeItem[],
  elements: BakesElements,
  basketStore: BasketStore | null | undefined,
  pendingSelections: Map<string, number>,
  addedFeedback: Map<string, number>,
  excludedAllergens: ReadonlySet<Allergen>,
  selectedDietaryPreferences: ReadonlySet<DietaryPreference>
): number {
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
    const nextDay =
      day === ALL_BAKES || day === 'Sunday' ? null : getNextBakeDay(day);
    if (isAll) {
      elements.products.replaceChildren(
        createEmptyMenuItem('No bakes are scheduled this week.')
      );
    } else if (nextDay) {
      elements.products.replaceChildren(
        createEmptyMenuItem(
          `Nothing is scheduled for ${day}. The next bakes are on ${nextDay}.`
        )
      );
    } else {
      elements.products.replaceChildren(
        createEmptyMenuItem(`Nothing is scheduled for ${day}.`)
      );
    }

    return 0;
  }

  const visibleItems = items.filter(
    (product) =>
      !product.allergens.some((allergen) => excludedAllergens.has(allergen)) &&
      Array.from(selectedDietaryPreferences).every((preference) =>
        product.dietaryPreferences.includes(preference)
      )
  );

  if (visibleItems.length === 0) {
    elements.products.replaceChildren(
      createEmptyMenuItem(
        'No bakes match your selected filters. Adjust your filters to see more.'
      )
    );
    return 0;
  }

  elements.products.replaceChildren(
    ...visibleItems.map((product) =>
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

  return visibleItems.length;
}

function describeDay(
  day: MenuDay,
  today: Weekday,
  itemCount: number,
  hasFilters: boolean
): string {
  if (itemCount === 0) {
    return hasFilters
      ? `${day}: no bakes match your selected filters`
      : `${day}: nothing scheduled`;
  }

  const countStr = `${itemCount} ${itemCount === 1 ? 'bake' : 'bakes'}`;
  const label = day === ALL_BAKES ? 'All bakes' : day;

  return `${label}${day === today ? ' (today)' : ''}: ${countStr}${hasFilters ? ' after menu filters' : ''}`;
}

function updateTodayMarker(
  pills: HTMLElement,
  selectedDay: MenuDay,
  today: Weekday
): void {
  const marker = pills.querySelector<HTMLElement>('.day-pill-today');
  if (marker) marker.hidden = selectedDay === today;
}

export function initBakes({
  basketStore,
  onFirstBasketAdd,
  onAnnounce,
  canOrderToday = isBeforeClosingToday,
}: InitBakesOptions = {}): BakesController | null {
  const pills = document.getElementById('day-pills');
  const products = document.getElementById('today-products');
  if (!pills || !products) return null;

  const elements: BakesElements = {
    pills,
    products,
    label: document.getElementById('day-label'),
    status: document.getElementById('day-status'),
    noteMessage: document.getElementById('bakes-note-message'),
    statusSpoken: document.getElementById('bakes-note-spoken'),
  };

  const allergenFilter =
    document.querySelector<HTMLDetailsElement>('#allergen-filter');
  const allergenFilterCount = allergenFilter?.querySelector<HTMLElement>(
    '#allergen-filter-count'
  );
  const allergenFilterTrigger =
    allergenFilter?.querySelector<HTMLElement>('summary');
  const excludedAllergens = new Set<Allergen>();
  const selectedDietaryPreferences = new Set<DietaryPreference>();
  const availableAllergens = getAvailableAllergens();

  if (allergenFilter) {
    const options = allergenFilter.querySelector<HTMLElement>(
      '#allergen-filter-options'
    );
    if (options) {
      options.replaceChildren(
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
      allergenFilter.hidden = availableAllergens.length === 0;
    }

    const dietaryOptions = allergenFilter.querySelector<HTMLElement>(
      '#dietary-filter-options'
    );
    if (dietaryOptions) {
      dietaryOptions.replaceChildren(
        ...dietaryPreferences.map((preference) => {
          const label = document.createElement('label');
          label.className = 'dietary-filter-option';

          const input = document.createElement('input');
          input.type = 'checkbox';
          input.value = preference;
          input.dataset.dietaryPreference = preference;

          const text = document.createElement('span');
          text.textContent = preference;

          label.append(input, text);
          return label;
        })
      );
    }
  }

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

  document.getElementById('today-loading')?.remove();

  const initialNow = getBakeryNow();
  let today = initialNow.weekday;
  let todayAvailable = Boolean(canOrderToday(initialNow));
  const { day: startDay, isToday } = getDefaultDay(initialNow);
  let selectedDay: MenuDay = startDay;
  let showingDefaultNote = !isToday;
  const pendingSelections = new Map<string, number>();
  const addedFeedback = new Map<string, number>();

  const clearAddedFeedback = (): void => {
    addedFeedback.forEach((timerId) => clearTimeout(timerId));
    addedFeedback.clear();
  };

  const updateSpokenStatus = (now: BakeryTime = getBakeryNow()): void => {
    if (!elements.statusSpoken) return;
    const spoken = [getOpenStatusSentence(now)];
    if (showingDefaultNote) spoken.push(`Showing ${selectedDay}'s bakes.`);
    elements.statusSpoken.textContent = spoken.join(' ');
  };

  if (showingDefaultNote && elements.noteMessage) {
    elements.noteMessage.textContent = `Showing ${startDay}'s bakes`;
  }

  updateSpokenStatus(initialNow);

  const selectableDays: MenuDay[] = [...bakeDays, ALL_BAKES];

  const renderPills = (): void => {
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
    day: MenuDay,
    { preservePending = false }: { preservePending?: boolean } = {}
  ): number => {
    selectedDay = day;
    if (!preservePending) {
      pendingSelections.clear();
      clearAddedFeedback();
    }
    const items = getDayItems(day);

    const visibleItemCount = renderDay(
      day,
      today,
      todayAvailable,
      items,
      elements,
      basketStore,
      pendingSelections,
      addedFeedback,
      excludedAllergens,
      selectedDietaryPreferences
    );
    updateTodayMarker(elements.pills, day, today);

    return visibleItemCount;
  };

  const syncCardControl = (itemName: string): void => {
    if (!basketStore) return;
    const slot = elements.products.querySelector<HTMLElement>(
      `[data-action-slot="${CSS.escape(itemName)}"]`
    );
    const product = findBakeItem(itemName);
    if (!slot || !product) return;

    const inBasketQty = getBasketProductQty(basketStore, product);
    const productMax = getProductMax(product, basketStore.max);
    const remaining = Math.max(0, productMax - inBasketQty);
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
        max: basketStore.max,
      })
    );
  };

  const syncAllCardControls = (): void => {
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

  const dialog = document.querySelector<HTMLDialogElement>('#product-dialog');
  const dialogTitle = document.getElementById('product-dialog-title');
  const dialogClose = document.querySelector<HTMLButtonElement>(
    '#product-dialog-close'
  );
  const dialogImage = document.querySelector<HTMLImageElement>(
    '#product-dialog-image'
  );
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
  const dialogVariant = document.querySelector<HTMLFieldSetElement>(
    '#product-dialog-variant'
  );
  const dialogOrderButton = document.querySelector<HTMLButtonElement>(
    '#product-dialog-order'
  );
  let lastDialogTrigger: HTMLElement | null = null;

  const openProductDialog = (
    itemName: string | undefined,
    day: string | undefined,
    trigger: HTMLElement
  ): void => {
    const product = itemName ? findBakeItem(itemName) : null;
    const selectedDay = selectableDays.find((candidate) => candidate === day);
    if (
      !product ||
      !selectedDay ||
      !dialog ||
      !dialogTitle ||
      !dialogImage ||
      !dialogPrice ||
      !dialogDescription ||
      !dialogDays ||
      !dialogIngredients ||
      !dialogAllergens ||
      !dialogDietaryRow ||
      !dialogDietary ||
      !dialogOrderButton ||
      typeof dialog.showModal !== 'function'
    ) {
      return;
    }

    lastDialogTrigger = trigger;
    dialogTitle.textContent = product.name;
    dialogImage.src = product.image;
    dialogImage.alt = product.imageAlt;
    if (product.pricing.kind === 'slice-and-loaf') {
      const slice = getBakeItemPrice(product, 'slice');
      const loaf = getBakeItemPrice(product, 'loaf');
      if (dialogVariant) {
        dialogVariant.hidden = false;
        const sliceInput = dialogVariant.querySelector<HTMLInputElement>(
          'input[value="slice"]'
        );
        if (sliceInput) sliceInput.checked = true;
      }
      dialogPrice.replaceChildren(
        createAccessiblePrice(slice.amount, {
          unit: 'slice',
          className: 'product-price',
        }),
        document.createTextNode(' · '),
        createAccessiblePrice(loaf.amount, {
          unit: 'loaf',
          className: 'product-price',
        })
      );
    } else {
      if (dialogVariant) dialogVariant.hidden = true;
      const { amount, unitLabel } = getBakeItemPrice(product);
      dialogPrice.replaceChildren(
        createAccessiblePrice(amount, {
          ...(unitLabel ? { unit: unitLabel } : {}),
          className: 'product-price',
        })
      );
    }
    dialogDescription.textContent = product.description;
    const days = getBakeDays(product);
    dialogDays.textContent =
      days.length === bakeDays.length
        ? 'Monday to Saturday'
        : formatDayList(days);
    dialogIngredients.textContent = product.ingredients ?? 'Not listed';
    dialogAllergens.textContent = product.allergens?.length
      ? product.allergens.join(', ')
      : 'None listed';

    if (product.dietaryNote) {
      dialogDietary.textContent = product.dietaryNote;
      dialogDietaryRow.hidden = false;
    } else {
      dialogDietary.textContent = '';
      dialogDietaryRow.hidden = true;
    }

    const productMax = basketStore
      ? getProductMax(product, basketStore.max)
      : 10;
    const alreadyAtMax = Boolean(
      basketStore && getBasketProductQty(basketStore, product) >= productMax
    );
    dialogOrderButton.textContent =
      basketStore && alreadyAtMax
        ? `Max in basket (${productMax})`
        : 'Add to basket';
    dialogOrderButton.setAttribute(
      'aria-label',
      alreadyAtMax
        ? `${product.name} is already at the basket limit`
        : `Add ${product.name} to basket`
    );
    dialogOrderButton.disabled = !basketStore || alreadyAtMax;
    dialogOrderButton.dataset.orderItem = product.name;
    dialogOrderButton.dataset.orderDay =
      selectedDay === ALL_BAKES ? '' : selectedDay;

    dialog.showModal();
  };

  if (dialog) {
    dialogClose?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      lastDialogTrigger?.focus();
      lastDialogTrigger = null;
    });
    dialogOrderButton?.addEventListener('click', () => {
      const { orderItem, orderDay } = dialogOrderButton.dataset;
      if (!basketStore || !orderItem) return;

      const wasEmpty = basketStore.size === 0;
      const preferredDay = orderDay || null;
      const selectedVariant = dialogVariant?.querySelector<HTMLInputElement>(
        'input[name="product-variant"]:checked'
      )?.value;
      const orderedProduct = findBakeItem(orderItem);
      const variant =
        selectedVariant === 'loaf'
          ? 'loaf'
          : orderedProduct?.pricing.kind === 'slice-and-loaf'
            ? 'slice'
            : undefined;
      const result = basketStore.add(orderItem, 1, {
        source: 'menu',
        day: preferredDay,
        ...(variant ? { variant } : {}),
      });

      if (!result.added) {
        dialogOrderButton.disabled = result.alreadyAtMax;
        if (result.alreadyAtMax) {
          const orderedProduct = findBakeItem(orderItem);
          const max = orderedProduct
            ? getProductMax(orderedProduct, basketStore.max)
            : basketStore.max;
          dialogOrderButton.textContent = `Max in basket (${max})`;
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

  basketStore?.subscribe((meta) => {
    if (meta.type === 'clear') {
      clearAddedFeedback();
    } else if (meta.type === 'remove' && typeof meta.itemName === 'string') {
      if (addedFeedback.has(meta.itemName)) {
        clearTimeout(addedFeedback.get(meta.itemName));
        addedFeedback.delete(meta.itemName);
      }
    } else if (meta.type === 'reconcile' && Array.isArray(meta.removed)) {
      meta.removed.forEach((name: unknown) => {
        if (typeof name === 'string' && addedFeedback.has(name)) {
          clearTimeout(addedFeedback.get(name));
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
    if (!input) return;

    const day = selectableDays.find((candidate) => candidate === input.value);
    if (!day) return;
    const itemCount = showDay(day);

    if (elements.status) {
      elements.status.textContent = describeDay(
        selectedDay,
        today,
        itemCount,
        excludedAllergens.size > 0 || selectedDietaryPreferences.size > 0
      );
    }

    showingDefaultNote = false;
    if (elements.noteMessage) {
      elements.noteMessage.textContent = '';
    }

    updateSpokenStatus();
  });

  elements.products.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (!(event.target instanceof Element)) return;
    const picker = event.target.closest<HTMLElement>('[data-basket-picker]');
    if (!picker) return;

    const itemName = picker.dataset.basketPicker;
    if (!itemName) return;
    pendingSelections.delete(itemName);
    syncCardControl(itemName);
    elements.products
      .querySelector<HTMLButtonElement>(
        `[data-basket-open="${CSS.escape(itemName)}"]`
      )
      ?.focus();
  });

  elements.products.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const detailsButton = event.target.closest<HTMLButtonElement>(
      '[data-product-details]'
    );
    if (detailsButton) {
      openProductDialog(
        detailsButton.dataset.productDetails,
        detailsButton.dataset.productDay,
        detailsButton
      );
      return;
    }

    if (!basketStore) return;

    const openBtn =
      event.target.closest<HTMLButtonElement>('[data-basket-open]');
    if (openBtn) {
      const itemName = openBtn.dataset.basketOpen;
      if (!itemName) return;
      const product = findBakeItem(itemName);
      if (!product) return;
      const productMax = getProductMax(product, basketStore.max);
      const remaining = productMax - getBasketProductQty(basketStore, product);
      if (remaining <= 0) return;

      pendingSelections.set(itemName, 1);
      syncCardControl(itemName);
      elements.products
        .querySelector<HTMLButtonElement>(
          `[data-picker-confirm="${CSS.escape(itemName)}"]`
        )
        ?.focus();
      return;
    }

    const incBtn = event.target.closest<HTMLButtonElement>('[data-picker-inc]');
    if (incBtn) {
      const itemName = incBtn.dataset.pickerInc;
      if (!itemName) return;
      const product = findBakeItem(itemName);
      if (!product) return;
      const remaining =
        getProductMax(product, basketStore.max) -
        getBasketProductQty(basketStore, product);
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.min(remaining, current + 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next >= remaining
          ? `[data-picker-confirm="${CSS.escape(itemName)}"]`
          : `[data-picker-inc="${CSS.escape(itemName)}"]`;
      elements.products
        .querySelector<HTMLButtonElement>(targetSelector)
        ?.focus();
      return;
    }

    const cancelBtn = event.target.closest<HTMLButtonElement>(
      '[data-picker-cancel]'
    );
    if (cancelBtn) {
      const itemName = cancelBtn.dataset.pickerCancel;
      if (!itemName) return;
      pendingSelections.delete(itemName);
      syncCardControl(itemName);
      elements.products
        .querySelector<HTMLButtonElement>(
          `[data-basket-open="${CSS.escape(itemName)}"]`
        )
        ?.focus();
      return;
    }

    const decBtn = event.target.closest<HTMLButtonElement>('[data-picker-dec]');
    if (decBtn) {
      const itemName = decBtn.dataset.pickerDec;
      if (!itemName) return;
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.max(1, current - 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next <= 1
          ? `[data-picker-cancel="${CSS.escape(itemName)}"]`
          : `[data-picker-dec="${CSS.escape(itemName)}"]`;
      elements.products
        .querySelector<HTMLButtonElement>(targetSelector)
        ?.focus();
      return;
    }

    const confirmBtn = event.target.closest<HTMLButtonElement>(
      '[data-picker-confirm]'
    );
    if (confirmBtn) {
      const itemName = confirmBtn.dataset.pickerConfirm;
      if (!itemName) return;
      const product = findBakeItem(itemName);
      if (!product) return;
      const productMax = getProductMax(product, basketStore.max);
      const remaining = Math.max(
        0,
        productMax - getBasketProductQty(basketStore, product)
      );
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

      if (addedFeedback.has(itemName)) {
        clearTimeout(addedFeedback.get(itemName));
      }
      const timerId = setTimeout(() => {
        addedFeedback.delete(itemName);
        const wasFocused =
          document.activeElement instanceof HTMLElement &&
          document.activeElement.dataset.basketAdded === itemName;
        syncCardControl(itemName);
        if (wasFocused) {
          elements.products
            .querySelector<HTMLButtonElement>(
              `[data-basket-open="${CSS.escape(itemName)}"]`
            )
            ?.focus();
        }
      }, ADDED_FEEDBACK_MS);
      addedFeedback.set(itemName, timerId);

      basketStore.add(itemName, qtyToAdd, {
        source: 'menu',
        day: preferredDay,
        ...(findBakeItem(itemName)?.pricing.kind === 'slice-and-loaf'
          ? { variant: 'slice' }
          : {}),
      });

      if (wasEmpty) {
        onFirstBasketAdd?.({ itemName, day: preferredDay });
      }

      const count = basketStore.getTotalCount();
      onAnnounce?.(
        `Added ${qtyToAdd} × ${itemName} to basket. ${count} ${count === 1 ? 'item' : 'items'} in basket.`
      );

      elements.products
        .querySelector<HTMLButtonElement>(
          `[data-basket-added="${CSS.escape(itemName)}"]`
        )
        ?.focus();
    }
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
      const preference = dietaryPreferences.find(
        (candidate) => candidate === input.value
      );
      if (!preference) return;

      if (input.checked) {
        selectedDietaryPreferences.add(preference);
      } else {
        selectedDietaryPreferences.delete(preference);
      }
    }

    const activeFilterCount =
      excludedAllergens.size + selectedDietaryPreferences.size;
    if (allergenFilterCount) {
      allergenFilterCount.textContent = String(activeFilterCount);
      allergenFilterCount.hidden = activeFilterCount === 0;
    }

    const itemCount = showDay(selectedDay, { preservePending: true });
    if (elements.status) {
      elements.status.textContent = describeDay(
        selectedDay,
        today,
        itemCount,
        excludedAllergens.size > 0 || selectedDietaryPreferences.size > 0
      );
    }
  });

  window.addEventListener('pagehide', clearAddedFeedback);

  const refreshTimeState = (now: BakeryTime = getBakeryNow()): void => {
    const nextToday = now.weekday;
    const nextTodayAvailable = Boolean(canOrderToday(now));
    const dayChanged = nextToday !== today;
    const availabilityChanged = nextTodayAvailable !== todayAvailable;

    today = nextToday;
    todayAvailable = nextTodayAvailable;

    if (dayChanged) {
      renderPills();
    }

    if (dayChanged || availabilityChanged) {
      showDay(selectedDay);
    }

    updateSpokenStatus(now);
  };

  return { refreshTimeState };
}
