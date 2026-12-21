import {
  getBakeryNow,
  getOpenStatus,
  isBakeryOpen,
  type BakeryNow,
} from './helpers';

const REFRESH_MS = 60 * 1000;

export function initHeroStatus(onTick?: (now: BakeryNow) => void): void {
  const statusEls =
    document.querySelectorAll<HTMLElement>('[data-open-status]');
  if (!statusEls.length && typeof onTick !== 'function') return;

  const refresh = () => {
    const now = getBakeryNow();

    if (statusEls.length) {
      const text = getOpenStatus(now);
      const isOpen = isBakeryOpen(now);
      statusEls.forEach((el) => {
        el.textContent = text;
        el.dataset.open = String(isOpen);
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
  let timerId: ReturnType<typeof setInterval> | null = null;

  const stop = () => {
    if (!isActive) return;
    isActive = false;
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  };

  const start = () => {
    if (isActive || document.hidden) return;
    isActive = true;
    refresh();
    timerId = setInterval(refresh, REFRESH_MS);
  };

  const onVisibilityChange = () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  };

  const onPageHide = () => {
    stop();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };

  // A non-persisted pageshow only fires on a fresh page load, where the
  // listeners below are already attached and start() has run. Only a page
  // restored from the back/forward cache needs re-arming after pagehide.
  const onPageShow = (event: PageTransitionEvent) => {
    if (!event.persisted) return;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    start();
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  start();
}
