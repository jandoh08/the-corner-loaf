import { createBasketStore, initBasketDrawer } from './basket';
import { initContactForm, renderOpeningHours } from './contact';
import { initHeroStatus } from './hero';
import { initInfoBarHeight } from './info-bar';
import { initActiveNav } from './nav';
import { initOrderForm } from './order';
import { initBakes } from './today';
import type { NowInput } from './helpers';

export function initSafely<T>(initializer: () => T, name: string): T | null {
  try {
    return initializer();
  } catch (error) {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.error(`[init] ${name} failed`, error);
    }
    return null;
  }
}

const basketStore =
  initSafely(() => createBasketStore(), 'basket store') ?? undefined;

let orderController: ReturnType<typeof initOrderForm> | null = null;
let basketDrawer: ReturnType<typeof initBasketDrawer> | null = null;

orderController = initSafely(
  () =>
    initOrderForm({
      ...(basketStore ? { basketStore } : {}),
      onEditBasket: (triggerEl) => basketDrawer?.open(triggerEl),
    }),
  'order form'
);

basketDrawer = initSafely(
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

const currentOrderController = orderController;

const bakesController = initSafely(
  () =>
    initBakes({
      ...(basketStore ? { basketStore } : {}),
      ...(currentOrderController
        ? {
            canOrderToday: (now: NowInput) =>
              currentOrderController.canOrderToday(now),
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
