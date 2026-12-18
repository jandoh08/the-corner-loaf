import {
  createBasketStore,
  formatVariantLabel,
  makeBasketKey,
  parseBasketKey,
  type BasketEntry,
  type FullBasketStore,
} from './basket';
import { openingHours, PHONE_DISPLAY, weekdays, type Weekday } from './data';
import {
  buildWhatsAppUrl,
  createAccessiblePrice,
  createWhatsAppLink,
  findBakeItem,
  formatDayList,
  formatSlotTime,
  getAvailableToday,
  getBakeryNow,
  getItemPrice,
  getProductMax,
  getPreOrderItemsForDay,
  isBeforeClosingToday,
  isItemAvailableOnDay,
  type NowInput,
  validateCustomerName,
  type BakeryNow,
  type PriceVariant,
} from './helpers';
import type { BakeItem } from './types';

interface SelectOption {
  value: string;
  label: string;
}

interface SelectedProduct {
  key: string;
  product: BakeItem;
  variant: PriceVariant;
}

const PICKUP_ADDRESS = '17 Boundary Road, East Legon';
const SLOT_LENGTH = 0.5;
const SUBMIT_COOLDOWN_MS = 1000;

function isWeekday(value: string): value is Weekday {
  return weekdays.some((day) => day === value);
}

function populateSelect(
  select: HTMLSelectElement,
  placeholder: string,
  options: readonly SelectOption[]
): void {
  select.replaceChildren(new Option(placeholder, ''));
  options.forEach(({ value, label }) => {
    select.append(new Option(label, value));
  });
}

function toOptions(product: BakeItem): SelectOption[] {
  if (product.pricing.kind === 'single') {
    const unit = product.pricing.unitLabel
      ? ` per ${product.pricing.unitLabel}`
      : '';
    return [
      {
        value: product.name,
        label: `${product.name} (${product.pricing.price} cedis${unit})`,
      },
    ];
  }

  return [
    {
      value: makeBasketKey(product.name, 'slice'),
      label: `${product.name} — Slice (${product.pricing.slicePrice} cedis per slice)`,
    },
    {
      value: makeBasketKey(product.name, 'loaf'),
      label: `${product.name} — Whole loaf (${product.pricing.loafPrice} cedis per loaf)`,
    },
  ];
}

function getUnitLabel(product: BakeItem, variant: PriceVariant): string {
  if (product.pricing.kind === 'single') {
    return product.pricing.unitLabel ?? '';
  }
  return variant === 'loaf' ? 'loaf' : 'slice';
}

