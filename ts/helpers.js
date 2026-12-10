import {
  weekdays,
  bakeDays,
  bakeryTimeZone,
  openingHours,
  bakeItems,
  WHATSAPP_NUMBER,
  getBakeDays,
  getBakeItemPrice,
} from './data.js';

const bakeryTimeFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('en', {
      weekday: 'long',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
      timeZone: bakeryTimeZone,
    });
  } catch {
    return null;
  }
})();

export function formatCurrency(amount, unit = '') {
  const base = `GH₵ ${amount}`;
  return unit ? `${base} / ${unit}` : base;
}

export function formatPrice(product) {
  const { amount, unitLabel } = getBakeItemPrice(product);
  return formatCurrency(amount, unitLabel);
}

export function createAccessiblePrice(
  amount,
  { unit = '', className = '' } = {}
) {
  const container = document.createElement('span');
  if (className) container.className = className;

  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  visual.textContent = formatCurrency(amount, unit);

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  const unitText = unit ? ` per ${unit}` : '';
  sr.textContent = `${amount} Ghana cedis${unitText}`;

  container.append(visual, sr);
  return container;
}

export function formatTime12Hour(decimalHour, { includeMinutes = true } = {}) {
  const totalMinutes = Math.round(decimalHour * 60);
  const hour24 = ((Math.floor(totalMinutes / 60) % 24) + 24) % 24;
  const minutes = ((totalMinutes % 60) + 60) % 60;
  const hour12 = hour24 % 12 || 12;
  const period = hour24 >= 12 ? 'pm' : 'am';

  if (!includeMinutes && minutes === 0) {
    return `${hour12}${period}`;
  }

  return `${hour12}:${String(minutes).padStart(2, '0')}${period}`;
}

export function formatHour(hour) {
  return formatTime12Hour(hour, { includeMinutes: false });
}

export function formatSlotTime(decimalHour) {
  return formatTime12Hour(decimalHour, { includeMinutes: true });
}

function getAccraUtcFallback(date) {
  return {
    weekday: weekdays[date.getUTCDay()],
    time: date.getUTCHours() + date.getUTCMinutes() / 60,
  };
}

function parseBakeryTimeParts(date) {
  const parts = bakeryTimeFormatter.formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  const weekday = get('weekday');
  const rawHour = get('hour');
  const rawMinute = get('minute');
  const hour = Number(rawHour);
  const minute = Number(rawMinute);

  const missingParts = [];
  if (!weekdays.includes(weekday)) missingParts.push('weekday');
  if (rawHour === '' || !Number.isFinite(hour)) missingParts.push('hour');
  if (rawMinute === '' || !Number.isFinite(minute)) missingParts.push('minute');

  if (missingParts.length > 0) {
    throw new Error(
      `Failed to parse bakery time parts (${missingParts.join(', ')}) for ${bakeryTimeZone}`
    );
  }

  return {
    weekday,
    time: hour + minute / 60,
  };
}

export function getBakeryNow(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided to getBakeryNow');
  }

  if (!bakeryTimeFormatter) {
    return getAccraUtcFallback(date);
  }

  try {
    return parseBakeryTimeParts(date);
  } catch {
    // Africa/Accra observes UTC+0 year-round (no DST), so UTC is an exact fallback.
    return getAccraUtcFallback(date);
  }
}

function resolveBakeryNow(nowOrDate) {
  if (
    nowOrDate &&
    typeof nowOrDate === 'object' &&
    !(nowOrDate instanceof Date) &&
    typeof nowOrDate.weekday === 'string' &&
    typeof nowOrDate.time === 'number'
  ) {
    return nowOrDate;
  }

  return getBakeryNow(nowOrDate);
}

function findNextOpenDay(weekday) {
  const todayIndex = weekdays.indexOf(weekday);

  for (let offset = 1; offset <= 7; offset += 1) {
    const day = weekdays[(todayIndex + offset) % 7];
    const hours = openingHours[day];

    if (hours) return { day, offset, opens: hours.open };
  }

  return null;
}

function getOpenState(nowOrDate) {
  const { weekday, time } = resolveBakeryNow(nowOrDate);
  const hours = openingHours[weekday];

  if (hours && time >= hours.open && time < hours.close) {
    return { kind: 'open', closes: hours.close };
  }

  if (hours && time < hours.open) {
    return { kind: 'opens-today', opens: hours.open };
  }

  const next = findNextOpenDay(weekday);
  return next ? { kind: 'opens-later', ...next } : { kind: 'closed' };
}

function formatOpenWhen(state, { withPreposition = false } = {}) {
  if (state.offset === 1) return 'tomorrow';
  return withPreposition ? `on ${state.day}` : state.day;
}

export function isBakeryOpen(nowOrDate) {
  return getOpenState(nowOrDate).kind === 'open';
}

