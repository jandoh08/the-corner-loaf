# EE-06 Investigation — Saturday Availability Complaint

## Scenario

A customer came into The Corner Loaf on Saturday morning looking for an item the site appeared to list as available that day, and it wasn't there. We need to separate what we **checked (C)** from what we **assumed (A)** before calling the site broken.

## Checked (C) vs. Assumed (A)

| #   | Status | Statement                                                                                                                                                                                  | Evidence                                                                                 |
| --- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1   | **C**  | Bakery timezone is set to `Africa/Accra` (UTC+0, no DST).                                                                                                                                  | `ts/data.ts:123` (`bakeryTimeZone = 'Africa/Accra'`)                                     |
| 2   | **C**  | Saturday opening hours are 7:00am–2:00pm; Sunday is closed; Mon–Fri are 7:00am–5:00pm.                                                                                                     | `ts/data.ts:127–135` (`openingHours`)                                                    |
| 3   | **C**  | Saturday menu items are Chin Chin (daily, 200g bag, GH₵ 20), Butter Croissants (Saturday only, GH₵ 18, walk-in only), and Banana Bread (Thursday & Saturday, GH₵ 15/slice or GH₵ 50/loaf). | `ts/data.ts` (`bakeItems`)                                                               |
| 4   | **C**  | On Saturday, `getTimeSlots('Saturday')` generates 14 half-hour slots from `7:00am` to `1:30pm` and omits times at or before `after`.                                                       | `ts/order.ts:93–111` + `tests/order.test.ts`                                             |
| 5   | **C**  | On Saturday, `getUpcomingDays('Saturday')` skips Sunday and does not label Monday as `"Tomorrow"`.                                                                                         | `ts/order.ts:113–141` + `tests/order.test.ts`                                            |
| 6   | **C**  | `formatWeeklyMenu()` mapped over all `bakeItems` without checking `isBakeItemActiveOnDate(item)`, so an off-season seasonal bake would still appear in the copied WhatsApp menu.           | `ts/today.ts:95–110` + failing test in `tests/today.test.ts` (fixed in follow-up commit) |
| 7   | **A**  | We do not know **which specific item** the customer asked for on Saturday morning.                                                                                                         | Missing from Marcus's report                                                             |
| 8   | **A**  | We do not know **what time** the customer opened the page, or whether they had left the tab open from Friday night.                                                                        | Missing from Marcus's report                                                             |
| 9   | **A**  | We do not know whether the item sold out in-store — the site has no live inventory or stock tracking.                                                                                      | No stock field or backend exists in `ts/data.ts` / `ts/types.ts`                         |

## Verdict for the Saturday Complaint

**Not settled yet.**

The static Saturday schedule, timezone, and opening hours match what the bakery runs, and none of the current items in `ts/data.ts` are seasonal. However, we found a **real defect** in `formatWeeklyMenu()` (off-season seasonal items would leak into the copied weekly menu — now covered by a failing-then-passing test). We still cannot blame the site for the customer's specific visit without knowing which item they wanted, what time they arrived, and whether they were looking at a stale tab or a sold-out walk-in item (like Butter Croissants).

## I would change my mind if...

- The customer confirms the item was **not** Chin Chin, Butter Croissants, or Banana Bread on a fresh Saturday morning load (that would point to a stale tab/day-rollover issue or wrong menu data).
- Marcus confirms the item was Butter Croissants after they sold out for the morning (that would confirm an operational stock gap, not a code fault).
- A seasonal bake is added later and still appears in the site menu outside its active window.

## Manual browser checks

- [x] Opened site on local build (`npm run build && npm run preview`) and confirmed Saturday tab lists Chin Chin, Butter Croissants, and Banana Bread.
- [x] Confirmed Saturday opening hours display `7am–2pm` and Sunday displays `Closed`.
- [x] Confirmed copyable weekly menu matches the displayed items and walk-in note for Butter Croissants.
