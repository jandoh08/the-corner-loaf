import { initContactForm, renderOpeningHours } from './contact.js';
import { initHeroStatus } from './hero.js';
import { initInfoBarHeight } from './info-bar.js';
import { initActiveNav } from './nav.js';
import { initOrderForm } from './order.js';
import { initBakes } from './today.js';

function safeInit(initFn) {
  try {
    initFn();
  } catch {
    // Keep remaining page widgets functional if one initializer fails
  }
}

safeInit(initHeroStatus);
safeInit(initBakes);
safeInit(initContactForm);
safeInit(initOrderForm);
safeInit(renderOpeningHours);
safeInit(initInfoBarHeight);
safeInit(initActiveNav);
