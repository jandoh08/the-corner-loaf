export const bakeDays = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type BakeDay = (typeof bakeDays)[number];

export const weekdays = ['Sunday', ...bakeDays] as const;
export type Weekday = (typeof weekdays)[number];
export const ALL_BAKES = 'All Bakes';

const baseUrl = import.meta.env.BASE_URL;

export type Allergen = 'Wheat (gluten)' | 'Dairy' | 'Eggs';
export type DietaryPreference = 'Vegetarian' | 'Vegan';
export type DietaryFilter = DietaryPreference | 'Dairy-free';

export const dietaryPreferences = [
  'Vegetarian',
  'Vegan',
] as const satisfies readonly DietaryPreference[];

export const dietaryFilters = [
  ...dietaryPreferences,
  'Dairy-free',
] as const satisfies readonly DietaryFilter[];

export type BakeSchedule =
  | { kind: 'daily' }
  | { kind: 'specific-days'; days: readonly [BakeDay, ...BakeDay[]] }
  | {
      kind: 'seasonal';
      season: string;
      from: MonthDay;
      until: MonthDay;
      days: 'daily' | readonly [BakeDay, ...BakeDay[]];
    };

export type Pricing =
  | { kind: 'single'; price: number; unitLabel?: string }
  | { kind: 'slice-and-loaf'; slicePrice: number; loafPrice: number };

export type BakeVariant = 'slice' | 'loaf';

export type MonthDay = `${number}${number}-${number}${number}`;

export type PreOrderRule =
  | { available: false; reason?: string }
  | { available: true; minNoticeDays: 1 | 2 | 3; maxQuantity: number };

export interface BakeItem {
  id: string;
  name: string;
  description: string;
  schedule: BakeSchedule;
  pricing: Pricing;
  preOrder: PreOrderRule;
  image: string;
  imageAlt: string;
  ingredients: string;
  allergens: readonly Allergen[];
  dietaryPreferences: readonly DietaryPreference[];
  dietaryNote?: string;
}

export function getProductMax(product: BakeItem, fallback: number): number {
  if (!product.preOrder.available) return fallback;

  const { maxQuantity } = product.preOrder;
  if (!Number.isInteger(maxQuantity) || maxQuantity < 1) {
    throw new RangeError(
      `Pre-order max quantity for ${product.name} must be a positive integer.`
    );
  }

  return Math.min(fallback, maxQuantity);
}

