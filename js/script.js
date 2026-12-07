import { initContactForm, renderOpeningHours } from './contact.js';
import { initHeroStatus } from './hero.js';
import { initInfoBarHeight } from './info-bar.js';
import { initActiveNav } from './nav.js';
import { initOrderForm } from './order.js';
import { initBakes } from './today.js';

function safeInit(initFn, name) {
  try {
    initFn();
  } catch (error) {
    if (import.meta.env.DEV) console.error(`[init] ${name} failed`, error);
  }
}

safeInit(initHeroStatus, 'hero status');
safeInit(initBakes, 'bakes');
safeInit(initContactForm, 'contact form');
safeInit(initOrderForm, 'order form');
safeInit(renderOpeningHours, 'opening hours');
safeInit(initInfoBarHeight, 'info bar height');
safeInit(initActiveNav, 'active nav');
