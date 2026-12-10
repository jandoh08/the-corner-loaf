export function initInfoBarHeight(): void {
  const header = document.querySelector<HTMLElement>('header');
  const infoBar = document.querySelector<HTMLDivElement>('.info-bar');

  if (!header || !infoBar || !('ResizeObserver' in window)) return;

  const infoBarObserver = new ResizeObserver(() => {
    header.style.setProperty('--info-bar-height', `${infoBar.offsetHeight}px`);
  });

  let isObserving = false;

  const observeInfoBar = () => {
    if (isObserving) return;
    infoBarObserver.observe(infoBar);
    isObserving = true;
  };

  const disconnectInfoBar = () => {
    if (!isObserving) return;
    infoBarObserver.disconnect();
    isObserving = false;
  };

  observeInfoBar();

  window.addEventListener('pagehide', disconnectInfoBar);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) observeInfoBar();
  });
}
