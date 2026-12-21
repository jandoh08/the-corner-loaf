# EE-06 Honest Coverage Explanation — Tests on Joshua's Scope

Instead of citing a coverage percentage, this document lists what the tests actually **catch** when code breaks and what they **leave unguarded**.

## What These Tests Protect

| File & Function                            | If this breaks…                                                                                                                                                                            | Which test fails?    |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| `ts/helpers.ts` — `formatDayList`          | Joining 0, 1, 2, or 3+ days loses commas or `&`                                                                                                                                            | `ts/helpers.test.ts` |
| `ts/helpers.ts` — `getProductMax`          | Walk-in items stop returning `fallbackMax`, `maxQuantity` is `0`/non-integer without throwing `RangeError`, or values above cap stop clamping                                              | `ts/helpers.test.ts` |
| `ts/helpers.ts` — `isBakeItemActiveOnDate` | Start/end boundaries drop off, wrap-around New Year seasons break, or default date stops using Accra time                                                                                  | `ts/helpers.test.ts` |
| `ts/helpers.ts` — `getAccraUtcFallback`    | `Intl.DateTimeFormat.formatToParts` throws and the UTC fallback breaks or returns the wrong weekday/hour                                                                                   | `ts/helpers.test.ts` |
| `ts/contact.ts` — `renderOpeningHours`     | Identical consecutive days stop grouping, pairs stop joining with `"and"`, Sunday closed moves off the bottom, re-rendering duplicates rows, or a missing `#contact-hours` element crashes | `ts/contact.test.ts` |
| `ts/order.ts` — `getTimeSlots`             | Sunday returns slots, Saturday/weekday bounds shift, 30-min intervals break, or times at/after closing sneak in                                                                            | `ts/order.test.ts`   |
| `ts/order.ts` — `getUpcomingDays`          | Closed Sunday appears, `"Tomorrow"` label is applied after skipping Sunday, `includeNextSameDay` drops `"Next <day>"`, or `minNoticeDays` is ignored                                       | `ts/order.test.ts`   |
| `ts/today.ts` — `formatWeeklyMenuDays`     | Daily stops reading `Mon–Sat`, abbreviations break, or seasonal schedule names disappear                                                                                                   | `ts/today.test.ts`   |
| `ts/today.ts` — `formatWeeklyMenu`         | Heading, unit labels, slice/loaf prices, or walk-in-only notes change, **or off-season seasonal items leak into the copied menu**                                                          | `ts/today.test.ts`   |
| `ts/today.ts` — `getAvailableAllergens`    | Duplicate allergens appear or order changes                                                                                                                                                | `ts/today.test.ts`   |
| `ts/today.ts` — `matchesMenuFilters`       | Excluded allergens pass through, filters switch from AND to OR, or vegan-tagged items with Dairy/Eggs pass                                                                                 | `ts/today.test.ts`   |
| `ts/script.ts` — `initSafely`              | Successful return values are lost, thrown errors escape instead of returning `null`, or one failing module stops later modules from booting                                                | `ts/script.test.ts`  |

## Extra Edge-Case Test (My Improvement)

- **Test:** `returns only the heading when all items are off-season` in `ts/today.test.ts` (`describe('formatWeeklyMenu', ...)`).
- **Who hits it:** Anyone copying the weekly menu during a seasonal gap when no bakes are currently active.
- **What it protects:** `formatWeeklyMenu()` returns just `'The Corner Loaf — This Week’s Menu'` with no trailing blank line or crash. Neither suite covered an empty filtered menu before.

## What Remains Unguarded (Honest Gaps)

- **Live `DEV` console logging in `initSafely`:** `jest.transformer.cjs` sets `import.meta.env.DEV = false`, so if dev-mode error logging broke in `ts/script.ts`, nothing here would notice.
- **Full DOM wiring inside `initBakes` (`ts/today.ts`):** Filter button clicks, clipboard copy action, and day-rollover UI updates are not tested end-to-end here; if a button stopped calling `matchesMenuFilters` or `formatWeeklyMenu`, unit tests on the helpers would still pass.
- **Live browser timezone / system clock differences:** Tests mock `Date` in Node/jsdom rather than running inside a real browser with non-UTC OS settings.
- **Out-of-scope modules:** `ts/info-bar.ts` (`ResizeObserver`), `ts/nav.ts` (`IntersectionObserver`), and `ts/types.ts` (erased at runtime) have no Jest unit tests.
- **Samuel's code:** `ts/basket.ts`, `ts/hero.ts`, and Samuel's helpers/forms are covered by Joshua's PR in our agreed pair split.
