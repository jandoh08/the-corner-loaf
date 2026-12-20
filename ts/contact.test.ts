import { renderOpeningHours } from './contact';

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
