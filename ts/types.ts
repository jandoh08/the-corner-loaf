import type { BakeDay } from './data';

export type { BakeDay };

export type MonthDay = `${number}${number}-${number}${number}`;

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
  dietaryPreferences?: readonly DietaryPreference[];
  dietaryNote?: string;
}
