import {
  weekdays,
  bakeDays,
  bakeryTimeZone,
  openingHours,
  bakeItems,
  WHATSAPP_NUMBER,
  type Weekday,
} from './data';
import type { BakeDay, BakeItem, BakeSchedule, MonthDay } from './types';

export interface BakeryNow {
  weekday: Weekday;
  time: number;
}

export type NowInput = Date | BakeryNow | undefined;

export type PriceVariant = 'single' | 'slice' | 'loaf';

export type StepperIconType = 'close' | 'minus' | 'plus';

export interface ValidationResult {
  valid: boolean;
  value: string;
  error: string;
}

interface NextOpenDay {
  day: BakeDay;
  offset: number;
  opens: number;
}

type OpenState =
  | { kind: 'open'; closes: number }
  | { kind: 'opens-today'; opens: number }
  | ({ kind: 'opens-later' } & NextOpenDay)
  | { kind: 'closed' };

function isBakeDay(day: Weekday): day is BakeDay {
  return day !== 'Sunday';
}

const bakeryTimeFormatter: Intl.DateTimeFormat | null = (() => {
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
  if (product.pricing.kind === 'single') {
    return formatCurrency(product.pricing.price, product.pricing.unitLabel);
  }
  return `${formatCurrency(product.pricing.slicePrice, 'slice')} · ${formatCurrency(product.pricing.loafPrice, 'loaf')}`;
}

export function getItemPrice(
  product: BakeItem,
  variant: PriceVariant = 'single'
): number {
  if (product.pricing.kind === 'single') {
    return product.pricing.price;
  }
  return variant === 'loaf'
    ? product.pricing.loafPrice
    : product.pricing.slicePrice;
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

export function createAccessibleBakePrice(
  product: BakeItem,
  className = ''
): HTMLSpanElement {
  if (product.pricing.kind === 'single') {
    return createAccessiblePrice(product.pricing.price, {
      ...(product.pricing.unitLabel ? { unit: product.pricing.unitLabel } : {}),
      className,
    });
  }

  const container = document.createElement('span');
  if (className) container.className = className;

  const visual = document.createElement('span');
  visual.setAttribute('aria-hidden', 'true');
  visual.textContent = formatPrice(product);

  const sr = document.createElement('span');
  sr.className = 'sr-only';
  sr.textContent = `${product.pricing.slicePrice} Ghana cedis per slice, or ${product.pricing.loafPrice} Ghana cedis per loaf`;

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

function getAccraUtcFallback(date: Date): BakeryNow {
  const weekday = weekdays[date.getUTCDay()];
  if (!weekday) {
    throw new RangeError('Unable to resolve bakery weekday from UTC date.');
  }

  return {
    weekday,
    time: date.getUTCHours() + date.getUTCMinutes() / 60,
  };
}

function parseBakeryTimeParts(
  formatter: Intl.DateTimeFormat,
  date: Date
): BakeryNow {
  const parts = formatter.formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? '';
  const rawWeekday = get('weekday');
  const rawHour = get('hour');
  const rawMinute = get('minute');
  const hour = Number(rawHour);
  const minute = Number(rawMinute);
  const weekday = weekdays.find((day) => day === rawWeekday);

  const missingParts: string[] = [];
  if (!weekday) missingParts.push('weekday');
  if (rawHour === '' || !Number.isFinite(hour)) missingParts.push('hour');
  if (rawMinute === '' || !Number.isFinite(minute)) missingParts.push('minute');

  if (!weekday || missingParts.length > 0) {
    throw new Error(
      `Failed to parse bakery time parts (${missingParts.join(', ')}) for ${bakeryTimeZone}`
    );
  }

  return {
    weekday,
    time: hour + minute / 60,
  };
}

export function getBakeryNow(date: Date = new Date()): BakeryNow {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided to getBakeryNow');
  }

  if (!bakeryTimeFormatter) {
    return getAccraUtcFallback(date);
  }

  try {
    return parseBakeryTimeParts(bakeryTimeFormatter, date);
  } catch {
    // Africa/Accra observes UTC+0 year-round (no DST), so UTC is an exact fallback.
    return getAccraUtcFallback(date);
  }
}

function resolveBakeryNow(nowOrDate?: NowInput): BakeryNow {
  if (
    nowOrDate &&
    typeof nowOrDate === 'object' &&
    !(nowOrDate instanceof Date) &&
    'weekday' in nowOrDate &&
    'time' in nowOrDate
  ) {
    return nowOrDate;
  }

  return getBakeryNow(nowOrDate);
}

function findNextOpenDay(weekday: Weekday): NextOpenDay | null {
  const todayIndex = weekdays.indexOf(weekday);

  for (let offset = 1; offset <= 7; offset += 1) {
    const day = weekdays[(todayIndex + offset) % 7];
    if (!day) {
      throw new RangeError('Unable to resolve the next weekday.');
    }
    const hours = openingHours[day];

    if (hours && isBakeDay(day)) {
      return { day, offset, opens: hours.open };
    }
  }

  return null;
}

function getOpenState(nowOrDate?: NowInput): OpenState {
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
  state: NextOpenDay,
  { withPreposition = false }: { withPreposition?: boolean } = {}
): string {
  if (state.offset === 1) return 'tomorrow';
  return withPreposition ? `on ${state.day}` : state.day;
}

export function isBakeryOpen(nowOrDate?: NowInput): boolean {
  return getOpenState(nowOrDate).kind === 'open';
}

export function getOpenStatus(nowOrDate?: NowInput): string {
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

export function getOpenStatusSentence(nowOrDate?: NowInput): string {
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

export function getProductMax(product: BakeItem, fallbackMax = 10): number {
  if (!product.preOrder.available) return fallbackMax;
  const { maxQuantity } = product.preOrder;
  if (!Number.isInteger(maxQuantity) || maxQuantity < 1) {
    throw new RangeError(
      `Pre-order max quantity for ${product.name} must be a positive integer.`
    );
  }
  return Math.min(fallbackMax, maxQuantity);
}

export function getBakeryMonthDay(date: Date = new Date()): MonthDay {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date provided to getBakeryMonthDay');
  }

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      month: '2-digit',
      day: '2-digit',
      timeZone: bakeryTimeZone,
    }).formatToParts(date);
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (month && day) return `${month}-${day}` as MonthDay;
  } catch {
    // Fallback to UTC (Africa/Accra is UTC+0 year-round).
  }

  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${m}-${d}` as MonthDay;
}

export function isBakeItemActiveOnDate(
  product: BakeItem,
  monthDay: MonthDay = getBakeryMonthDay()
): boolean {
  if (product.schedule.kind !== 'seasonal') return true;

  const { from, until } = product.schedule;
  return from <= until
    ? from <= monthDay && monthDay <= until
    : monthDay >= from || monthDay <= until;
}

export function isItemAvailableOnDay(
  product: BakeItem,
  day: Weekday,
  monthDay: MonthDay = getBakeryMonthDay()
): boolean {
  if (!isBakeDay(day) || !isBakeItemActiveOnDate(product, monthDay)) {
    return false;
  }

  switch (product.schedule.kind) {
    case 'daily':
      return true;
    case 'specific-days':
      return product.schedule.days.includes(day);
    case 'seasonal':
      return (
        product.schedule.days === 'daily' || product.schedule.days.includes(day)
      );
  }
}

export function getItemsForDay(
  day: Weekday,
  monthDay: MonthDay = getBakeryMonthDay()
): BakeItem[] {
  return bakeItems.filter((product) =>
    isItemAvailableOnDay(product, day, monthDay)
  );
}

export function getPreOrderItemsForDay(
  day: Weekday,
  monthDay: MonthDay = getBakeryMonthDay()
): BakeItem[] {
  return getItemsForDay(day, monthDay).filter(
    (product) => product.preOrder.available
  );
}

export function getAvailableToday(nowOrDate?: NowInput): BakeItem[] {
  const { weekday } = resolveBakeryNow(nowOrDate);
  return getItemsForDay(weekday);
}

export function isBeforeClosingToday(nowOrDate?: NowInput): boolean {
  const { weekday, time } = resolveBakeryNow(nowOrDate);
  const hours = openingHours[weekday];

  return hours !== null && time < hours.close;
}

export function formatDayList(days: readonly string[]): string {
  if (days.length === 0) return '';
  const first = days[0];
  if (!first) return '';
  if (days.length === 1) return first;
  const last = days.at(-1);
  if (!last) return '';
  return `${days.slice(0, -1).join(', ')} & ${last}`;
}

export function formatBakeSchedule(schedule: BakeSchedule): string {
  switch (schedule.kind) {
    case 'daily':
      return 'Monday to Saturday';
    case 'specific-days':
      return formatDayList(schedule.days);
    case 'seasonal': {
      const daysLabel =
        schedule.days === 'daily'
          ? 'Monday to Saturday'
          : formatDayList(schedule.days);
      return `${schedule.season} (${daysLabel})`;
    }
  }
}

export function getDefaultDay(nowOrDate?: NowInput): {
  day: BakeDay;
  isToday: boolean;
} {
  const now = resolveBakeryNow(nowOrDate);
  const { weekday } = now;

  if (isBakeDay(weekday) && isBeforeClosingToday(now)) {
    return { day: weekday, isToday: true };
  }

  const next = findNextOpenDay(weekday);
  const firstBakeDay = bakeDays[0];
  if (!next && !firstBakeDay) {
    throw new RangeError('No bake day is configured.');
  }
  return { day: next ? next.day : firstBakeDay, isToday: false };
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
const STEPPER_ICON_PATHS: Record<StepperIconType, string> = {
  close: 'M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5',
  minus: 'M3.5 8 L12.5 8',
  plus: 'M8 3.5 L8 12.5 M3.5 8 L12.5 8',
};

export function createStepperIcon(type: StepperIconType): SVGSVGElement {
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
  path.setAttribute('d', STEPPER_ICON_PATHS[type]);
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
    return { valid: false, value, error: 'Please enter a valid message.' };
  }

  return { valid: true, value, error: '' };
}