export function getTimeSlots(day: Weekday, after = 0): SelectOption[] {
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

export function getUpcomingDays(
  weekday: Weekday,
  includeNextSameDay = false,
  minNoticeDays = 1
): SelectOption[] {
  const todayIndex = weekdays.indexOf(weekday);
  const span = includeNextSameDay ? 7 : 6;
  const days: SelectOption[] = [];

  for (let offset = minNoticeDays; offset < minNoticeDays + span; offset += 1) {
    const day = weekdays[(todayIndex + offset) % 7];
    if (!day) {
      throw new RangeError('Unable to resolve the next collection day.');
    }

    if (openingHours[day]) {
      let label: string = day;
      if (offset === 1) {
        label = `Tomorrow (${day})`;
      } else if (offset >= 7) {
        label = `Next ${day}`;
      }

      days.push({ value: day, label });
    }
  }

  return days;
}

function hasTodayAvailability(now: BakeryNow): boolean {
  return (
    isBeforeClosingToday(now) && getTimeSlots(now.weekday, now.time).length > 0
  );
}

export function initOrderForm({
  basketStore,
  onEditBasket,
}: {
  basketStore?: FullBasketStore;
  onEditBasket?: (trigger: HTMLElement) => void;
} = {}): {
  canOrderToday: (now?: NowInput) => boolean;
  refreshAvailability: (now?: BakeryNow) => { switchedToPreorder: boolean };
  applyPreferredDay: (info?: {
    itemName?: string;
    day?: string | null;
  }) => void;
  proceedFromBasket: () => void;
} | null {
  const form = document.getElementById('order-form');
  if (!(form instanceof HTMLFormElement)) return null;

  const itemSelect = document.getElementById('order-item-select');
  const daySelect = document.getElementById('order-day');
  const dayField = document.getElementById('order-day-field');
  const timeSelect = document.getElementById('order-time');
  const quantity = document.getElementById('order-quantity');
  const nameInput = document.getElementById('order-name');
  const help = document.getElementById('order-form-help');
  const status = document.getElementById('order-status');
  const todayRadio = form.querySelector('input[value="today-order"]');
  const preorderRadio = form.querySelector('input[value="pre-order"]');

  if (
    !(itemSelect instanceof HTMLSelectElement) ||
    !(daySelect instanceof HTMLSelectElement) ||
    !dayField ||
    !(timeSelect instanceof HTMLSelectElement) ||
    !(quantity instanceof HTMLInputElement) ||
    !(nameInput instanceof HTMLInputElement) ||
    !help ||
    !status ||
    !(todayRadio instanceof HTMLInputElement) ||
    !(preorderRadio instanceof HTMLInputElement)
  ) {
    return null;
  }

  const orderSection = document.getElementById('order-section');
  const addMoreSection = document.getElementById('order-add-more');
  const addMoreSummary = document.getElementById('order-add-more-summary');
  const addItemButton = document.getElementById('order-add-item');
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
  let cooldownId: ReturnType<typeof setTimeout> | null = null;
  let hasSubmittedStatus = false;

  const updateSubmitAvailability = () => {
    if (!submitButton) return;
    submitButton.disabled = isSubmitting || itemSelect.value !== '';
  };

  const validatedFields: Array<HTMLInputElement | HTMLSelectElement> = [
    nameInput,
    daySelect,
    timeSelect,
    itemSelect,
    quantity,
  ];

  const isTodayOrder = (): boolean => todayRadio.checked;

  const clearSubmittedStatus = () => {
    if (!hasSubmittedStatus) return;
    hasSubmittedStatus = false;
    status.replaceChildren();
  };

  const clearScheduleNotice = () => {
    if (!scheduleNotice) return;
    scheduleNotice.hidden = true;
    scheduleNotice.textContent = '';
  };

  const showScheduleNotice = (message: string) => {
    if (!scheduleNotice) return;
    scheduleNotice.textContent = message;
    scheduleNotice.hidden = false;
  };

  const clearFieldError = (field: HTMLInputElement | HTMLSelectElement) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    document.getElementById(`${field.id}-error`)?.remove();

    const hasRemainingInvalid = validatedFields.some((control) =>
      control.hasAttribute('aria-invalid')
    );

    if (!hasRemainingInvalid && status.classList.contains('is-error')) {
      status.textContent = '';
      status.classList.remove('is-error');
    }
  };

  const clearAllErrors = () => {
    validatedFields.forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
      document.getElementById(`${field.id}-error`)?.remove();
    });

    if (status.classList.contains('is-error')) {
      status.textContent = '';
      status.classList.remove('is-error');
    }
  };

  const showOrderError = (
    field: HTMLInputElement | HTMLSelectElement,
    message: string
  ) => {
    hasSubmittedStatus = false;
    if (
      addMoreSection instanceof HTMLDetailsElement &&
      (field === itemSelect || field === quantity)
    ) {
      addMoreSection.open = true;
    }
    const fieldContainer = field.closest<HTMLElement>('.order-field');
    if (!fieldContainer) {
      throw new Error(`Missing order field container for "${field.id}".`);
    }

    const errorId = `${field.id}-error`;
    let error = document.getElementById(errorId);
    if (!error) {
      error = document.createElement('p');
      error.id = errorId;
      error.className = 'order-field-error';
      fieldContainer.appendChild(error);
    }

    status.replaceChildren();
    status.classList.remove('is-error');
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', errorId);
    error.textContent = message;
    field.focus();
  };

  const syncAddMoreToggle = ({
    collapseIfPopulated = false,
  }: { collapseIfPopulated?: boolean } = {}) => {
    const hasItems = basket.size > 0;
    itemSelect.required = !hasItems;

    if (addMoreSummary) {
      addMoreSummary.textContent = hasItems
        ? 'Add another item'
        : 'Add an item';
    }

    if (addMoreSection instanceof HTMLDetailsElement) {
      if (!hasItems) {
        addMoreSection.open = true;
      } else if (collapseIfPopulated) {
        addMoreSection.open = false;
        itemSelect.value = '';
        quantity.value = String(min);
        quantity.max = String(getEffectiveMax());
      }
    }

    updateSubmitAvailability();
  };

  const showOrderStatus = (message: string) => {
    hasSubmittedStatus = false;
    status.classList.remove('is-error');
    status.textContent = message;
  };

  const getSelectedProduct = (): SelectedProduct | null => {
    if (!itemSelect.value) return null;
    const { name, variant } = parseBasketKey(itemSelect.value);
    const product = findBakeItem(name);
    if (!product) return null;

    const resolvedVariant: PriceVariant =
      product.pricing.kind === 'single'
        ? 'single'
        : variant === 'loaf'
          ? 'loaf'
          : 'slice';
    return {
      key: makeBasketKey(product.name, resolvedVariant),
      product,
      variant: resolvedVariant,
    };
  };

  const getEffectiveMax = (): number => {
    const selection = getSelectedProduct();
    return selection ? getProductMax(selection.product, max) : max;
  };

  const getEffectiveMinNotice = (): number => {
    let notice = 1;
    basket.getEntries().forEach(({ product }) => {
      if (product.preOrder.available) {
        notice = Math.max(notice, product.preOrder.minNoticeDays);
      }
    });
    const selection = getSelectedProduct();
    if (selection?.product.preOrder.available) {
      notice = Math.max(notice, selection.product.preOrder.minNoticeDays);
    }
    return notice;
  };

  const parseQuantity = (): {
    valid: boolean;
    value: number;
    reason: '' | 'range' | 'max';
  } => {
    if (quantity.validity?.badInput) {
      return { valid: false, value: NaN, reason: 'range' };
    }

    const raw = quantity.value.trim();
    const parsed = Number(raw);

    if (raw === '' || !Number.isInteger(parsed) || parsed < min) {
      return { valid: false, value: parsed, reason: 'range' };
    }

    if (parsed > getEffectiveMax()) {
      return { valid: false, value: parsed, reason: 'max' };
    }

    return { valid: true, value: parsed, reason: '' };
  };

  const getAllowedItemsForActiveDay = (
    now: BakeryNow
  ): { items: BakeItem[]; dayLabel: string } | null => {
    if (isTodayOrder()) {
      return {
        items: getAvailableToday(now),
        dayLabel: 'today',
      };
    }

    if (isWeekday(daySelect.value)) {
      return {
        items: getPreOrderItemsForDay(daySelect.value),
        dayLabel: `on ${daySelect.value}`,
      };
    }

    return null;
  };

  const createSummaryRow = ({ product, variant, qty }: BasketEntry) => {
    const row = document.createElement('li');
    row.className = 'order-basket-item';
    row.dataset.basketItem = makeBasketKey(product.name, variant);

    const label = document.createElement('span');
    label.className = 'order-basket-item-name';
    label.textContent = `${qty} × ${formatVariantLabel(product, variant)}`;

    const subtotalEl = createAccessiblePrice(
      getItemPrice(product, variant) * qty,
      {
        className: 'order-basket-subtotal',
      }
    );

    row.append(label, subtotalEl);
    return row;
  };

  const updateOrderSummary = () => {
    updateSubmitAvailability();
    if (!summary || !summaryBody || !summaryTotal) return;

    const entries = basket.getEntries();
    if (entries.length > 0) {
      summary.hidden = false;

      const totalUnits = basket.getTotalCount();
      const totalPrice = basket.getTotalPrice();
      const list = document.createElement('ul');
      list.className = 'order-basket-list';

      entries.forEach((entry) => {
        list.appendChild(createSummaryRow(entry));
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

    const selection = getSelectedProduct();
    if (!selection) {
      summary.hidden = true;
      summaryBody.replaceChildren();
      summaryTotal.replaceChildren();
      return;
    }

    summary.hidden = false;

    const { product, variant } = selection;
    const unitPrice = getItemPrice(product, variant);
    const unitLabel = getUnitLabel(product, variant);
    const displayName = formatVariantLabel(product, variant);

    const quantityCheck = parseQuantity();
    const detail = document.createElement('p');
    detail.className = 'order-summary-detail';

    if (!quantityCheck.valid) {
      detail.replaceChildren(
        `${displayName} (`,
        createAccessiblePrice(unitPrice, { unit: unitLabel }),
        ')'
      );
      summaryBody.replaceChildren(detail);
      summaryTotal.textContent = `Enter a quantity between ${min} and ${getEffectiveMax()} to see total.`;
      return;
    }

    const total = unitPrice * quantityCheck.value;
    detail.replaceChildren(
      `${quantityCheck.value} × ${displayName} (`,
      createAccessiblePrice(unitPrice, { unit: unitLabel }),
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

  const reconcileBasketForCurrentDay = (now = getBakeryNow()): string[] => {
    if (basket.size === 0) return [];

    const allowed = getAllowedItemsForActiveDay(now);
    if (!allowed) return [];

    const removed = basket.reconcileAllowed(
      allowed.items.map((product) => product.name),
      { source: 'order-reconcile' }
    );

    if (removed.length > 0) {
      showScheduleNotice(
        isTodayOrder()
          ? `Removed ${formatDayList(removed)} — not baked ${allowed.dayLabel}.`
          : `Removed ${formatDayList(removed)} — not available for pre-order ${allowed.dayLabel}.`
      );
    } else {
      clearScheduleNotice();
    }

    return removed;
  };

  const refill = (
    select: HTMLSelectElement,
    placeholder: string,
    options: readonly SelectOption[]
  ) => {
    const placeholderOption = select.options.item(0);
    const sameOptions =
      select.options.length === options.length + 1 &&
      placeholderOption?.textContent === placeholder &&
      options.every((option, index) => {
        const optionElement = select.options.item(index + 1);
        return (
          optionElement?.value === option.value &&
          optionElement.textContent === option.label
        );
      });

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

  const updateHelpText = () => {
    if (isTodayOrder()) {
      help.textContent = "Today's order: showing only what is baked today.";
    } else {
      help.textContent = todayAvailable
        ? 'Pre-order: pick the day you will collect, then choose from what is baked that day.'
        : "Today's pick-up times are closed. Pick the day you will collect, then choose from what is baked that day.";
    }
  };

  const updateItems = (
    now: BakeryNow = getBakeryNow(),
    { reconcile = true }: { reconcile?: boolean } = {}
  ) => {
    let products: BakeItem[] = [];
    let placeholder = 'Select an item';

    if (isTodayOrder()) {
      products = getAvailableToday(now);
    } else if (isWeekday(daySelect.value)) {
      products = getPreOrderItemsForDay(daySelect.value);
    } else {
      placeholder = 'Choose a collection day';
    }

    refill(itemSelect, placeholder, products.flatMap(toOptions));
    if (addItemButton instanceof HTMLButtonElement) {
      addItemButton.disabled = itemSelect.disabled;
    }
    if (reconcile) {
      reconcileBasketForCurrentDay(now);
    }
    updateOrderSummary();
  };

  const updateTimes = (now?: BakeryNow) => {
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
    now: BakeryNow = getBakeryNow(),
    options?: { reconcile?: boolean }
  ) => {
    updateItems(now, options);
    updateTimes(now);
  };

  const updateType = (
    now: BakeryNow = getBakeryNow(),
    options?: { reconcile?: boolean }
  ) => {
    const today = isTodayOrder();

    dayField.hidden = today;
    daySelect.required = !today;
    if (today) {
      clearFieldError(daySelect);
    }

    updateHelpText();
    updateChoices(now, options);
  };

  const setDefaults = (now = getBakeryNow()) => {
    currentWeekday = now.weekday;
    todayAvailable = hasTodayAvailability(now);
    todayRadio.disabled = !todayAvailable;
    quantity.max = String(getEffectiveMax());
    (todayAvailable ? todayRadio : preorderRadio).checked = true;
    refill(
      daySelect,
      'Select a day',
      getUpcomingDays(now.weekday, !todayAvailable, getEffectiveMinNotice())
    );
    updateType(now, { reconcile: false });
    syncAddMoreToggle({ collapseIfPopulated: true });
  };

  const refreshAvailability = (now = getBakeryNow()) => {
    const nextTodayAvailable = hasTodayAvailability(now);
    const dayChanged = now.weekday !== currentWeekday;
    const availabilityChanged = nextTodayAvailable !== todayAvailable;

    currentWeekday = now.weekday;
    todayAvailable = nextTodayAvailable;
    todayRadio.disabled = !todayAvailable;
    quantity.max = String(getEffectiveMax());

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
    const currentMax = getEffectiveMax();
    const value = Math.trunc(Number(rawValue));
    if (!Number.isFinite(value) || value < min) return min;
    return Math.min(currentMax, value);
  };

  const applyClampedQuantity = (rawValue: string | number) => {
    quantity.value = String(clampQuantityValue(rawValue));
    clearFieldError(quantity);
    updateOrderSummary();
  };

  const releaseCooldown = () => {
    if (cooldownId !== null) {
      clearTimeout(cooldownId);
      cooldownId = null;
    }
    isSubmitting = false;
    submitButton?.removeAttribute('aria-disabled');
    updateSubmitAvailability();
  };

  const startCooldown = () => {
    releaseCooldown();
    isSubmitting = true;
    submitButton?.setAttribute('aria-disabled', 'true');
    updateSubmitAvailability();
    cooldownId = setTimeout(releaseCooldown, SUBMIT_COOLDOWN_MS);
  };

  const getAvailableDayOptionValues = (): Weekday[] =>
    Array.from(daySelect.options)
      .map((option) => option.value)
      .filter(isWeekday);

  // Quietly pre-configure the order form day when the user adds their first item from the menu.
  const applyPreferredDay = ({
    itemName,
    day,
  }: { itemName?: string; day?: string | null } = {}) => {
    if (!itemName) return;
    const product = findBakeItem(itemName);
    if (!product) return;

    const now = getBakeryNow();
    refreshAvailability(now);
    clearScheduleNotice();

    const useToday =
      todayAvailable &&
      isItemAvailableOnDay(product, now.weekday) &&
      (!day || day === now.weekday);

    if (useToday) {
      todayRadio.checked = true;
      updateType(now, { reconcile: false });
      return;
    }

    if (!product.preOrder.available) {
      return;
    }

    preorderRadio.checked = true;
    updateType(now, { reconcile: false });

    const upcoming = getAvailableDayOptionValues();
    const targetDay =
      day &&
      isWeekday(day) &&
      upcoming.includes(day) &&
      isItemAvailableOnDay(product, day)
        ? day
        : upcoming.find((candidate) =>
            isItemAvailableOnDay(product, candidate)
          );

    if (targetDay) {
      daySelect.value = targetDay;
      updateChoices(now, { reconcile: false });
    }
  };

  const syncOrderDayToBasket = (now = getBakeryNow()) => {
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

    if (todayAvailable && commonDays.some((d) => d === now.weekday)) {
      todayRadio.checked = true;
      updateType(now, { reconcile: false });
      showScheduleNotice(
        "Switched to Today's order so all items in your basket can be collected today."
      );
      return { conflict: false };
    }

    const allPreOrderable = entries.every(
      ({ product }) => product.preOrder.available
    );
    const matchingUpcoming = allPreOrderable
      ? upcoming.find((candidate) =>
          commonDays.some((day) => day === candidate)
        )
      : undefined;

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

    const unavailableHere = currentAllowed
      ? entries
          .filter(({ product }) => !currentAllowedSet.has(product.name))
          .map(({ product }) => product.name)
      : [];

    if (unavailableHere.length > 0 && currentAllowed) {
      showScheduleNotice(
        `${formatDayList(unavailableHere)} ${unavailableHere.length === 1 ? 'is' : 'are'} not available ${currentAllowed.dayLabel}. Switch collection day or edit your basket before ordering.`
      );
    } else {
      showScheduleNotice(
        'Your basket has items baked on different days. Edit your basket or pick a collection day to keep only items baked that day.'
      );
    }

    return { conflict: true };
  };

  // Called when clicking "Proceed to order" in the basket drawer.
  const proceedFromBasket = () => {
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

    syncAddMoreToggle({ collapseIfPopulated: true });

    const focusTarget = !nameInput.value.trim()
      ? nameInput
      : !isTodayOrder() && !daySelect.value
        ? daySelect
        : !timeSelect.value
          ? timeSelect
          : submitButton || itemSelect;

    focusTarget.focus({ preventScroll: true });
  };

  setDefaults();

  if (basket.size > 0) {
    syncOrderDayToBasket();
  }

  basket.subscribe((meta) => {
    updateOrderSummary();
    const now = getBakeryNow();
    const previousDay = daySelect.value;
    refill(
      daySelect,
      'Select a day',
      getUpcomingDays(now.weekday, !todayAvailable, getEffectiveMinNotice())
    );
    quantity.max = String(getEffectiveMax());
    if (previousDay && !daySelect.value) {
      updateChoices(now, { reconcile: true });
    }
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
    const now = getBakeryNow();
    const previousDay = daySelect.value;
    refill(
      daySelect,
      'Select a day',
      getUpcomingDays(now.weekday, !todayAvailable, getEffectiveMinNotice())
    );
    quantity.max = String(getEffectiveMax());
    if (previousDay && !daySelect.value) {
      updateChoices(now, { reconcile: true });
    }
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

    const selection = getSelectedProduct();
    if (!itemSelect.value || !selection) {
      showOrderError(itemSelect, 'Please select an item to add.');
      return;
    }

    const quantityCheck = parseQuantity();
    if (!quantityCheck.valid) {
      const quantityError =
        quantityCheck.reason === 'max'
          ? `The most you can order here is ${getEffectiveMax()} per order. For more, send us a message.`
          : `Please enter a whole number between ${min} and ${getEffectiveMax()}.`;
      showOrderError(quantity, quantityError);
      return;
    }

    const displayName = formatVariantLabel(
      selection.product,
      selection.variant
    );
    const result = basket.add(selection.key, quantityCheck.value, {
      source: 'order-form',
      variant: selection.variant,
    });
    clearFieldError(itemSelect);
    clearFieldError(quantity);
    itemSelect.value = '';
    quantity.value = String(min);
    quantity.max = String(getEffectiveMax());
    updateOrderSummary();

    if (result.alreadyAtMax) {
      showOrderStatus(
        `${displayName} is already at the maximum of ${getProductMax(selection.product, max)} per order.`
      );
    } else if (result.capped) {
      showOrderStatus(
        `Updated ${displayName} to the maximum of ${getProductMax(selection.product, max)} per order.`
      );
    } else if (result.incremented) {
      showOrderStatus(`Updated ${displayName} quantity to ${result.qty}.`);
    } else {
      showOrderStatus(`Added ${result.qty} × ${displayName} to your basket.`);
    }
  });

  summary?.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const editBtn = event.target.closest<HTMLElement>('[data-edit-basket]');
    if (!editBtn) return;

    onEditBasket?.(editBtn);
  });

  form.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('[data-step]');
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

    validatedFields.forEach(clearFieldError);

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
            ? 'Your previous item is not available on the selected day. Please add an available item.'
            : 'Your previous items are not available on the selected day. Please add an available item.'
        );
      } else {
        hasSubmittedStatus = false;
        status.classList.add('is-error');
        status.textContent = `${formatDayList(removedOnSubmit)} ${removedOnSubmit.length === 1 ? 'was' : 'were'} removed because ${removedOnSubmit.length === 1 ? 'it is' : 'they are'} not available on the selected day. Please review your order and submit again.`;
        if (submitButton?.disabled) {
          if (addMoreSection instanceof HTMLDetailsElement) {
            addMoreSection.open = true;
          }
          itemSelect.focus();
        } else {
          submitButton?.focus();
        }
      }
      return;
    }

    const validSlots = today
      ? getTimeSlots(now.weekday, now.time)
      : isWeekday(daySelect.value)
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

    const selection = getSelectedProduct();
    if (selection) {
      showOrderError(
        itemSelect,
        `Click "Add to basket" to include ${formatVariantLabel(selection.product, selection.variant)} in your order.`
      );
      return;
    }

    if (basket.size === 0) {
      showOrderError(
        itemSelect,
        'Please add at least one item to the basket before sending.'
      );
      return;
    }

    const finalLines: BasketEntry[] = basket.getEntries();

    const allowed = getAllowedItemsForActiveDay(now);
    const allowedNames = new Set(
      (allowed?.items ?? []).map((product) => product.name)
    );
    const unavailable = finalLines
      .filter(({ product }) => !allowedNames.has(product.name))
      .map(({ product }) => product.name);

    if (unavailable.length > 0) {
      basket.reconcileAllowed(allowedNames, { source: 'submit-guard' });
      showScheduleNotice(
        `Removed ${formatDayList(unavailable)} — not available ${allowed?.dayLabel ?? 'on this day'}.`
      );
      showOrderError(
        itemSelect,
        unavailable.length === 1
          ? 'An item in your basket is not available on the selected day. Please review your order.'
          : 'Some items in your basket are not available on the selected day. Please review your order.'
      );
      return;
    }

    startCooldown();

    let grandTotal = 0;
    const itemLines: string[] = [];
    finalLines.forEach(({ product, variant, qty }) => {
      const unitPrice = getItemPrice(product, variant);
      const unitLabel = getUnitLabel(product, variant);
      const lineTotal = unitPrice * qty;
      grandTotal += lineTotal;
      const unitText = unitLabel ? ` / ${unitLabel}` : '';
      itemLines.push(
        `  - ${qty} × ${formatVariantLabel(product, variant)} (GH₵ ${unitPrice}${unitText}) = GH₵ ${lineTotal}`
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

  status.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return;
    if (!event.target.closest('[data-order-reset]')) return;
    basket.clear({ source: 'order-reset' });
    clearScheduleNotice();
    clearAllErrors();
    clearSubmittedStatus();
    itemSelect.value = '';
    quantity.value = String(min);
    quantity.max = String(getEffectiveMax());
    updateOrderSummary();
    syncAddMoreToggle();
    nameInput.focus();
  });

  window.addEventListener('pagehide', releaseCooldown);

  return {
    canOrderToday: (now: NowInput = getBakeryNow()) =>
      hasTodayAvailability(now instanceof Date ? getBakeryNow(now) : now),
    refreshAvailability,
    applyPreferredDay,
    proceedFromBasket,
  };
}
