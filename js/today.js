import { ALL_BAKES, bakeDays, bakeItems } from './data.js';
import {
  formatDayList,
  formatPrice,
  getBakeryNow,
  getDefaultDay,
  getItemsForDay,
  getNextBakeDay,
  getOpenStatusSentence,
  isBeforeClosingToday,
} from './helpers.js';

function createAccessiblePrice(product, className = 'product-price') {
  const container = document.createElement('span');
  container.className = className;

  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  visual.textContent = formatPrice(product);

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  const unitText = product.priceUnit ? ` per ${product.priceUnit}` : '';
  sr.textContent = `${product.price} Ghana cedis${unitText}`;

  container.append(visual, sr);
  return container;
}

function createProductCard(product, day, { isToday, canOrderToday }) {
  const item = document.createElement('li');
  item.className = 'product-item';

  const card = document.createElement('article');
  card.className = 'product-card';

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

  const detailsBtn = document.createElement('button');
  detailsBtn.type = 'button';
  detailsBtn.className = 'product-details-trigger';
  detailsBtn.dataset.productDetails = product.name;
  detailsBtn.dataset.productDay = day;
  detailsBtn.setAttribute('aria-haspopup', 'dialog');
  detailsBtn.textContent = product.name;
  name.append(detailsBtn);

  const price = createAccessiblePrice(product, 'product-price');

  header.append(name, price);

  const description = document.createElement('p');
  description.className = 'product-description';
  description.textContent = product.description;

  const footer = document.createElement('div');
  footer.className = 'product-footer';

  const detailsCue = document.createElement('span');
  detailsCue.className = 'product-details-cue';
  detailsCue.setAttribute('aria-hidden', 'true');
  detailsCue.textContent = 'Details';
  footer.append(detailsCue);

  if (day === ALL_BAKES) {
    const tag = document.createElement('span');
    tag.className = 'product-tag';
    if (product.days.length === bakeDays.length) {
      tag.textContent = 'Mon–Sat';
    } else if (product.days.length === 1) {
      tag.textContent = `${product.days[0]}s only`;
    } else {
      tag.textContent = `Baked: ${formatDayList(product.days)}`;
    }
    footer.append(tag);
  }

  const orderBtn = document.createElement('button');
  orderBtn.type = 'button';
  orderBtn.className = 'product-order-btn';
  orderBtn.dataset.orderItem = product.name;
  orderBtn.dataset.orderDay = day;

  const actionLabel = isToday && canOrderToday ? 'Order' : 'Pre-order';
  const srItem = document.createElement('span');
  srItem.className = 'sr-only';
  srItem.textContent = ` ${product.name}`;
  orderBtn.append(actionLabel, srItem);

  footer.append(orderBtn);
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

function renderDay(day, today, items, elements, canOrderToday) {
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
      createProductCard(product, day, {
        isToday: day === today,
        canOrderToday,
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

export function initBakes() {
  const elements = {
    pills: document.getElementById('day-pills'),
    products: document.getElementById('today-products'),
    label: document.getElementById('day-label'),
    status: document.getElementById('day-status'),
    noteMessage: document.getElementById('bakes-note-message'),
    statusSpoken: document.getElementById('bakes-note-spoken'),
  };
  if (!elements.pills || !elements.products) return;

  document.getElementById('today-loading')?.remove();

  const now = getBakeryNow();
  let today = now.weekday;
  let canOrderToday = isBeforeClosingToday(now);
  const { day: startDay, isToday } = getDefaultDay(now);

  if (!isToday && elements.noteMessage) {
    elements.noteMessage.textContent = `Showing ${startDay}'s bakes`;
  }

  if (elements.statusSpoken) {
    const spoken = [getOpenStatusSentence()];
    if (!isToday) spoken.push(`Showing ${startDay}'s bakes.`);
    elements.statusSpoken.textContent = spoken.join(' ');
  }

  const selectableDays = [...bakeDays, ALL_BAKES];

  elements.pills.replaceChildren(
    ...selectableDays.map((day) =>
      createDayPill(day, {
        isToday: day === today,
        isSelected: day === startDay,
      })
    )
  );

  let selectedDay = startDay;

  const showDay = (day) => {
    selectedDay = day;
    const items = getDayItems(day);

    renderDay(day, today, items, elements, canOrderToday);
    updateTodayMarker(elements.pills, day, today);

    return items.length;
  };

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
  const dialogOrderBtn = document.getElementById('product-dialog-order');
  let lastTrigger = null;

  const openProductModal = (productName, day, trigger) => {
    const product = bakeItems.find((item) => item.name === productName);
    if (!product || !dialog || typeof dialog.showModal !== 'function') return;

    lastTrigger = trigger;
    dialogTitle.textContent = product.name;
    dialogImage.src = product.image;
    dialogImage.alt = product.imageAlt;
    dialogPrice.replaceChildren(
      ...createAccessiblePrice(product, 'product-price').childNodes
    );
    dialogDescription.textContent = product.description;
    dialogDays.textContent =
      product.days.length === bakeDays.length
        ? 'Monday to Saturday'
        : formatDayList(product.days);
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

    const actionLabel =
      day === today && canOrderToday ? 'Order now' : 'Pre-order';
    dialogOrderBtn.textContent = actionLabel;
    dialogOrderBtn.dataset.orderItem = product.name;
    dialogOrderBtn.dataset.orderDay = day;

    dialog.showModal();
  };

  if (dialog) {
    dialogClose?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      lastTrigger?.focus();
      lastTrigger = null;
    });
    dialogOrderBtn?.addEventListener('click', () => {
      const { orderItem, orderDay } = dialogOrderBtn.dataset;
      lastTrigger = null;
      dialog.close();
      if (!orderItem) return;
      window.dispatchEvent(
        new CustomEvent('bakery:select-item', {
          detail: { item: orderItem, day: orderDay },
        })
      );
    });
  }

  elements.products.addEventListener('click', (event) => {
    const orderButton = event.target.closest('[data-order-item]');
    if (orderButton) {
      window.dispatchEvent(
        new CustomEvent('bakery:select-item', {
          detail: {
            item: orderButton.dataset.orderItem,
            day: orderButton.dataset.orderDay,
          },
        })
      );
      return;
    }

    const detailsButton = event.target.closest('[data-product-details]');
    if (detailsButton) {
      openProductModal(
        detailsButton.dataset.productDetails,
        detailsButton.dataset.productDay,
        detailsButton
      );
    }
  });

  elements.pills.addEventListener('change', (event) => {
    const input = event.target.closest('input[name="bake-day"]');
    if (!input) return;

    const selectedDay = input.value;
    const itemCount = showDay(selectedDay);

    elements.status.textContent = describeDay(selectedDay, today, itemCount);

    if (elements.noteMessage) {
      elements.noteMessage.textContent = '';
    }

    if (elements.statusSpoken) {
      elements.statusSpoken.textContent = getOpenStatusSentence();
    }
  });

  window.addEventListener('bakery:tick', () => {
    const tickNow = getBakeryNow();
    const nextCanOrderToday = isBeforeClosingToday(tickNow);
    if (tickNow.weekday === today && nextCanOrderToday === canOrderToday)
      return;

    today = tickNow.weekday;
    canOrderToday = nextCanOrderToday;
    showDay(selectedDay);
  });
}
