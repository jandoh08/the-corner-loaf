import { getBakeryNow, getOpenStatus, isBakeryOpen } from './helpers.js';

const REFRESH_MS = 60 * 1000;

export function initHeroStatus(onTick) {
  const statusEls = document.querySelectorAll('[data-open-status]');
  if (!statusEls.length && typeof onTick !== 'function') return;

  const refresh = () => {
    const now = getBakeryNow();

    if (statusEls.length) {
      const text = getOpenStatus(now);
      const isOpen = String(isBakeryOpen(now));
      statusEls.forEach((el) => {
        el.textContent = text;
        el.dataset.open = isOpen;
      });
    }

    if (typeof onTick === 'function') {
      try {
        onTick(now);
      } catch {
        // Keep status polling active even if a subscriber throws.
      }
    }
  };

  let isActive = false;
  let timerId = null;

  const stop = () => {
    if (!isActive) return;
    isActive = false;
    clearInterval(timerId);
    timerId = null;
  };

  const start = () => {
    if (isActive || document.hidden) return;
    isActive = true;
    refresh();
    timerId = setInterval(refresh, REFRESH_MS);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) start();
  });

  start();
}
