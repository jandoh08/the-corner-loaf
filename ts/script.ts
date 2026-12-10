import { createBasketStore, initBasketDrawer } from './basket.js';
import { initContactForm, renderOpeningHours } from './contact.js';
import { initHeroStatus } from './hero.js';
import { initInfoBarHeight } from './info-bar.js';
import { initActiveNav } from './nav.js';
import { initOrderForm } from './order.js';
import { initBakes } from './today.js';

function initSafely<T>(initializer: () => T, name: string): T | null {
  try {
    return initializer();
  } catch (error) {
    if (import.meta.env.DEV) {
      console.error(`[init] ${name} failed`, error);
    }
    return null;
  }
}

const basketStore = initSafely(() => createBasketStore(), 'basket store');

let basketDrawer: ReturnType<typeof initBasketDrawer> = null;

const orderController = initSafely(
  () =>
    initOrderForm({
      basketStore,
      onEditBasket: (triggerEl) => basketDrawer?.open(triggerEl),
    }),
  'order form'
);

basketDrawer = initSafely(
  () =>
    initBasketDrawer({
      store: basketStore,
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
      basketStore,
      ...(orderController
        ? { canOrderToday: (now) => orderController.canOrderToday(now) }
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
