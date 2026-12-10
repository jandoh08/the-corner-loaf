import { bakeDays, bakeItems, getBakeDays, getBakeItemPrice } from './data.js';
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

const ALL_BAKES = 'All Bakes';
const ADDED_FEEDBACK_MS = 1200;

function createScheduleTag(product) {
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
  product,
  { day, today, todayAvailable, inBasketQty, pendingQty, justAdded, max }
) {
  const isAll = day === ALL_BAKES;
  const productDays = getBakeDays(product);
  const isOrderToday = isAll
    ? todayAvailable && productDays.includes(today)
    : day === today && todayAvailable;
  const targetDay = isAll ? (isOrderToday ? today : '') : day;
  const remaining = Math.max(0, max - inBasketQty);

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
    button.textContent = `Max in basket (${max})`;
    return button;
  }

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = ` — ${product.name}`;

  button.append('Add to basket', sr);
  return button;
}

function createProductCard(
  product,
  { day, today, todayAvailable, basketStore, pendingSelections, addedFeedback }
) {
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

  const { amount, unitLabel } = getBakeItemPrice(product);
  const price = createAccessiblePrice(amount, {
    unit: unitLabel,
    className: 'product-price',
  });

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
      inBasketQty: basketStore ? basketStore.getQty(product.name) : 0,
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

function createDayPill(day, { isToday, isSelected }) {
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

function getDayItems(day) {
  return day === ALL_BAKES ? bakeItems : getItemsForDay(day);
}

function renderDay(
  day,
  today,
  todayAvailable,
  items,
  elements,
  basketStore,
  pendingSelections,
  addedFeedback
) {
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
    const nextDay = isAll ? null : getNextBakeDay(day);
    const empty = document.createElement('p');
    empty.className = 'today-empty';

    if (isAll) {
      empty.textContent = 'No bakes are scheduled this week.';
    } else if (nextDay) {
      empty.textContent = `Nothing is scheduled for ${day}. The next bakes are on ${nextDay}.`;
    } else {
      empty.textContent = `Nothing is scheduled for ${day}.`;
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

function describeDay(day, today, itemCount) {
  if (itemCount === 0) return `${day}: nothing scheduled`;

  const countStr = `${itemCount} ${itemCount === 1 ? 'bake' : 'bakes'}`;
  const label = day === ALL_BAKES ? 'All bakes' : day;

  return `${label}${day === today ? ' (today)' : ''}: ${countStr}`;
}

function updateTodayMarker(pills, selectedDay, today) {
  const marker = pills.querySelector('.day-pill-today');
  if (marker) marker.hidden = selectedDay === today;
}

export function initBakes({
  basketStore,
  onFirstBasketAdd,
  onAnnounce,
  canOrderToday = isBeforeClosingToday,
} = {}) {
  const elements = {
    pills: document.getElementById('day-pills'),
    products: document.getElementById('today-products'),
    label: document.getElementById('day-label'),
    status: document.getElementById('day-status'),
    noteMessage: document.getElementById('bakes-note-message'),
    statusSpoken: document.getElementById('bakes-note-spoken'),
  };
  if (!elements.pills || !elements.products) return null;

  document.getElementById('today-loading')?.remove();

  const initialNow = getBakeryNow();
  let today = initialNow.weekday;
  let todayAvailable = Boolean(canOrderToday(initialNow));
  const { day: startDay, isToday } = getDefaultDay(initialNow);
  let selectedDay = startDay;
  let showingDefaultNote = !isToday;
  const pendingSelections = new Map();
  const addedFeedback = new Map();

  const clearAddedFeedback = () => {
    addedFeedback.forEach((timerId) => clearTimeout(timerId));
    addedFeedback.clear();
  };

  const updateSpokenStatus = (now) => {
    if (!elements.statusSpoken) return;
    const spoken = [getOpenStatusSentence(now)];
    if (showingDefaultNote) spoken.push(`Showing ${selectedDay}'s bakes.`);
    elements.statusSpoken.textContent = spoken.join(' ');
  };

  if (showingDefaultNote && elements.noteMessage) {
    elements.noteMessage.textContent = `Showing ${startDay}'s bakes`;
  }

  updateSpokenStatus(initialNow);

  const selectableDays = [...bakeDays, ALL_BAKES];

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

  const showDay = (day) => {
    selectedDay = day;
    pendingSelections.clear();
    clearAddedFeedback();
    const items = getDayItems(day);

    renderDay(
      day,
      today,
      todayAvailable,
      items,
      elements,
      basketStore,
      pendingSelections,
      addedFeedback
    );
    updateTodayMarker(elements.pills, day, today);

    return items.length;
  };

  const syncCardControl = (itemName) => {
    if (!basketStore) return;
    const slot = elements.products.querySelector(
      `[data-action-slot="${CSS.escape(itemName)}"]`
    );
    const product = findBakeItem(itemName);
    if (!slot || !product) return;

    const inBasketQty = basketStore.getQty(itemName);
    const remaining = Math.max(0, basketStore.max - inBasketQty);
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

  const syncAllCardControls = () => {
    if (!basketStore) return;
    const slots = elements.products.querySelectorAll('[data-action-slot]');
    slots.forEach((slot) => {
      syncCardControl(slot.dataset.actionSlot);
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
  let lastDialogTrigger = null;

  const openProductDialog = (itemName, day, trigger) => {
    const product = findBakeItem(itemName);
    if (!product || !dialog || typeof dialog.showModal !== 'function') return;

    lastDialogTrigger = trigger;
    dialogTitle.textContent = product.name;
    dialogImage.src = product.image;
    dialogImage.alt = product.imageAlt;
    const { amount, unitLabel } = getBakeItemPrice(product);
    dialogPrice.replaceChildren(
      createAccessiblePrice(amount, {
        unit: unitLabel,
        className: 'product-price',
      })
    );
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

    const alreadyAtMax =
      basketStore && basketStore.getQty(product.name) >= basketStore.max;
    dialogOrderButton.textContent = alreadyAtMax
      ? `Max in basket (${basketStore.max})`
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
      const result = basketStore.add(orderItem, 1, {
        source: 'menu',
        day: preferredDay,
      });

      if (!result.added) {
        dialogOrderButton.disabled = result.alreadyAtMax;
        if (result.alreadyAtMax) {
          dialogOrderButton.textContent = `Max in basket (${basketStore.max})`;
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
    if (meta?.type === 'clear') {
      clearAddedFeedback();
    } else if (meta?.type === 'remove' && meta.itemName) {
      if (addedFeedback.has(meta.itemName)) {
        clearTimeout(addedFeedback.get(meta.itemName));
        addedFeedback.delete(meta.itemName);
      }
    } else if (meta?.type === 'reconcile' && Array.isArray(meta.removed)) {
      meta.removed.forEach((name) => {
        if (addedFeedback.has(name)) {
          clearTimeout(addedFeedback.get(name));
          addedFeedback.delete(name);
        }
      });
    }
    syncAllCardControls();
  });

  elements.pills.addEventListener('change', (event) => {
    const input = event.target.closest('input[name="bake-day"]');
    if (!input) return;

    const itemCount = showDay(input.value);

    if (elements.status) {
      elements.status.textContent = describeDay(selectedDay, today, itemCount);
    }

    showingDefaultNote = false;
    if (elements.noteMessage) {
      elements.noteMessage.textContent = '';
    }

    updateSpokenStatus();
  });

  elements.products.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const picker = event.target.closest('[data-basket-picker]');
    if (!picker) return;

    const itemName = picker.dataset.basketPicker;
    pendingSelections.delete(itemName);
    syncCardControl(itemName);
    elements.products
      .querySelector(`[data-basket-open="${CSS.escape(itemName)}"]`)
      ?.focus();
  });

  elements.products.addEventListener('click', (event) => {
    const detailsButton = event.target.closest('[data-product-details]');
    if (detailsButton) {
      openProductDialog(
        detailsButton.dataset.productDetails,
        detailsButton.dataset.productDay,
        detailsButton
      );
      return;
    }

    if (!basketStore) return;

    const openBtn = event.target.closest('[data-basket-open]');
    if (openBtn) {
      const itemName = openBtn.dataset.basketOpen;
      const remaining = basketStore.max - basketStore.getQty(itemName);
      if (remaining <= 0) return;

      pendingSelections.set(itemName, 1);
      syncCardControl(itemName);
      elements.products
        .querySelector(`[data-picker-confirm="${CSS.escape(itemName)}"]`)
        ?.focus();
      return;
    }

    const incBtn = event.target.closest('[data-picker-inc]');
    if (incBtn) {
      const itemName = incBtn.dataset.pickerInc;
      const remaining = basketStore.max - basketStore.getQty(itemName);
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.min(remaining, current + 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next >= remaining
          ? `[data-picker-confirm="${CSS.escape(itemName)}"]`
          : `[data-picker-inc="${CSS.escape(itemName)}"]`;
      elements.products.querySelector(targetSelector)?.focus();
      return;
    }

    const cancelBtn = event.target.closest('[data-picker-cancel]');
    if (cancelBtn) {
      const itemName = cancelBtn.dataset.pickerCancel;
      pendingSelections.delete(itemName);
      syncCardControl(itemName);
      elements.products
        .querySelector(`[data-basket-open="${CSS.escape(itemName)}"]`)
        ?.focus();
      return;
    }

    const decBtn = event.target.closest('[data-picker-dec]');
    if (decBtn) {
      const itemName = decBtn.dataset.pickerDec;
      const current = pendingSelections.get(itemName) ?? 1;
      const next = Math.max(1, current - 1);
      pendingSelections.set(itemName, next);
      syncCardControl(itemName);

      const targetSelector =
        next <= 1
          ? `[data-picker-cancel="${CSS.escape(itemName)}"]`
          : `[data-picker-dec="${CSS.escape(itemName)}"]`;
      elements.products.querySelector(targetSelector)?.focus();
      return;
    }

    const confirmBtn = event.target.closest('[data-picker-confirm]');
    if (confirmBtn) {
      const itemName = confirmBtn.dataset.pickerConfirm;
      const remaining = Math.max(
        0,
        basketStore.max - basketStore.getQty(itemName)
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
          document.activeElement?.dataset?.basketAdded === itemName;
        syncCardControl(itemName);
        if (wasFocused) {
          elements.products
            .querySelector(`[data-basket-open="${CSS.escape(itemName)}"]`)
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
        .querySelector(`[data-basket-added="${CSS.escape(itemName)}"]`)
        ?.focus();
    }
  });

  window.addEventListener('pagehide', clearAddedFeedback);

  const refreshTimeState = (now = getBakeryNow()) => {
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
