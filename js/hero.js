import { getOpenStatus, isBakeryOpen } from './helpers.js';

const REFRESH_MS = 60 * 1000;

export function initHeroStatus() {
  const statusEls = document.querySelectorAll('[data-open-status]');
  if (!statusEls.length) return;

  const updateStatus = () => {
    const text = getOpenStatus();
    const isOpen = String(isBakeryOpen());
    statusEls.forEach((el) => {
      el.textContent = text;
      el.dataset.open = isOpen;
    });
    window.dispatchEvent(new CustomEvent('bakery:tick'));
  };

  let timerId = null;
  let isActive = false;

  const start = () => {
    if (isActive) return;
    isActive = true;
    updateStatus();
    timerId = setInterval(updateStatus, REFRESH_MS);
  };

  const stop = () => {
    if (!isActive) return;
    isActive = false;
    clearInterval(timerId);
    timerId = null;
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
    if (event.persisted && !document.hidden) start();
  });

  start();
}
