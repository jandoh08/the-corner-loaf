import { initHeroStatus } from './hero';

function setDocumentHidden(hidden: boolean): void {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    value: hidden,
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-19T13:59:00Z')); // Saturday 1:59pm
  setDocumentHidden(false);
  document.body.innerHTML = '';
});

afterEach(() => {
  window.dispatchEvent(new Event('pagehide'));
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('initHeroStatus', () => {
  test('does nothing when no [data-open-status] elements and no onTick are present', () => {
    const setIntervalSpy = jest.spyOn(globalThis, 'setInterval');
    initHeroStatus();
    expect(setIntervalSpy).not.toHaveBeenCalled();
  });

  test('renders open status immediately and updates on 60s polling ticks', () => {
    document.body.innerHTML = '<span data-open-status></span>';
    const el = document.querySelector<HTMLElement>('[data-open-status]')!;

    initHeroStatus();

    expect(el.textContent).toBe('Open now · Closes 2pm');
    expect(el.dataset.open).toBe('true');

    // Advance 60 seconds across Saturday 2:00pm closing time
    jest.advanceTimersByTime(60_000);

    expect(el.textContent).toBe('Closed · Opens Monday at 7am');
    expect(el.dataset.open).toBe('false');
  });

  test('keeps polling even when onTick throws an error', () => {
    let calls = 0;
    const onTick = jest.fn(() => {
      calls += 1;
      if (calls === 1) {
        throw new Error('subscriber failure');
      }
    });

    initHeroStatus(onTick);
    expect(onTick).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(60_000);
    expect(onTick).toHaveBeenCalledTimes(2);
    expect(onTick).toHaveBeenLastCalledWith({
      weekday: 'Saturday',
      time: 14,
    });
  });

  test('pauses on document hidden and resumes on visible', () => {
    const onTick = jest.fn();
    setDocumentHidden(true);

    initHeroStatus(onTick);
    expect(onTick).not.toHaveBeenCalled();

    jest.advanceTimersByTime(60_000);
    expect(onTick).not.toHaveBeenCalled();

    setDocumentHidden(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).toHaveBeenCalledTimes(1);

    setDocumentHidden(true);
    document.dispatchEvent(new Event('visibilitychange'));
    jest.advanceTimersByTime(120_000);
    expect(onTick).toHaveBeenCalledTimes(1);
  });

  test('stops on pagehide and resumes only on persisted pageshow', () => {
    const onTick = jest.fn();
    initHeroStatus(onTick);
    expect(onTick).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('pagehide'));
    jest.advanceTimersByTime(60_000);
    expect(onTick).toHaveBeenCalledTimes(1);

    // Visibility changes while hidden/unloaded should be ignored
    document.dispatchEvent(new Event('visibilitychange'));
    expect(onTick).toHaveBeenCalledTimes(1);

    // Non-persisted pageshow should not restart polling
    const nonPersisted = new Event('pageshow') as PageTransitionEvent;
    Object.defineProperty(nonPersisted, 'persisted', { value: false });
    window.dispatchEvent(nonPersisted);
    expect(onTick).toHaveBeenCalledTimes(1);

    // Persisted bfcache restore should restart polling and rebind visibilitychange
    const persisted = new Event('pageshow') as PageTransitionEvent;
    Object.defineProperty(persisted, 'persisted', { value: true });
    window.dispatchEvent(persisted);
    expect(onTick).toHaveBeenCalledTimes(2);

    jest.advanceTimersByTime(60_000);
    expect(onTick).toHaveBeenCalledTimes(3);
  });
});
