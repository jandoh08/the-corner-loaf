import { createBasketStore, initBasketDrawer } from './basket';
import { initContactForm, renderOpeningHours } from './contact';
import { initHeroStatus } from './hero';
import { initInfoBarHeight } from './info-bar';
import { initActiveNav } from './nav';
import { initOrderForm } from './order';
import { initBakes } from './today';
import type { NowInput } from './helpers';

// Development-only error logging; production builds stay silent.
function logDev(...args: unknown[]): void {
  if (!import.meta.env.DEV) return;
  // eslint-disable-next-line no-console
  console.error(...args);
}

export function initSafely<T>(initializer: () => T, name: string): T | null {
  try {
    return initializer();
  } catch (error) {
    logDev(`[init] ${name} failed`, error);
    return null;
  }
}

const basketStore =
  initSafely(() => createBasketStore(), 'basket store') ?? undefined;

// The order form and basket drawer refer to each other through callbacks.
// Both are const: each callback only runs after a user action, by which time
// both controllers exist, so the forward reference to basketDrawer is safe.
const orderController = initSafely(
  () =>
    initOrderForm({
      ...(basketStore ? { basketStore } : {}),
      onEditBasket: (triggerEl) => basketDrawer?.open(triggerEl),
    }),
  'order form'
);

const basketDrawer = initSafely(
  () =>
    initBasketDrawer({
      ...(basketStore ? { store: basketStore } : {}),
      onProceedToOrder: () => orderController?.proceedFromBasket(),
      onBrowseMenu: () => {
        const menu = document.getElementById('menu-section');
        if (!menu) return;
        const prefersReducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)'
        ).matches;
        menu.scrollIntoView({
          behavior: prefersReducedMotion ? 'auto' : 'smooth',
          block: 'start',
        });
      },
    }),
  'basket drawer'
);

const bakesController = initSafely(
  () =>
    initBakes({
      ...(basketStore ? { basketStore } : {}),
      ...(orderController
        ? {
            canOrderToday: (now: NowInput) =>
              orderController.canOrderToday(now),
          }
        : {}),
      onFirstBasketAdd: (selection) =>
        orderController?.applyPreferredDay(selection),
      onAnnounce: (message) => basketDrawer?.announce(message),
    }),
  'bakes'
);

initSafely(
  () =>
    initHeroStatus((now) => {
      orderController?.refreshAvailability(now);
      bakesController?.refreshTimeState(now);
    }),
  'hero status'
);

initSafely(() => initContactForm(), 'contact form');
initSafely(() => renderOpeningHours(), 'opening hours');
initSafely(() => initInfoBarHeight(), 'info bar height');
initSafely(() => initActiveNav(), 'active nav');
