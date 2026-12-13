import { createBasketStore } from './basket.js';
import {
  type BakeDay,
  type BakeItem,
  type BakeVariant,
  type Weekday,
  bakeDays,
  getBakeDays,
  getBakeItemPrice,
  openingHours,
  PHONE_DISPLAY,
  weekdays,
} from './data.js';
import type { BasketStore } from './basket.js';
import type { BakeryTime } from './helpers.js';
import {
  buildWhatsAppUrl,
  createAccessiblePrice,
  createWhatsAppLink,
  findBakeItem,
  formatCurrency,
  formatDayList,
  formatSlotTime,
  getAvailableToday,
  getBakeryNow,
  getPreOrderItemsForDay,
  isBeforeClosingToday,
  validateCustomerName,
} from './helpers.js';

const PICKUP_ADDRESS = '17 Boundary Road, East Legon';
const SLOT_LENGTH = 0.5;
const SUBMIT_COOLDOWN_MS = 1000;

interface SelectOption {
  value: string;
  label: string;
}

interface DayOption {
  value: BakeDay;
  label: string;
}

interface UpdateOptions {
  reconcile?: boolean;
}

type QuantityCheck =
  | { valid: true; value: number; reason: '' }
  | { valid: false; value: number; reason: 'range' | 'max' };

interface OrderFormOptions {
  basketStore?: BasketStore | null;
  onEditBasket?: (triggerEl: HTMLElement) => void;
}

interface AvailabilityRefresh {
  switchedToPreorder: boolean;
}

interface OrderController {
  canOrderToday(now?: BakeryTime): boolean;
  refreshAvailability(now?: BakeryTime): AvailabilityRefresh;
  applyPreferredDay(selection?: {
    itemName?: string;
    day?: string | null;
  }): void;
  proceedFromBasket(): void;
}

function isBakeDay(value: string): value is BakeDay {
  return bakeDays.some((day) => day === value);
}

function isWeekday(value: string): value is Weekday {
  return weekdays.some((day) => day === value);
}

function populateSelect(
  select: HTMLSelectElement,
  placeholder: string,
  options: SelectOption[]
): void {
  select.replaceChildren(new Option(placeholder, ''));
  options.forEach(({ value, label }) => {
    select.append(new Option(label, value));
  });
}

function spokenPrice(product: BakeItem): string {
  const variant =
    product.pricing.kind === 'slice-and-loaf' ? 'slice' : undefined;
  const { amount, unitLabel } = getBakeItemPrice(product, variant);
  return `${amount} cedis${unitLabel ? ` per ${unitLabel}` : ''}`;
}

function toOption(product: BakeItem): SelectOption {
  return {
    value: product.name,
    label: `${product.name} (${spokenPrice(product)})`,
  };
}

function getTimeSlots(day: Weekday, after = 0): SelectOption[] {
  const hours = openingHours[day];
  if (!hours) return [];

  const slots: SelectOption[] = [];

  for (
    let time = hours.open;
    time <= hours.close - SLOT_LENGTH;
    time += SLOT_LENGTH
  ) {
    if (time > after) {
      const formatted = formatSlotTime(time);
      slots.push({ value: formatted, label: formatted });
    }
  }

  return slots;
}

function getUpcomingDays(
  weekday: Weekday,
  includeNextSameDay = false,
  minNoticeDays = 1
): DayOption[] {
  const todayIndex = weekdays.indexOf(weekday);
  const maxOffset = includeNextSameDay ? 7 : 6;
  const days: DayOption[] = [];

  for (let offset = minNoticeDays; offset <= maxOffset; offset += 1) {
    const day = weekdays[(todayIndex + offset) % weekdays.length];
    if (!day || day === 'Sunday') continue;

    if (openingHours[day]) {
      let label: string = day;
      if (offset === 1) {
        label = `Tomorrow (${day})`;
      } else if (offset === 7) {
        label = `Next ${day}`;
      }

      days.push({ value: day, label });
    }
  }

  return days;
}

function hasTodayAvailability(now: BakeryTime): boolean {
  return (
    isBeforeClosingToday(now) && getTimeSlots(now.weekday, now.time).length > 0
  );
}

