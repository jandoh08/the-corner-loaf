import { bindPageLifecycle, getOpenStatus, isBakeryOpen } from './helpers.js';

const REFRESH_MS = 60 * 1000;

export function initHeroStatus() {
  const statusEls = document.querySelectorAll('[data-open-status]');
  if (!statusEls.length) return;

  const updateStatus = () => {
    const text = getOpenStatus();
    statusEls.forEach((el) => {
      el.textContent = text;
      el.dataset.open = String(isBakeryOpen());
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

  bindPageLifecycle(() => {
    if (!document.hidden) start();
  }, stop);

  start();
}
