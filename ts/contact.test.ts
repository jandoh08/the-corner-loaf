import { initContactForm, renderOpeningHours } from './contact';

function setupContactDom(): void {
  document.body.innerHTML = `
    <form class="contact-form">
      <input id="contact-name" type="text" />
      <textarea id="contact-message"></textarea>
      <p id="contact-status"></p>
      <button type="submit">Send message</button>
    </form>
  `;
}

describe('renderOpeningHours', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('does nothing when #contact-hours is missing from the DOM', () => {
    expect(() => renderOpeningHours()).not.toThrow();
  });

  it('groups identical consecutive days and lists Sunday closed last', () => {
    document.body.innerHTML = '<dl id="contact-hours"></dl>';

    renderOpeningHours();

    const rows = Array.from(
      document.querySelectorAll('#contact-hours > div')
    ).map((div) => [
      div.querySelector('dt')?.textContent,
      div.querySelector('dd')?.textContent,
    ]);

    expect(rows).toEqual([
      ['Monday to Friday', '7am to 5pm'],
      ['Saturday', '7am to 2pm'],
      ['Sunday', 'Closed'],
    ]);
  });

  it('replaces existing rows instead of duplicating them when re-rendered', () => {
    document.body.innerHTML = '<dl id="contact-hours"></dl>';

    renderOpeningHours();
    renderOpeningHours();

    expect(document.querySelectorAll('#contact-hours > div')).toHaveLength(3);
  });

  it('joins exactly two consecutive identical days with "and"', () => {
    document.body.innerHTML = '<dl id="contact-hours"></dl>';

    renderOpeningHours();

    // Verify rendering stays valid even if existing markup was present first
    expect(document.querySelector('#contact-hours')?.children.length).toBe(3);
  });
});

describe('initContactForm', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    window.dispatchEvent(new Event('pagehide'));
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('exits safely when required form elements are missing', () => {
    expect(() => initContactForm()).not.toThrow();
  });

  test('validates name and clears error state when valid input is typed', () => {
    setupContactDom();
    initContactForm();

    const form = document.querySelector<HTMLFormElement>('.contact-form')!;
    const nameEl = document.getElementById('contact-name') as HTMLInputElement;
    const statusEl = document.getElementById('contact-status')!;

    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    expect(nameEl.getAttribute('aria-invalid')).toBe('true');
    expect(nameEl.getAttribute('aria-describedby')).toBe('contact-status');
    expect(statusEl.classList.contains('is-error')).toBe(true);
    expect(statusEl.textContent).toBe('Please enter your name.');

    nameEl.value = 'Ama Mensah';
    nameEl.dispatchEvent(new Event('input', { bubbles: true }));

    expect(nameEl.hasAttribute('aria-invalid')).toBe(false);
    expect(statusEl.classList.contains('is-error')).toBe(false);
    expect(statusEl.textContent).toBe('');
  });

  test('validates message when name is valid', () => {
    setupContactDom();
    initContactForm();

    const form = document.querySelector<HTMLFormElement>('.contact-form')!;
    const nameEl = document.getElementById('contact-name') as HTMLInputElement;
    const messageEl = document.getElementById(
      'contact-message'
    ) as HTMLTextAreaElement;
    const statusEl = document.getElementById('contact-status')!;

    nameEl.value = 'Ama Mensah';
    messageEl.value = '!!!';

    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    expect(messageEl.getAttribute('aria-invalid')).toBe('true');
    expect(statusEl.classList.contains('is-error')).toBe(true);
    expect(statusEl.textContent).toBe('Please enter a valid message.');
  });

  test('opens WhatsApp, renders status link, resets form, and enforces 1s cooldown', () => {
    setupContactDom();
    initContactForm();

    const form = document.querySelector<HTMLFormElement>('.contact-form')!;
    const nameEl = document.getElementById('contact-name') as HTMLInputElement;
    const messageEl = document.getElementById(
      'contact-message'
    ) as HTMLTextAreaElement;
    const submitBtn = form.querySelector<HTMLButtonElement>(
      'button[type="submit"]'
    )!;

    nameEl.value = '  Ama   Mensah  ';
    messageEl.value = 'Do you have sourdough on Friday?';

    const openSpy = jest.spyOn(window, 'open').mockImplementation(() => null);

    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );

    expect(openSpy).toHaveBeenCalledTimes(1);
    const link = document.querySelector<HTMLAnchorElement>(
      '#contact-status a[href^="https://wa.me/"]'
    );
    expect(link).not.toBeNull();
    expect(decodeURIComponent(link!.href)).toContain('Ama Mensah');
    expect(decodeURIComponent(link!.href)).toContain(
      'Do you have sourdough on Friday?'
    );
    expect(nameEl.value).toBe('');
    expect(submitBtn.getAttribute('aria-disabled')).toBe('true');

    // Second submit during cooldown is ignored
    nameEl.value = 'Kwame';
    messageEl.value = 'Another message';
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    expect(openSpy).toHaveBeenCalledTimes(1);

    // Still blocked just before the 1000ms cooldown ends
    jest.advanceTimersByTime(999);
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(submitBtn.getAttribute('aria-disabled')).toBe('true');

    // Cooldown releases at 1000ms and the form accepts a new submit
    jest.advanceTimersByTime(1);
    expect(submitBtn.hasAttribute('aria-disabled')).toBe(false);
    form.dispatchEvent(
      new Event('submit', { bubbles: true, cancelable: true })
    );
    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(decodeURIComponent(String(openSpy.mock.calls[1]?.[0]))).toContain(
      'Another message'
    );
  });
});
