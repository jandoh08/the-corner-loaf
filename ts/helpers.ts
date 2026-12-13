import {
  type BakeDay,
  type BakeItem,
  type Weekday,
  weekdays,
  bakeDays,
  bakeryTimeZone,
  openingHours,
  bakeItems,
  WHATSAPP_NUMBER,
  getBakeDays,
  getBakeItemPrice,
  isBakeItemActiveOnDate,
} from './data.js';

export interface BakeryTime {
  weekday: Weekday;
  time: number;
}

type OpenState =
  | { kind: 'open'; closes: number }
  | { kind: 'opens-today'; opens: number }
  | { kind: 'opens-later'; day: Weekday; offset: number; opens: number }
  | { kind: 'closed' };

type ValidationResult =
  | { valid: true; value: string; error: '' }
  | { valid: false; value: string; error: string };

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

export function formatCurrency(amount: number, unit = ''): string {
  const base = `GH₵ ${amount}`;
  return unit ? `${base} / ${unit}` : base;
}

export function formatPrice(product: BakeItem): string {
  const { amount, unitLabel } = getBakeItemPrice(product);
  return formatCurrency(amount, unitLabel);
}

export function createAccessiblePrice(
  amount: number,
  { unit = '', className = '' }: { unit?: string; className?: string } = {}
): HTMLSpanElement {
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

export function formatTime12Hour(
  decimalHour: number,
  { includeMinutes = true }: { includeMinutes?: boolean } = {}
): string {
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

export function formatHour(hour: number): string {
  return formatTime12Hour(hour, { includeMinutes: false });
}

export function formatSlotTime(decimalHour: number): string {
  return formatTime12Hour(decimalHour, { includeMinutes: true });
}

export function getBakeryDateKey(date: Date = new Date()): string {
  if (Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided to getBakeryDateKey');
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: bakeryTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: 'year' | 'month' | 'day'): string =>
    parts.find((part) => part.type === type)?.value ?? '';

  const year = get('year');
  const month = get('month');
  const day = get('day');
  if (!year || !month || !day) {
    throw new RangeError('Unable to resolve bakery date.');
  }
  return `${year}-${month}-${day}`;
}

function getAccraUtcFallback(date: Date): BakeryTime {
  const weekday = weekdays[date.getUTCDay()];
  if (!weekday) {
    throw new RangeError('Unable to resolve UTC weekday.');
  }

  return {
    weekday,
    time: date.getUTCHours() + date.getUTCMinutes() / 60,
  };
}

function parseBakeryTimeParts(
  date: Date,
  formatter: Intl.DateTimeFormat
): BakeryTime {
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  const rawWeekday = get('weekday');
  const weekday = weekdays.find((day) => day === rawWeekday);
  const rawHour = get('hour');
  const rawMinute = get('minute');
  const hour = Number(rawHour);
  const minute = Number(rawMinute);

  if (!weekday) {
    throw new Error(`Failed to parse bakery weekday for ${bakeryTimeZone}`);
  }
  if (rawHour === '' || !Number.isFinite(hour)) {
    throw new Error(`Failed to parse bakery hour for ${bakeryTimeZone}`);
  }
  if (rawMinute === '' || !Number.isFinite(minute)) {
    throw new Error(`Failed to parse bakery minute for ${bakeryTimeZone}`);
  }

  return {
    weekday,
    time: hour + minute / 60,
  };
}

export function getBakeryNow(date: Date = new Date()): BakeryTime {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided to getBakeryNow');
  }

  if (!bakeryTimeFormatter) {
    return getAccraUtcFallback(date);
  }

  try {
    return parseBakeryTimeParts(date, bakeryTimeFormatter);
  } catch {
    // Africa/Accra observes UTC+0 year-round (no DST), so UTC is an exact fallback.
    return getAccraUtcFallback(date);
  }
}

function resolveBakeryNow(
  nowOrDate: BakeryTime | Date = new Date()
): BakeryTime {
  if (nowOrDate instanceof Date) {
    return getBakeryNow(nowOrDate);
  }

  if (
    weekdays.some((weekday) => weekday === nowOrDate.weekday) &&
    Number.isFinite(nowOrDate.time)
  ) {
    return nowOrDate;
  }

  throw new RangeError('Invalid bakery time supplied.');
}

function findNextOpenDay(
  weekday: Weekday
): { day: Weekday; offset: number; opens: number } | null {
  const todayIndex = weekdays.indexOf(weekday);

  for (let offset = 1; offset <= 7; offset += 1) {
    const day = weekdays[(todayIndex + offset) % weekdays.length];
    if (!day) {
      throw new RangeError('Unable to resolve the next weekday.');
    }

    const hours = openingHours[day];

    if (hours) return { day, offset, opens: hours.open };
  }

  return null;
}

function getOpenState(nowOrDate: BakeryTime | Date = new Date()): OpenState {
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

function formatOpenWhen(
  state: Extract<OpenState, { kind: 'opens-later' }>,
  { withPreposition = false }: { withPreposition?: boolean } = {}
): string {
  if (state.offset === 1) return 'tomorrow';
  return withPreposition ? `on ${state.day}` : state.day;
}

export function isBakeryOpen(
  nowOrDate: BakeryTime | Date = new Date()
): boolean {
  return getOpenState(nowOrDate).kind === 'open';
}

export function getOpenStatus(
  nowOrDate: BakeryTime | Date = new Date()
): string {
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

export function getOpenStatusSentence(
  nowOrDate: BakeryTime | Date = new Date()
): string {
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

export function findBakeItem(name: string): BakeItem | null {
  return bakeItems.find((product) => product.name === name) ?? null;
}

export function getItemsForDay(
  day: Weekday,
  nowOrDate: BakeryTime | Date = new Date()
): BakeItem[] {
  if (day === 'Sunday') return [];
  const date = nowOrDate instanceof Date ? nowOrDate : new Date();
  const dateKey = getBakeryDateKey(date);
  return bakeItems.filter(
    (product) =>
      getBakeDays(product).includes(day) &&
      isBakeItemActiveOnDate(product, dateKey)
  );
}

export function getPreOrderItemsForDay(
  day: Weekday,
  nowOrDate: BakeryTime | Date = new Date()
): BakeItem[] {
  return getItemsForDay(day, nowOrDate).filter(
    (product) => product.preOrder.available
  );
}

export function getAvailableToday(
  nowOrDate: BakeryTime | Date = new Date()
): BakeItem[] {
  const { weekday } = resolveBakeryNow(nowOrDate);
  return getItemsForDay(weekday);
}

export function isBeforeClosingToday(
  nowOrDate: BakeryTime | Date = new Date()
): boolean {
  const { weekday, time } = resolveBakeryNow(nowOrDate);
  const hours = openingHours[weekday];

  return hours !== null && hours !== undefined && time < hours.close;
}

export function formatDayList(days: readonly string[]): string {
  const lastDay = days.at(-1);
  if (!lastDay) return '';
  if (days.length === 1) return lastDay;
  return `${days.slice(0, -1).join(', ')} & ${lastDay}`;
}

export function getDefaultDay(nowOrDate: BakeryTime | Date = new Date()): {
  day: Weekday;
  isToday: boolean;
} {
  const now = resolveBakeryNow(nowOrDate);
  const { weekday } = now;

  if (isBeforeClosingToday(now)) {
    return { day: weekday, isToday: true };
  }

  const next = findNextOpenDay(weekday);
  return { day: next ? next.day : bakeDays[0], isToday: false };
}

export function getNextBakeDay(day: BakeDay): BakeDay | null {
  const startIndex = bakeDays.indexOf(day);

  for (let offset = 1; offset <= bakeDays.length; offset += 1) {
    const candidate = bakeDays[(startIndex + offset) % bakeDays.length];
    if (!candidate) {
      throw new RangeError('Unable to resolve the next bake day.');
    }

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
} as const;

export function createStepperIcon(
  type: keyof typeof STEPPER_ICON_PATHS
): SVGSVGElement {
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

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function createWhatsAppLink(
  url: string,
  label = 'Open WhatsApp'
): HTMLAnchorElement {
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

export function validateCustomerName(rawValue: string): ValidationResult {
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

export function validateContactMessage(rawValue: string): ValidationResult {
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
