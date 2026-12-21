import type { BakeDay } from './data';

export type { BakeDay };

type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
type NonZeroDigit = Exclude<Digit, '0'>;
type Month = `0${NonZeroDigit}` | '10' | '11' | '12';
type DayOfMonth = `0${NonZeroDigit}` | `${1 | 2}${Digit}` | '30' | '31';

// 'MM-DD' for seasonal windows. Rejects impossible months and days at compile
// time; month lengths (e.g. '02-31') are not checked.
export type MonthDay = `${Month}-${DayOfMonth}`;

export type Allergen = 'Wheat (gluten)' | 'Dairy' | 'Eggs';
export type DietaryPreference = 'Vegetarian' | 'Vegan';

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

export type PreOrderRule =
  | { available: false; reason?: string }
  | {
      available: true;
      minNoticeDays: 1 | 2 | 3;
      // Must be a positive integer: getProductMax() in helpers.ts throws a
      // RangeError otherwise, so a 0 or negative limit fails loudly.
      maxQuantity: number;
    };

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
  dietaryPreferences?: readonly DietaryPreference[];
  dietaryNote?: string;
}
