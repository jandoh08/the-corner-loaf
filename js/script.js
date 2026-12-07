import { createBasketStore, initBasketDrawer } from './basket.js';
import { initContactForm, renderOpeningHours } from './contact.js';
import { initHeroStatus } from './hero.js';
import { initInfoBarHeight } from './info-bar.js';
import { initActiveNav } from './nav.js';
import { initOrderForm } from './order.js';
import { initBakes } from './today.js';

function initSafely(initializer) {
  try {
    return initializer();
  } catch (error) {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.error(error);
    }
    return null;
  }
}

const basketStore = initSafely(() => createBasketStore());

let basketDrawer = null;

const orderController = initSafely(() =>
  initOrderForm({
    basketStore,
    onEditBasket: (triggerEl) => basketDrawer?.open(triggerEl),
  })
);

basketDrawer = initSafely(() =>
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
  })
);

const bakesController = initSafely(() =>
  initBakes({
    basketStore,
    canOrderToday: orderController
      ? (now) => orderController.canOrderToday(now)
      : undefined,
    onFirstBasketAdd: (selection) =>
      orderController?.applyPreferredDay(selection),
    onAnnounce: (message) => basketDrawer?.announce(message),
  })
);

initSafely(() =>
  initHeroStatus((now) => {
    orderController?.refreshAvailability(now);
    bakesController?.refreshTimeState(now);
  })
);

initSafely(() => initContactForm());
initSafely(() => renderOpeningHours());
initSafely(() => initInfoBarHeight());
initSafely(() => initActiveNav());
