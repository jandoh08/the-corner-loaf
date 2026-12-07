import {
  weekdays,
  bakeDays,
  bakeryTimeZone,
  openingHours,
  bakeItems,
  WHATSAPP_NUMBER,
} from './data.js';

const bakeryTimeFormatter = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
  timeZone: bakeryTimeZone,
});

function to12HourParts(decimalHour) {
  const totalMinutes = Math.round(decimalHour * 60);
  const hour24 = Math.floor(totalMinutes / 60) % 24;
  const minutes = String(totalMinutes % 60).padStart(2, '0');
  const hour12 = hour24 % 12 || 12;
  const period = hour24 >= 12 ? 'pm' : 'am';

  return { hour12, minutes, period };
}

export function formatPrice(product) {
  const base = `GH₵ ${product.price}`;
  return product.priceUnit ? `${base} / ${product.priceUnit}` : base;
}

export function formatHour(decimalHour) {
  const { hour12, period } = to12HourParts(decimalHour);
  return `${hour12}${period}`;
}

export function formatSlotTime(decimalHour) {
  const { hour12, minutes, period } = to12HourParts(decimalHour);
  return `${hour12}:${minutes}${period}`;
}

export function getBakeryNow(date = new Date()) {
  try {
    const parts = bakeryTimeFormatter.formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
    const weekday = get('weekday');
    const rawHour = get('hour');
    const rawMinute = get('minute');
    const hour = Number(rawHour);
    const minute = Number(rawMinute);

    if (
      weekday &&
      rawHour !== '' &&
      Number.isFinite(hour) &&
      rawMinute !== '' &&
      Number.isFinite(minute)
    ) {
      return {
        weekday,
        time: hour + minute / 60,
      };
    }
  } catch {
    // Fall back to UTC+0 below if Intl.DateTimeFormat fails
  }

  // Africa/Accra is UTC+0 year-round with no DST
  return {
    weekday: weekdays[date.getUTCDay()],
    time: date.getUTCHours() + date.getUTCMinutes() / 60,
  };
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

function getOpenState(date = new Date()) {
  const { weekday, time } = getBakeryNow(date);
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

export function isBakeryOpen(date = new Date()) {
  return getOpenState(date).kind === 'open';
}

function formatNextOpenWhen(state, prefix = '') {
  return state.offset === 1 ? 'tomorrow' : `${prefix}${state.day}`;
}

export function getOpenStatus(date = new Date()) {
  const state = getOpenState(date);

  switch (state.kind) {
    case 'open':
      return `Open now · Closes ${formatHour(state.closes)}`;
    case 'opens-today':
      return `Closed · Opens today at ${formatHour(state.opens)}`;
    case 'opens-later':
      return `Closed · Opens ${formatNextOpenWhen(state)} at ${formatHour(state.opens)}`;
    default:
      return 'Closed';
  }
}

export function getOpenStatusSentence(date = new Date()) {
  const state = getOpenState(date);

  switch (state.kind) {
    case 'open':
      return `The bakery is open now and closes at ${formatHour(state.closes)}.`;
    case 'opens-today':
      return `The bakery is closed right now and opens today at ${formatHour(state.opens)}.`;
    case 'opens-later':
      return `The bakery is closed right now and opens ${formatNextOpenWhen(state, 'on ')} at ${formatHour(state.opens)}.`;
    default:
      return 'The bakery is closed.';
  }
}

export function getItemsForDay(day) {
  return bakeItems.filter((product) => product.days.includes(day));
}

export function getAvailableToday(now = getBakeryNow()) {
  return getItemsForDay(now.weekday);
}

export function isBeforeClosingToday(now = getBakeryNow()) {
  const hours = openingHours[now.weekday];

  return Boolean(hours) && now.time < hours.close;
}

// "Tuesday & Friday", "Monday, Wednesday & Friday" (for scattered bake days)
export function formatDayList(days) {
  if (days.length === 1) return days[0];
  return `${days.slice(0, -1).join(', ')} & ${days.at(-1)}`;
}

// "Monday to Friday" (for consecutive days that share the same opening hours)
export function formatDayRange(days) {
  if (days.length === 1) return days[0];
  if (days.length === 2) return `${days[0]} and ${days[1]}`;
  return `${days[0]} to ${days.at(-1)}`;
}

export function bindPageLifecycle(start, stop) {
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) start();
  });
}

export function getDefaultDay(now = getBakeryNow()) {
  if (isBeforeClosingToday(now)) {
    return { day: now.weekday, isToday: true };
  }

  const next = findNextOpenDay(now.weekday);
  return { day: next ? next.day : bakeDays[0], isToday: false };
}

export function buildWhatsAppUrl(text) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function createWhatsAppLink(url) {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Open WhatsApp';
  return link;
}

export function getNextBakeDay(day) {
  const startIndex = bakeDays.indexOf(day);

  for (let offset = 1; offset <= bakeDays.length; offset += 1) {
    const candidate = bakeDays[(startIndex + offset) % bakeDays.length];

    if (bakeItems.some((product) => product.days.includes(candidate))) {
      return candidate;
    }
  }

  return null;
}