export const bakeItems: BakeItem[] = [
  {
    id: 'sourdough-loaf',
    name: 'Sourdough Loaf',
    description:
      'Classic long-ferment sourdough, crusty outside and chewy inside.',
    schedule: { kind: 'specific-days', days: ['Tuesday', 'Friday'] },
    pricing: { kind: 'single', price: 35 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/sourdough-loaf.webp`,
    imageAlt: 'Sourdough loaf with a floured, scored crust',
    ingredients: 'Unbleached wheat flour, water, sourdough starter, sea salt',
    allergens: ['Wheat (gluten)'],
    dietaryPreferences: ['Vegetarian', 'Vegan'],
    dietaryNote: 'Vegan & dairy-free',
  },
  {
    id: 'whole-wheat-loaf',
    name: 'Whole Wheat Loaf',
    description: 'Dense, nutty whole wheat. Great for toast and sandwiches.',
    schedule: {
      kind: 'specific-days',
      days: ['Monday', 'Wednesday', 'Friday'],
    },
    pricing: { kind: 'single', price: 28 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/whole-wheat-loaf.webp`,
    imageAlt: 'Hearty whole wheat bread loaf with a textured crust',
    ingredients: 'Whole wheat flour, water, honey, yeast, sunflower oil, salt',
    allergens: ['Wheat (gluten)'],
    dietaryPreferences: ['Vegetarian'],
    dietaryNote: 'Dairy-free',
  },
  {
    id: 'chin-chin',
    name: 'Chin Chin',
    description: 'Crunchy, lightly sweetened. Comes in a bag of 200g.',
    schedule: { kind: 'specific-days', days: bakeDays },
    pricing: { kind: 'single', price: 20 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/chin-chin.webp`,
    imageAlt: 'Crunchy golden-brown chin chin snack pieces',
    ingredients:
      'Wheat flour, sugar, butter, milk, eggs, nutmeg, vegetable oil',
    allergens: ['Wheat (gluten)', 'Dairy', 'Eggs'],
    dietaryPreferences: [],
  },
  {
    id: 'butter-croissants',
    name: 'Butter Croissants',
    description: 'Buttery, flaky croissants. Baked fresh in the morning only.',
    schedule: { kind: 'specific-days', days: ['Saturday'] },
    pricing: { kind: 'single', price: 18 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/butter-croissants.webp`,
    imageAlt: 'Flaky, golden-brown baked butter croissants',
    ingredients:
      'Wheat flour, cultured butter, milk, sugar, yeast, egg wash, salt',
    allergens: ['Wheat (gluten)', 'Dairy', 'Eggs'],
    dietaryPreferences: ['Vegetarian'],
    dietaryNote: 'Vegetarian',
  },
  {
    id: 'banana-bread',
    name: 'Banana Bread',
    description:
      'Moist banana bread, not too sweet. Sold by the slice or full loaf.',
    schedule: { kind: 'specific-days', days: ['Thursday', 'Saturday'] },
    pricing: { kind: 'slice-and-loaf', slicePrice: 15, loafPrice: 50 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/banana-bread.webp`,
    imageAlt: 'Banana bread loaf sliced to show its soft crumb',
    ingredients:
      'Ripe bananas, wheat flour, eggs, butter, brown sugar, baking soda',
    allergens: ['Wheat (gluten)', 'Eggs', 'Dairy'],
    dietaryPreferences: ['Vegetarian'],
    dietaryNote: 'Vegetarian',
  },
  {
    id: 'meat-pies',
    name: 'Meat Pies',
    description:
      'Short-crust pastry filled with spiced minced meat and vegetables.',
    schedule: { kind: 'specific-days', days: ['Wednesday', 'Friday'] },
    pricing: { kind: 'single', price: 12 },
    preOrder: { available: true, minNoticeDays: 1, maxQuantity: 10 },
    image: `${baseUrl}images/meat-pie.webp`,
    imageAlt: 'Meat pie with crimped flaky pastry edges',
    ingredients:
      'Wheat flour, butter, minced beef, potatoes, carrots, onions, spices',
    allergens: ['Wheat (gluten)', 'Dairy'],
    dietaryPreferences: [],
    dietaryNote: 'Contains beef',
  },
];

export function getBakeDays(item: BakeItem): readonly BakeDay[] {
  const { schedule } = item;
  if (schedule.kind === 'daily') return bakeDays;
  if (schedule.kind === 'specific-days') return schedule.days;
  return schedule.days === 'daily' ? bakeDays : schedule.days;
}

export function isBakeItemActiveOnDate(
  item: BakeItem,
  monthDay: MonthDay
): boolean {
  if (item.schedule.kind !== 'seasonal') return true;

  const { from, until } = item.schedule;
  if (from <= until) {
    return monthDay >= from && monthDay <= until;
  }
  return monthDay >= from || monthDay <= until;
}

export function matchesDietaryFilter(
  item: BakeItem,
  filter: DietaryFilter
): boolean {
  if (filter === 'Dairy-free') {
    return !item.allergens.includes('Dairy');
  }
  if (filter === 'Vegan') {
    return (
      item.dietaryPreferences.includes('Vegan') &&
      !item.allergens.includes('Dairy') &&
      !item.allergens.includes('Eggs')
    );
  }
  return item.dietaryPreferences.includes(filter);
}

export function getBakeItemPrice(
  item: BakeItem,
  variant: BakeVariant = 'slice'
) {
  if (item.pricing.kind === 'single') {
    return {
      amount: item.pricing.price,
      unitLabel: item.pricing.unitLabel,
    };
  }
  return variant === 'loaf'
    ? { amount: item.pricing.loafPrice, unitLabel: 'loaf' }
    : { amount: item.pricing.slicePrice, unitLabel: 'slice' };
}

export const bakeryTimeZone = 'Africa/Accra';
export const WHATSAPP_NUMBER = '233551000000';
export const PHONE_DISPLAY = '0551 000 000';

type DailyHours = { open: number; close: number };

export const openingHours: Record<Weekday, DailyHours | null> = {
  Sunday: null,
  Monday: { open: 7, close: 17 },
  Tuesday: { open: 7, close: 17 },
  Wednesday: { open: 7, close: 17 },
  Thursday: { open: 7, close: 17 },
  Friday: { open: 7, close: 17 },
  Saturday: { open: 7, close: 14 },
};
