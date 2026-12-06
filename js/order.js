import { bakeItems, openingHours, weekdays } from './data.js';
import {
  buildWhatsAppUrl,
  createWhatsAppLink,
  formatPrice,
  formatSlotTime,
  getAvailableToday,
  getBakeryNow,
  getItemsForDay,
  isBeforeClosingToday,
} from './helpers.js';

const PICKUP_ADDRESS = '17 Boundary Road, East Legon';
const SLOT_LENGTH = 0.5;

function populateSelect(select, placeholder, options) {
  select.replaceChildren(new Option(placeholder, ''));
  options.forEach(({ value, label }) => {
    select.append(new Option(label, value));
  });
}

function spokenPrice(product) {
  return `${product.price} cedis${product.priceUnit ? ` per ${product.priceUnit}` : ''}`;
}

function toOption(product) {
  return {
    value: product.name,
    label: `${product.name} (${spokenPrice(product)})`,
  };
}

function getTimeSlots(day, after = 0) {
  const hours = openingHours[day];
  if (!hours) return [];

  const slots = [];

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

function getUpcomingDays(todayWeekday = getBakeryNow().weekday) {
  const todayIndex = weekdays.indexOf(todayWeekday);
  const days = [];

  for (let offset = 1; offset <= 6; offset += 1) {
    const day = weekdays[(todayIndex + offset) % 7];

    if (openingHours[day]) {
      days.push({
        value: day,
        label: offset === 1 ? `Tomorrow (${day})` : day,
      });
    }
  }

  return days;
}

export function initOrderForm() {
  const form = document.getElementById('order-form');
  const itemSelect = document.getElementById('order-item-select');
  const daySelect = document.getElementById('order-day');
  const dayField = document.getElementById('order-day-field');
  const timeSelect = document.getElementById('order-time');
  const quantity = document.getElementById('order-quantity');
  const nameInput = document.getElementById('order-name');
  const help = document.getElementById('order-form-help');
  const totalEl = document.getElementById('order-total');
  const status = document.getElementById('order-status');
  const todayRadio = form?.querySelector('input[value="today-order"]');
  const preorderRadio = form?.querySelector('input[value="pre-order"]');

  if (
    !form ||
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
    return;
  }

  let todayAvailable = true;
  let availableToday = [];
  const isTodayOrder = () => todayRadio.checked;

  // Fall back to default bounds if min/max attributes are omitted in markup
  const min = Number(quantity.min) || 1;
  const max = Number(quantity.max) || 10;

  const clampValue = (rawValue) => {
    const value = Math.trunc(Number(rawValue));
    if (!Number.isFinite(value) || value < min) return min;
    return Math.min(max, value);
  };

  const updateTotal = () => {
    if (!totalEl) return null;

    const product = bakeItems.find((item) => item.name === itemSelect.value);
    if (!product) {
      totalEl.hidden = true;
      totalEl.textContent = '';
      return null;
    }

    const qty = clampValue(quantity.value);
    const total = product.price * qty;
    totalEl.textContent = `Total: GH₵ ${total} (${qty} × ${formatPrice(product)})`;
    totalEl.hidden = false;
    return { product, qty, total };
  };

  const refill = (select, placeholder, options) => {
    const previous = select.value;

    populateSelect(select, placeholder, options);
    select.disabled = options.length === 0;

    if (options.some((option) => option.value === previous)) {
      select.value = previous;
    }
  };

  const updateItems = () => {
    let products = [];
    let placeholder = 'Select an item';

    if (isTodayOrder()) {
      products = availableToday;
    } else if (daySelect.value) {
      products = getItemsForDay(daySelect.value);
    } else {
      placeholder = 'Choose a collection day';
    }

    refill(itemSelect, placeholder, products.map(toOption));
    updateTotal();
  };

  const updateTimes = (now = getBakeryNow()) => {
    let slots = [];
    let placeholder = 'Select a time';

    if (isTodayOrder()) {
      slots = getTimeSlots(now.weekday, now.time);
    } else if (daySelect.value) {
      slots = getTimeSlots(daySelect.value);
    } else {
      placeholder = 'Choose a collection day';
    }

    refill(timeSelect, placeholder, slots);
  };

  const updateChoices = (now) => {
    updateItems();
    updateTimes(now);
  };

  const updateType = (now) => {
    const today = isTodayOrder();

    dayField.hidden = today;
    daySelect.required = !today;

    if (today) {
      help.textContent = "Today's order: showing only what is baked today.";
    } else {
      help.textContent = todayAvailable
        ? 'Pre-order: pick the day you will collect, then choose from what is baked that day.'
        : "Today's pick-up times are closed. Pick the day you will collect, then choose from what is baked that day.";
    }

    updateChoices(now);
  };

  const setDefaults = () => {
    const now = getBakeryNow();

    availableToday = getAvailableToday(now);
    todayAvailable =
      isBeforeClosingToday(now) &&
      getTimeSlots(now.weekday, now.time).length > 0;
    todayRadio.disabled = !todayAvailable;
    (todayAvailable ? todayRadio : preorderRadio).checked = true;
    populateSelect(daySelect, 'Select a day', getUpcomingDays(now.weekday));
    updateType(now);
  };

  const syncOrderAvailability = () => {
    const now = getBakeryNow();
    const wasTodayAvailable = todayAvailable;

    availableToday = getAvailableToday(now);
    todayAvailable =
      isBeforeClosingToday(now) &&
      getTimeSlots(now.weekday, now.time).length > 0;
    todayRadio.disabled = !todayAvailable;

    if (isTodayOrder() && !todayAvailable) {
      preorderRadio.checked = true;
      populateSelect(daySelect, 'Select a day', getUpcomingDays(now.weekday));
      updateType(now);
      return;
    }

    if (isTodayOrder()) {
      updateTimes(now);
    } else if (wasTodayAvailable !== todayAvailable) {
      help.textContent = todayAvailable
        ? 'Pre-order: pick the day you will collect, then choose from what is baked that day.'
        : "Today's pick-up times are closed. Pick the day you will collect, then choose from what is baked that day.";
    }
  };

  setDefaults();
  window.addEventListener('bakery:tick', syncOrderAvailability);

  const fields = [nameInput, daySelect, timeSelect, itemSelect, quantity];

  const clearFieldError = (field) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  };

  const clearStatus = () => {
    status.classList.remove('is-error');
    status.textContent = '';
  };

  const clearAllErrors = () => {
    fields.forEach(clearFieldError);
    if (status.classList.contains('is-error')) {
      clearStatus();
    }
  };

  window.addEventListener('bakery:select-item', (event) => {
    const { item, day } = event.detail ?? {};
    if (!item) return;

    const now = getBakeryNow();
    availableToday = getAvailableToday(now);
    todayAvailable =
      isBeforeClosingToday(now) &&
      getTimeSlots(now.weekday, now.time).length > 0;
    todayRadio.disabled = !todayAvailable;

    clearAllErrors();
    clearStatus();

    if (day === now.weekday && todayAvailable) {
      todayRadio.checked = true;
      updateType(now);
    } else {
      preorderRadio.checked = true;
      populateSelect(daySelect, 'Select a day', getUpcomingDays(now.weekday));
      updateType(now);

      const upcomingOptions = Array.from(daySelect.options)
        .map((option) => option.value)
        .filter(Boolean);
      const targetDay =
        day &&
        day !== 'All Bakes' &&
        upcomingOptions.includes(day) &&
        getItemsForDay(day).some((product) => product.name === item)
          ? day
          : upcomingOptions.find((candidate) =>
              getItemsForDay(candidate).some((product) => product.name === item)
            );

      if (targetDay) {
        daySelect.value = targetDay;
        updateChoices(now);
      }
    }

    if (
      Array.from(itemSelect.options).some((option) => option.value === item)
    ) {
      itemSelect.value = item;
      updateTotal();
    }

    const orderSection = document.getElementById('order-section') ?? form;
    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    orderSection.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });

    const nextField = !nameInput.value.trim()
      ? nameInput
      : !timeSelect.value
        ? timeSelect
        : quantity;
    nextField.focus({ preventScroll: true });
  });

  todayRadio.addEventListener('change', () => {
    clearAllErrors();
    clearStatus();
    updateType();
  });
  preorderRadio.addEventListener('change', () => {
    clearAllErrors();
    clearStatus();
    updateType();
  });
  daySelect.addEventListener('change', () => {
    clearFieldError(daySelect);
    clearFieldError(itemSelect);
    clearFieldError(timeSelect);
    clearStatus();
    updateChoices();
  });

  // Quantity bounds and clamping are initialized above for updateTotal()

  const clampQuantity = () => {
    quantity.value = clampValue(quantity.value);
  };

  quantity.addEventListener('change', () => {
    clampQuantity();
    updateTotal();
  });

  quantity.addEventListener('input', updateTotal);
  itemSelect.addEventListener('change', updateTotal);

  fields.forEach((field) => {
    const eventName = field.tagName === 'SELECT' ? 'change' : 'input';
    field.addEventListener(eventName, () => {
      if (field.getAttribute('aria-invalid') !== 'true') return;
      clearFieldError(field);
      if (status.classList.contains('is-error')) {
        clearStatus();
      }
    });
  });

  quantity.addEventListener('keydown', (event) => {
    if (['-', '+', '.', ',', 'e', 'E'].includes(event.key)) {
      event.preventDefault();
    }
  });

  form.addEventListener('click', (event) => {
    const button = event.target.closest('[data-step]');
    if (!button) return;

    const current = Number(quantity.value) || min;
    quantity.value = clampValue(current + Number(button.dataset.step));
    updateTotal();
    if (quantity.getAttribute('aria-invalid') === 'true') {
      clearFieldError(quantity);
      if (status.classList.contains('is-error')) {
        clearStatus();
      }
    }
  });

  const showOrderError = (field, message) => {
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', 'order-status');
    status.classList.add('is-error');
    status.textContent = message;
    field.focus();
  };

  let isSubmitting = false;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    clearAllErrors();

    const customerName = nameInput.value.trim();
    if (!customerName) {
      showOrderError(nameInput, 'Please enter your name.');
      return;
    }

    const today = isTodayOrder();
    if (!today && !daySelect.value) {
      showOrderError(daySelect, 'Please select a collection day.');
      return;
    }

    if (!timeSelect.value) {
      showOrderError(timeSelect, 'Please select a pick-up time.');
      return;
    }

    const selectedItem = itemSelect.selectedOptions[0];
    if (!itemSelect.value || !selectedItem) {
      showOrderError(itemSelect, 'Please select an item to order.');
      return;
    }

    const rawQuantity = Number(quantity.value);
    if (!Number.isInteger(rawQuantity) || rawQuantity < min) {
      showOrderError(
        quantity,
        `Please enter a whole quantity of at least ${min}.`
      );
      return;
    }

    if (rawQuantity > max) {
      showOrderError(
        quantity,
        `The most you can order here is ${max} per order. For more, send us a message.`
      );
      return;
    }

    isSubmitting = true;
    setTimeout(() => {
      isSubmitting = false;
    }, 1000);

    const selectedProduct = bakeItems.find(
      (item) => item.name === itemSelect.value
    );
    const totalLine = selectedProduct
      ? `• Total: GH₵ ${selectedProduct.price * rawQuantity}`
      : null;

    const message = [
      "Hello Marcus! I'd like to order from The Corner Loaf:",
      '',
      `• Type: ${today ? "Today's order" : 'Pre-order'}`,
      `• Collection: ${today ? 'Today' : daySelect.value} at ${timeSelect.value}`,
      `• Item: ${selectedItem.textContent}`,
      `• Quantity: ${rawQuantity}`,
      ...(totalLine ? [totalLine] : []),
      `• Name: ${customerName}`,
      '',
      `Pick-up: ${PICKUP_ADDRESS}.`,
    ].join('\n');

    const url = buildWhatsAppUrl(message);

    window.open(url, '_blank', 'noopener,noreferrer');

    const fallback = createWhatsAppLink(url);

    form.reset();
    setDefaults();
    status.classList.remove('is-error');
    status.replaceChildren(
      'Your order is ready in WhatsApp. Press send there to place it. Did WhatsApp not open? ',
      fallback
    );
  });
}