export function initOrderForm({
  basketStore,
  onEditBasket,
}: OrderFormOptions = {}): OrderController | null {
  const form = document.querySelector<HTMLFormElement>('#order-form');
  if (!form) return null;

  const itemSelect =
    document.querySelector<HTMLSelectElement>('#order-item-select');
  const daySelect = document.querySelector<HTMLSelectElement>('#order-day');
  const dayField = document.getElementById('order-day-field');
  const timeSelect = document.querySelector<HTMLSelectElement>('#order-time');
  const quantity = document.querySelector<HTMLInputElement>('#order-quantity');
  const nameInput = document.querySelector<HTMLInputElement>('#order-name');
  const help = document.getElementById('order-form-help');
  const status = document.getElementById('order-status');
  const todayRadio = form.querySelector<HTMLInputElement>(
    'input[value="today-order"]'
  );
  const preorderRadio = form.querySelector<HTMLInputElement>(
    'input[value="pre-order"]'
  );

  if (
    !itemSelect ||
    !daySelect ||
    !dayField ||
    !timeSelect ||
    !quantity ||
    !nameInput ||
    !help ||
    !status ||
    !todayRadio ||
    !preorderRadio
  ) {
    return null;
  }

  const orderSection = document.getElementById('order-section');
  const addMoreSection =
    document.querySelector<HTMLDetailsElement>('#order-add-more');
  const addMoreSummary = document.getElementById('order-add-more-summary');
  const addItemButton =
    document.querySelector<HTMLButtonElement>('#order-add-item');
  const scheduleNotice = document.getElementById('order-schedule-notice');
  const summary = document.getElementById('order-summary');
  const summaryBody = document.getElementById('order-summary-body');
  const summaryTotal = document.getElementById('order-summary-total');
  const submitButton = form.querySelector<HTMLButtonElement>(
    'button[type="submit"]'
  );

  // Fall back to default bounds if min/max attributes are omitted in markup
  const min = Number(quantity.min) || 1;
  const max = Number(quantity.max) || 10;

  const basket = basketStore ?? createBasketStore({ min, max });
  let currentWeekday: Weekday | '' = '';
  let todayAvailable = true;
  let isSubmitting = false;
  let cooldownId: number | null = null;
  let hasSubmittedStatus = false;

  const validatedFields: HTMLElement[] = [
    nameInput,
    daySelect,
    timeSelect,
    itemSelect,
    quantity,
  ];

  const isTodayOrder = (): boolean => todayRadio.checked;

  const clearSubmittedStatus = (): void => {
    if (!hasSubmittedStatus) return;
    hasSubmittedStatus = false;
    status.replaceChildren();
  };

  const clearScheduleNotice = (): void => {
    if (!scheduleNotice) return;
    scheduleNotice.hidden = true;
    scheduleNotice.textContent = '';
  };

  const showScheduleNotice = (message: string): void => {
    if (!scheduleNotice) return;
    scheduleNotice.textContent = message;
    scheduleNotice.hidden = false;
  };

  const clearFieldError = (field: HTMLElement): void => {
    if (!field.hasAttribute('aria-invalid')) return;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');

    const hasRemainingInvalid = validatedFields.some((control) =>
      control.hasAttribute('aria-invalid')
    );

    if (!hasRemainingInvalid && status.classList.contains('is-error')) {
      status.textContent = '';
      status.classList.remove('is-error');
    }
  };

  const clearAllErrors = (): void => {
    validatedFields.forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    });

    if (status.classList.contains('is-error')) {
      status.textContent = '';
      status.classList.remove('is-error');
    }
  };

  const showOrderError = (field: HTMLElement, message: string): void => {
    hasSubmittedStatus = false;
    if (addMoreSection && (field === itemSelect || field === quantity)) {
      addMoreSection.open = true;
    }
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'order-status');
    status.classList.add('is-error');
    status.textContent = message;
    field.focus();
  };

  const syncAddMoreToggle = ({
    collapseIfPopulated = false,
  }: { collapseIfPopulated?: boolean } = {}): void => {
    const hasItems = basket.size > 0;
    itemSelect.required = !hasItems;

    if (addMoreSummary) {
      addMoreSummary.textContent = hasItems
        ? 'Add another item'
        : 'Add an item';
    }

    if (!addMoreSection) return;
    if (!hasItems) {
      addMoreSection.open = true;
    } else if (collapseIfPopulated) {
      addMoreSection.open = false;
      itemSelect.value = '';
      quantity.value = String(min);
    }
  };

  const showOrderStatus = (message: string): void => {
    hasSubmittedStatus = false;
    status.classList.remove('is-error');
    status.textContent = message;
  };

  const getSelectedProduct = (): BakeItem | null =>
    findBakeItem(itemSelect.value);

  const getEffectiveMax = (): number => {
    const product = getSelectedProduct();
    if (!product) return max;
    return product.preOrder.available
      ? Math.min(max, product.preOrder.maxQuantity)
      : max;
  };

  const getEffectiveMinNotice = (): 1 | 2 | 3 => {
    const selectedProduct = getSelectedProduct();
    if (selectedProduct?.preOrder.available) {
      return selectedProduct.preOrder.minNoticeDays;
    }

    const basketNotices = basket
      .getEntries()
      .map(({ product }) =>
        product.preOrder.available ? product.preOrder.minNoticeDays : 1
      );
    return basketNotices.length > 0
      ? (Math.max(...basketNotices) as 1 | 2 | 3)
      : 1;
  };

  const parseQuantity = (): QuantityCheck => {
    if (quantity.validity?.badInput) {
      return { valid: false, value: NaN, reason: 'range' };
    }

    const raw = quantity.value.trim();
    const parsed = Number(raw);

    if (raw === '' || !Number.isInteger(parsed) || parsed < min) {
      return { valid: false, value: parsed, reason: 'range' };
    }

    const effectiveMax = getEffectiveMax();
    if (parsed > effectiveMax) {
      return { valid: false, value: parsed, reason: 'max' };
    }

    return { valid: true, value: parsed, reason: '' };
  };

  const getAllowedItemsForActiveDay = (
    now: BakeryTime
  ): { items: BakeItem[]; dayLabel: string } | null => {
    if (isTodayOrder()) {
      return {
        items: getAvailableToday(now),
        dayLabel: 'today',
      };
    }

    if (isBakeDay(daySelect.value)) {
      return {
        items: getPreOrderItemsForDay(daySelect.value),
        dayLabel: `on ${daySelect.value}`,
      };
    }

    return null;
  };

  const createSummaryRow = (
    product: BakeItem,
    qty: number,
    variant?: 'slice' | 'loaf'
  ): HTMLLIElement => {
    const row = document.createElement('li');
    row.className = 'order-basket-item';
    row.dataset.basketItem = product.name;

    const label = document.createElement('span');
    label.className = 'order-basket-item-name';
    label.textContent = variant
      ? `${qty} × ${product.name} (${variant})`
      : `${qty} × ${product.name}`;

    const { amount } = getBakeItemPrice(product, variant);
    const subtotalEl = createAccessiblePrice(amount * qty, {
      className: 'order-basket-subtotal',
    });

    row.append(label, subtotalEl);
    return row;
  };

  const updateOrderSummary = (): void => {
    if (!summary || !summaryBody || !summaryTotal) return;

    const entries = basket.getEntries();
    if (entries.length > 0) {
      summary.hidden = false;

      const totalUnits = basket.getTotalCount();
      const totalPrice = basket.getTotalPrice();
      const list = document.createElement('ul');
      list.className = 'order-basket-list';

      entries.forEach(({ product, qty, variant }) => {
        list.appendChild(createSummaryRow(product, qty, variant));
      });

      const headerRow = document.createElement('div');
      headerRow.className = 'order-basket-header';

      const heading = document.createElement('p');
      heading.className = 'order-basket-heading';
      heading.textContent = `Order summary (${totalUnits} ${totalUnits === 1 ? 'item' : 'items'})`;
      headerRow.appendChild(heading);

      if (typeof onEditBasket === 'function') {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'order-basket-edit';
        editBtn.dataset.editBasket = 'true';
        editBtn.textContent = 'Edit basket';
        headerRow.appendChild(editBtn);
      }

      summaryBody.replaceChildren(headerRow, list);

      const totalLabel = document.createElement('span');
      totalLabel.textContent = 'Total';
      summaryTotal.replaceChildren(
        totalLabel,
        createAccessiblePrice(totalPrice, { className: 'order-summary-amount' })
      );
      return;
    }

    const product = getSelectedProduct();
    if (!product) {
      summary.hidden = true;
      summaryBody.replaceChildren();
      summaryTotal.replaceChildren();
      return;
    }

    summary.hidden = false;

    const quantityCheck = parseQuantity();
    const detail = document.createElement('p');
    detail.className = 'order-summary-detail';
    const { amount, unitLabel } = getBakeItemPrice(product);

    if (!quantityCheck.valid) {
      detail.replaceChildren(
        `${product.name} (`,
        createAccessiblePrice(amount, unitLabel ? { unit: unitLabel } : {}),
        ')'
      );
      summaryBody.replaceChildren(detail);
      summaryTotal.textContent = `Enter a quantity between ${min} and ${getEffectiveMax()} to see total.`;
      return;
    }

    const total = amount * quantityCheck.value;
    detail.replaceChildren(
      `${quantityCheck.value} × ${product.name} (`,
      createAccessiblePrice(amount, unitLabel ? { unit: unitLabel } : {}),
      ')'
    );
    summaryBody.replaceChildren(detail);

    const totalLabel = document.createElement('span');
    totalLabel.textContent = 'Total';
    summaryTotal.replaceChildren(
      totalLabel,
      createAccessiblePrice(total, { className: 'order-summary-amount' })
    );
  };

  const reconcileBasketForCurrentDay = (
    now: BakeryTime = getBakeryNow()
  ): string[] => {
    if (basket.size === 0) return [];

    const allowed = getAllowedItemsForActiveDay(now);
    if (!allowed) return [];

    const removed = basket.reconcileAllowed(
      allowed.items.map((product) => product.name),
      { source: 'order-reconcile' }
    );

    if (removed.length > 0) {
      showScheduleNotice(
        `Removed ${formatDayList(removed)} — not baked ${allowed.dayLabel}.`
      );
    } else {
      clearScheduleNotice();
    }

    return removed;
  };

  const refill = (
    select: HTMLSelectElement,
    placeholder: string,
    options: SelectOption[]
  ): void => {
    const sameOptions =
      select.options.length === options.length + 1 &&
      select.options[0]?.textContent === placeholder &&
      options.every(
        (option, index) =>
          select.options[index + 1]?.value === option.value &&
          select.options[index + 1]?.textContent === option.label
      );

    if (sameOptions) {
      select.disabled = options.length === 0;
      return;
    }

    const previous = select.value;

    populateSelect(select, placeholder, options);
    select.disabled = options.length === 0;

    if (options.some((option) => option.value === previous)) {
      select.value = previous;
    }
  };

  const updateHelpText = (): void => {
    if (isTodayOrder()) {
      help.textContent = "Today's order: showing only what is baked today.";
    } else {
      help.textContent = todayAvailable
        ? 'Pre-order: pick the day you will collect, then choose from what is baked that day.'
        : "Today's pick-up times are closed. Pick the day you will collect, then choose from what is baked that day.";
    }
  };

  const updateItems = (
    now: BakeryTime | undefined,
    { reconcile = true }: UpdateOptions = {}
  ): void => {
    let products: BakeItem[] = [];
    let placeholder = 'Select an item';

    if (isTodayOrder()) {
      products = getAvailableToday(now);
    } else if (isBakeDay(daySelect.value)) {
      products = getPreOrderItemsForDay(daySelect.value);
    } else {
      placeholder = 'Choose a collection day';
    }

    refill(itemSelect, placeholder, products.map(toOption));
    if (addItemButton) {
      addItemButton.disabled = itemSelect.disabled;
    }
    if (reconcile) {
      reconcileBasketForCurrentDay(now);
    }
    updateOrderSummary();
  };

  const updateTimes = (now: BakeryTime | undefined): void => {
    let slots: SelectOption[] = [];
    let placeholder = 'Select a time';

    if (isTodayOrder()) {
      const currentNow = now ?? getBakeryNow();
      slots = getTimeSlots(currentNow.weekday, currentNow.time);
    } else if (isWeekday(daySelect.value)) {
      slots = getTimeSlots(daySelect.value);
    } else {
      placeholder = 'Choose a collection day';
    }

    refill(timeSelect, placeholder, slots);
  };

  const updateChoices = (
    now: BakeryTime | undefined,
    options: UpdateOptions = {}
  ): void => {
    updateItems(now, options);
    updateTimes(now);
  };

  const updateType = (
    now: BakeryTime | undefined,
    options: UpdateOptions = {}
  ): void => {
    const today = isTodayOrder();

    dayField.hidden = today;
    daySelect.required = !today;
    if (today) {
      clearFieldError(daySelect);
    }

    updateHelpText();
    updateChoices(now, options);
  };

  const setDefaults = (now: BakeryTime = getBakeryNow()): void => {
    currentWeekday = now.weekday;
    todayAvailable = hasTodayAvailability(now);
    todayRadio.disabled = !todayAvailable;
    (todayAvailable ? todayRadio : preorderRadio).checked = true;
    refill(
      daySelect,
      'Select a day',
      getUpcomingDays(now.weekday, !todayAvailable, getEffectiveMinNotice())
    );
    updateType(now, { reconcile: false });
    syncAddMoreToggle({ collapseIfPopulated: true });
  };

  const refreshAvailability = (
    now: BakeryTime = getBakeryNow()
  ): AvailabilityRefresh => {
    const nextTodayAvailable = hasTodayAvailability(now);
    const dayChanged = now.weekday !== currentWeekday;
    const availabilityChanged = nextTodayAvailable !== todayAvailable;

    currentWeekday = now.weekday;
    todayAvailable = nextTodayAvailable;
    todayRadio.disabled = !todayAvailable;

    if (dayChanged || availabilityChanged) {
      refill(
        daySelect,
        'Select a day',
        getUpcomingDays(now.weekday, !todayAvailable, getEffectiveMinNotice())
      );
    }

    if (!todayAvailable && isTodayOrder()) {
      preorderRadio.checked = true;
      updateType(now, { reconcile: true });
      return { switchedToPreorder: true };
    }

    if (availabilityChanged) {
      updateHelpText();
    }

    if (isTodayOrder()) {
      if (dayChanged) {
        updateItems(now, { reconcile: true });
      }
      updateTimes(now);
    } else if (dayChanged) {
      updateChoices(now, { reconcile: true });
    }

    return { switchedToPreorder: false };
  };

  const clampQuantityValue = (rawValue: string | number): number => {
    const value = Math.trunc(Number(rawValue));
    if (!Number.isFinite(value) || value < min) return min;
    return Math.min(getEffectiveMax(), value);
  };

  const applyClampedQuantity = (rawValue: string | number): void => {
    quantity.value = String(clampQuantityValue(rawValue));
    clearFieldError(quantity);
    updateOrderSummary();
  };

  const releaseCooldown = (): void => {
    if (cooldownId !== null) {
      clearTimeout(cooldownId);
      cooldownId = null;
    }
    isSubmitting = false;
    submitButton?.removeAttribute('aria-disabled');
  };

  const startCooldown = (): void => {
    releaseCooldown();
    isSubmitting = true;
    submitButton?.setAttribute('aria-disabled', 'true');
    cooldownId = setTimeout(releaseCooldown, SUBMIT_COOLDOWN_MS);
  };

  const getAvailableDayOptionValues = (): BakeDay[] =>
    Array.from(daySelect.options)
      .map((option) => option.value)
      .filter(isBakeDay);

  // Quietly pre-configure the order form day when the user adds their first item from the menu.
  const applyPreferredDay = ({
    itemName,
    day,
  }: { itemName?: string; day?: string | null } = {}): void => {
    if (!itemName) return;
    const product = findBakeItem(itemName);
    if (!product) return;

    const now = getBakeryNow();
    refreshAvailability(now);
    clearScheduleNotice();

    const useToday =
      todayAvailable &&
      now.weekday !== 'Sunday' &&
      getBakeDays(product).includes(now.weekday) &&
      (!day || day === now.weekday);

    if (useToday) {
      todayRadio.checked = true;
      updateType(now, { reconcile: false });
      return;
    }

    preorderRadio.checked = true;
    updateType(now, { reconcile: false });

    const upcoming = getAvailableDayOptionValues();
    const productDays = getBakeDays(product);
    const preferredDay = day && isBakeDay(day) ? day : null;
    const targetDay =
      preferredDay &&
      upcoming.includes(preferredDay) &&
      productDays.includes(preferredDay)
        ? preferredDay
        : upcoming.find((candidate) => productDays.includes(candidate));

    if (targetDay) {
      daySelect.value = targetDay;
      updateChoices(now, { reconcile: false });
    }
  };

  const syncOrderDayToBasket = (
    now: BakeryTime = getBakeryNow()
  ): { conflict: boolean } => {
    const entries = basket.getEntries();
    if (entries.length === 0) {
      clearScheduleNotice();
      return { conflict: false };
    }

    const currentAllowed = getAllowedItemsForActiveDay(now);
    const currentAllowedSet = new Set(
      (currentAllowed?.items ?? []).map((product) => product.name)
    );
    const currentDayFitsAll =
      Boolean(currentAllowed) &&
      entries.every(({ product }) => currentAllowedSet.has(product.name));

    if (currentDayFitsAll) {
      clearScheduleNotice();
      return { conflict: false };
    }

    const commonDays = basket.getCommonBakeDays();
    const upcoming = getAvailableDayOptionValues();

    if (
      todayAvailable &&
      now.weekday !== 'Sunday' &&
      commonDays.includes(now.weekday)
    ) {
      todayRadio.checked = true;
      updateType(now, { reconcile: false });
      showScheduleNotice(
        "Switched to Today's order so all items in your basket can be collected today."
      );
      return { conflict: false };
    }

    const matchingUpcoming = upcoming.find((candidate) =>
      commonDays.includes(candidate)
    );
    if (matchingUpcoming) {
      preorderRadio.checked = true;
      updateType(now, { reconcile: false });
      daySelect.value = matchingUpcoming;
      updateChoices(now, { reconcile: false });
      const dayOptionLabel =
        daySelect.selectedOptions[0]?.textContent || matchingUpcoming;
      showScheduleNotice(
        `Switched to Pre-order for ${dayOptionLabel} so all items in your basket can be collected together.`
      );
      return { conflict: false };
    }

    // No single day bakes every item together — warn clearly without silently dropping items while browsing.
    const unavailableHere = currentAllowed
      ? entries
          .filter(({ product }) => !currentAllowedSet.has(product.name))
          .map(({ product }) => product.name)
      : [];

    if (unavailableHere.length > 0) {
      showScheduleNotice(
        `${formatDayList(unavailableHere)} ${unavailableHere.length === 1 ? 'is' : 'are'} not baked ${currentAllowed?.dayLabel ?? 'on this day'}. Switch collection day or edit your basket before ordering.`
      );
    } else {
      showScheduleNotice(
        'Your basket has items baked on different days. Edit your basket or pick a collection day to keep only items baked that day.'
      );
    }

    return { conflict: true };
  };

  // Called when clicking "Proceed to order" in the basket drawer.
  const proceedFromBasket = (): void => {
    const now = getBakeryNow();
    refreshAvailability(now);
    clearSubmittedStatus();
    clearAllErrors();

    syncOrderDayToBasket(now);

    if (orderSection) {
      const prefersReducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)'
      ).matches;
      orderSection.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }

    const focusTarget = !nameInput.value.trim()
      ? nameInput
      : !isTodayOrder() && !daySelect.value
        ? daySelect
        : !timeSelect.value
          ? timeSelect
          : submitButton || itemSelect;

    focusTarget.focus({ preventScroll: true });
    syncAddMoreToggle({ collapseIfPopulated: true });
  };

  setDefaults();

  if (basket.size > 0) {
    syncOrderDayToBasket();
  }

  basket.subscribe((meta) => {
    updateOrderSummary();
    if (meta?.source === 'menu' || meta?.source === 'drawer') {
      syncOrderDayToBasket();
    } else if (basket.size === 0) {
      clearScheduleNotice();
    }
    syncAddMoreToggle({
      collapseIfPopulated:
        meta?.source === 'menu' || meta?.source === 'order-form',
    });
  });

  todayRadio.addEventListener('change', () => {
    clearSubmittedStatus();
    clearAllErrors();
    updateType(getBakeryNow(), { reconcile: true });
  });

  preorderRadio.addEventListener('change', () => {
    clearSubmittedStatus();
    clearAllErrors();
    updateType(getBakeryNow(), { reconcile: true });
  });

  daySelect.addEventListener('change', () => {
    clearSubmittedStatus();
    clearFieldError(daySelect);
    clearFieldError(timeSelect);
    clearFieldError(itemSelect);
    updateChoices(undefined, { reconcile: true });
  });

  timeSelect.addEventListener('change', () => {
    clearSubmittedStatus();
    if (timeSelect.value) clearFieldError(timeSelect);
  });

  itemSelect.addEventListener('change', () => {
    clearSubmittedStatus();
    if (itemSelect.value) clearFieldError(itemSelect);
    updateOrderSummary();
  });

  nameInput.addEventListener('input', () => {
    if (nameInput.value.trim()) clearSubmittedStatus();
    if (validateCustomerName(nameInput.value).valid) {
      clearFieldError(nameInput);
    }
  });

  quantity.addEventListener('input', () => {
    clearSubmittedStatus();
    if (parseQuantity().valid) {
      clearFieldError(quantity);
    }
    updateOrderSummary();
  });

  quantity.addEventListener('change', () => {
    const quantityCheck = parseQuantity();
    if (quantityCheck.valid) {
      applyClampedQuantity(quantityCheck.value);
    } else {
      updateOrderSummary();
    }
  });

  quantity.addEventListener('keydown', (event) => {
    if (['-', '+', '.', ',', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  });

  addItemButton?.addEventListener('click', () => {
    clearSubmittedStatus();
    clearScheduleNotice();

    const selectedProduct = getSelectedProduct();
    if (!itemSelect.value || !selectedProduct) {
      showOrderError(itemSelect, 'Please select an item to add.');
      return;
    }

    const quantityCheck = parseQuantity();
    if (!quantityCheck.valid) {
      const effectiveMax = getEffectiveMax();
      const quantityError =
        quantityCheck.reason === 'max'
          ? `The most you can order here is ${effectiveMax} per order. For more, send us a message.`
          : `Please enter a whole number between ${min} and ${effectiveMax}.`;
      showOrderError(quantity, quantityError);
      return;
    }

    const result = basket.add(selectedProduct.name, quantityCheck.value, {
      source: 'order-form',
      ...(selectedProduct.pricing.kind === 'slice-and-loaf'
        ? { variant: 'slice' }
        : {}),
    });
    clearFieldError(itemSelect);
    clearFieldError(quantity);
    itemSelect.value = '';
    quantity.value = String(min);
    updateOrderSummary();

    if (result.alreadyAtMax) {
      showOrderStatus(
        `${selectedProduct.name} is already at the maximum of ${getEffectiveMax()} per order.`
      );
    } else if (result.capped) {
      showOrderStatus(
        `Updated ${selectedProduct.name} to the maximum of ${getEffectiveMax()} per order.`
      );
    } else if (result.incremented) {
      showOrderStatus(
        `Updated ${selectedProduct.name} quantity to ${result.qty}.`
      );
    } else {
      showOrderStatus(
        `Added ${result.qty} × ${selectedProduct.name} to your basket.`
      );
    }
  });

  summary?.addEventListener('click', (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const editBtn = event.target.closest<HTMLElement>('[data-edit-basket]');
    if (!editBtn) return;

    onEditBasket?.(editBtn);
  });

  form.addEventListener('click', (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('[data-step]');
    if (!button) return;

    clearSubmittedStatus();
    const current = Number(quantity.value);
    const base =
      Number.isFinite(current) && quantity.value.trim() !== '' ? current : min;
    applyClampedQuantity(base + Number(button.dataset.step));
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const now = getBakeryNow();
    const previousTime = timeSelect.value;
    const { switchedToPreorder } = refreshAvailability(now);

    validatedFields.forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    });

    if (switchedToPreorder) {
      showOrderError(
        daySelect,
        "Today's pick-up times have closed. Please choose a collection day for a pre-order."
      );
      return;
    }

    const nameCheck = validateCustomerName(nameInput.value);
    if (!nameCheck.valid) {
      showOrderError(nameInput, nameCheck.error);
      return;
    }

    const today = isTodayOrder();
    const validUpcomingDays = getUpcomingDays(
      now.weekday,
      !todayAvailable,
      getEffectiveMinNotice()
    );
    const hasValidPreorderDay = validUpcomingDays.some(
      (option) => option.value === daySelect.value
    );

    if (!today && (!daySelect.value || !hasValidPreorderDay)) {
      if (daySelect.value && !hasValidPreorderDay) {
        refill(daySelect, 'Select a day', validUpcomingDays);
        updateChoices(now, { reconcile: false });
      }
      showOrderError(daySelect, 'Please select a valid collection day.');
      return;
    }

    const removedOnSubmit = reconcileBasketForCurrentDay(now);
    if (removedOnSubmit.length > 0) {
      if (basket.size === 0 && !itemSelect.value) {
        showOrderError(
          itemSelect,
          removedOnSubmit.length === 1
            ? 'Your previous item is not baked on the selected day. Please add an available item.'
            : 'Your previous items are not baked on the selected day. Please add an available item.'
        );
      } else {
        hasSubmittedStatus = false;
        status.classList.add('is-error');
        status.textContent = `${formatDayList(removedOnSubmit)} ${removedOnSubmit.length === 1 ? 'was' : 'were'} removed because ${removedOnSubmit.length === 1 ? 'it is' : 'they are'} not baked on the selected day. Please review your order and submit again.`;
        submitButton?.focus();
      }
      return;
    }

    const validSlots = today
      ? getTimeSlots(now.weekday, now.time)
      : isBakeDay(daySelect.value)
        ? getTimeSlots(daySelect.value)
        : [];
    const hasValidTimeSlot = validSlots.some(
      (slot) => slot.value === timeSelect.value
    );

    if (!timeSelect.value || !hasValidTimeSlot) {
      if (timeSelect.value && !hasValidTimeSlot) {
        refill(timeSelect, 'Select a time', validSlots);
      }
      const timeError =
        previousTime && today
          ? 'Your selected pick-up time has passed. Please choose an available time.'
          : today
            ? 'Please select an available pick-up time for today.'
            : 'Please select a valid pick-up time.';
      showOrderError(timeSelect, timeError);
      return;
    }

    const selectedProduct = getSelectedProduct();
    if (basket.size === 0 && (!itemSelect.value || !selectedProduct)) {
      showOrderError(
        itemSelect,
        'Please select or add at least one item to order.'
      );
      return;
    }

    if (basket.size > 0 && selectedProduct) {
      showOrderError(
        itemSelect,
        `Click "Add to basket" to include ${selectedProduct.name}, or clear the item selector before sending.`
      );
      return;
    }

    const finalLines = new Map<
      string,
      { qty: number; variant?: BakeVariant }
    >();
    basket.getEntries().forEach(({ product, qty, variant }) => {
      const key = variant ? `${product.name}::${variant}` : product.name;
      finalLines.set(key, variant ? { qty, variant } : { qty });
    });

    if (basket.size === 0 && selectedProduct) {
      const quantityCheck = parseQuantity();
      if (!quantityCheck.valid) {
        const effectiveMax = getEffectiveMax();
        const quantityError =
          quantityCheck.reason === 'max'
            ? `The most you can order here is ${effectiveMax} per order. For more, send us a message.`
            : `Please enter a whole number between ${min} and ${effectiveMax}.`;
        showOrderError(quantity, quantityError);
        return;
      }

      const variant =
        selectedProduct.pricing.kind === 'slice-and-loaf' ? 'slice' : undefined;
      const key = variant
        ? `${selectedProduct.name}::${variant}`
        : selectedProduct.name;
      finalLines.set(
        key,
        variant
          ? { qty: quantityCheck.value, variant }
          : { qty: quantityCheck.value }
      );
    }

    const allowed = getAllowedItemsForActiveDay(now);
    const allowedNames = new Set(
      (allowed?.items ?? []).map((product) => product.name)
    );
    const unavailable: string[] = Array.from(finalLines.keys())
      .map((key) => key.split('::')[0])
      .filter(
        (itemName): itemName is string =>
          itemName !== undefined && !allowedNames.has(itemName)
      );
    if (unavailable.length > 0) {
      basket.reconcileAllowed(allowedNames, { source: 'submit-guard' });
      showScheduleNotice(
        `Removed ${formatDayList(unavailable)} — not baked ${allowed?.dayLabel ?? 'on this day'}.`
      );
      showOrderError(
        itemSelect,
        unavailable.length === 1
          ? 'An item in your basket is not baked on the selected day. Please review your order.'
          : 'Some items in your basket are not baked on the selected day. Please review your order.'
      );
      return;
    }

    startCooldown();

    let grandTotal = 0;
    const itemLines: string[] = [];
    finalLines.forEach(({ qty, variant }, key) => {
      const itemName = key.split('::')[0] ?? key;
      const product = findBakeItem(itemName);
      if (!product) return;
      const lineTotal = getBakeItemPrice(product, variant).amount * qty;
      grandTotal += lineTotal;
      const label = variant ? `${product.name} (${variant})` : product.name;
      const unitPrice = getBakeItemPrice(product, variant);
      itemLines.push(
        `  - ${qty} × ${label} (${formatCurrency(unitPrice.amount, unitPrice.unitLabel)}) = GH₵ ${lineTotal}`
      );
    });

    const collectionDay = today
      ? 'Today'
      : daySelect.value === now.weekday
        ? `Next ${daySelect.value}`
        : daySelect.value;

    const message = [
      "Hello Marcus! I'd like to order from The Corner Loaf:",
      '',
      `• Name: ${nameCheck.value}`,
      `• Type: ${today ? "Today's order" : 'Pre-order'}`,
      `• Collection: ${collectionDay} at ${timeSelect.value}`,
      '• Items:',
      ...itemLines,
      `• Total: GH₵ ${grandTotal}`,
      '',
      `Pick-up: ${PICKUP_ADDRESS}.`,
    ].join('\n');

    const url = buildWhatsAppUrl(message);

    window.open(url, '_blank', 'noopener,noreferrer');

    const fallback = createWhatsAppLink(url);

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'order-reset-btn';
    resetBtn.dataset.orderReset = 'true';
    resetBtn.textContent = 'Start new order';

    status.classList.remove('is-error');
    status.replaceChildren(
      'Your order is ready in WhatsApp. Press send there to place it. Did WhatsApp not open? ',
      fallback,
      ` or call/message ${PHONE_DISPLAY}. `,
      resetBtn
    );
    hasSubmittedStatus = true;
  });

  status.addEventListener('click', (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest('[data-order-reset]')) return;
    basket.clear({ source: 'order-reset' });
    clearScheduleNotice();
    clearAllErrors();
    clearSubmittedStatus();
    itemSelect.value = '';
    quantity.value = String(min);
    updateOrderSummary();
    syncAddMoreToggle();
    nameInput.focus();
  });

  window.addEventListener('pagehide', releaseCooldown);

  return {
    canOrderToday: (now = getBakeryNow()) => hasTodayAvailability(now),
    refreshAvailability,
    applyPreferredDay,
    proceedFromBasket,
  };
}