export function getOpenStatus(nowOrDate) {
  const state = getOpenState(nowOrDate);

  switch (state.kind) {
    case 'open':
      return `Open now · Closes ${formatHour(state.closes)}`;
    case 'opens-today':
      return `Closed · Opens today at ${formatHour(state.opens)}`;
    case 'opens-later': {
      const when = formatOpenWhen(state);
      return `Closed · Opens ${when} at ${formatHour(state.opens)}`;
    }
    default:
      return 'Closed';
  }
}

export function getOpenStatusSentence(nowOrDate) {
  const state = getOpenState(nowOrDate);

  switch (state.kind) {
    case 'open':
      return `The bakery is open now and closes at ${formatHour(state.closes)}.`;
    case 'opens-today':
      return `The bakery is closed right now and opens today at ${formatHour(state.opens)}.`;
    case 'opens-later': {
      const when = formatOpenWhen(state, { withPreposition: true });
      return `The bakery is closed right now and opens ${when} at ${formatHour(state.opens)}.`;
    }
    default:
      return 'The bakery is closed.';
  }
}

export function findBakeItem(name) {
  return bakeItems.find((product) => product.name === name) ?? null;
}

export function getItemsForDay(day) {
  return bakeItems.filter((product) => getBakeDays(product).includes(day));
}

export function getAvailableToday(nowOrDate) {
  const { weekday } = resolveBakeryNow(nowOrDate);
  return getItemsForDay(weekday);
}

export function isBeforeClosingToday(nowOrDate) {
  const { weekday, time } = resolveBakeryNow(nowOrDate);
  const hours = openingHours[weekday];

  return Boolean(hours) && time < hours.close;
}

export function formatDayList(days) {
  if (days.length === 1) return days[0];
  return `${days.slice(0, -1).join(', ')} & ${days.at(-1)}`;
}

export function getDefaultDay(nowOrDate) {
  const now = resolveBakeryNow(nowOrDate);
  const { weekday } = now;

  if (isBeforeClosingToday(now)) {
    return { day: weekday, isToday: true };
  }

  const next = findNextOpenDay(weekday);
  return { day: next ? next.day : bakeDays[0], isToday: false };
}

export function getNextBakeDay(day) {
  const startIndex = bakeDays.indexOf(day);

  for (let offset = 1; offset <= bakeDays.length; offset += 1) {
    const candidate = bakeDays[(startIndex + offset) % bakeDays.length];

    if (getItemsForDay(candidate).length > 0) {
      return candidate;
    }
  }

  return null;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const STEPPER_ICON_PATHS = {
  close: 'M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5',
  minus: 'M3.5 8 L12.5 8',
  plus: 'M8 3.5 L8 12.5 M3.5 8 L12.5 8',
};

export function createStepperIcon(type) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.25');
  svg.setAttribute('stroke-linecap', 'round');

  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', STEPPER_ICON_PATHS[type] ?? STEPPER_ICON_PATHS.plus);
  svg.appendChild(path);
  return svg;
}

export function buildWhatsAppUrl(message) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function createWhatsAppLink(url, label = 'Open WhatsApp') {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = label;
  return link;
}

const NAME_PATTERN = /^(?=.*\p{L})[\p{L}\p{M}\s.'’-]+$/u;
const MEANINGFUL_TEXT_PATTERN = /[\p{L}\p{N}]/u;
const MAX_NAME_LENGTH = 80;
const MAX_MESSAGE_LENGTH = 1000;

export function validateCustomerName(rawValue) {
  const value = rawValue.trim().replace(/\s+/g, ' ');

  if (!value) {
    return { valid: false, value, error: 'Please enter your name.' };
  }

  if (value.length > MAX_NAME_LENGTH) {
    return {
      valid: false,
      value,
      error: `Please enter a shorter name (${MAX_NAME_LENGTH} characters or fewer).`,
    };
  }

  if (!NAME_PATTERN.test(value)) {
    return {
      valid: false,
      value,
      error:
        'Please enter a valid name using letters (for example, Ama Mensah).',
    };
  }

  return { valid: true, value, error: '' };
}

export function validateContactMessage(rawValue) {
  const value = rawValue.trim();

  if (!value) {
    return { valid: false, value, error: 'Please enter a message.' };
  }

  if (value.length > MAX_MESSAGE_LENGTH) {
    return {
      valid: false,
      value,
      error: `Please keep your message under ${MAX_MESSAGE_LENGTH.toLocaleString('en')} characters.`,
    };
  }

  if (!MEANINGFUL_TEXT_PATTERN.test(value)) {
    return {
      valid: false,
      value,
      error: 'Please enter a valid message.',
    };
  }

  return { valid: true, value, error: '' };
}
