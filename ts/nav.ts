// Sections are scored by their visible height in pixels. A section that is
// almost fully in view gets this bonus, which is larger than any realistic
// viewport height, so it always beats a section that is only partly visible.
const FULLY_VISIBLE_SCORE_BONUS_PX = 1000;
const MOSTLY_VISIBLE_RATIO = 0.85;

export function initActiveNav(): void {
  if (!('IntersectionObserver' in window)) return;

  const navLinks = Array.from(
    document.querySelectorAll<HTMLAnchorElement>('.nav-links a[href^="#"]')
  );
  if (!navLinks.length) return;

  const sectionLinks = new Map<HTMLElement, HTMLAnchorElement>();
  const sections: HTMLElement[] = [];

  navLinks.forEach((link) => {
    const id = link.getAttribute('href')?.slice(1) ?? '';
    const section = id ? document.getElementById(id) : null;
    if (!section) return;

    sectionLinks.set(section, link);
    sections.push(section);
  });

  if (!sections.length) return;
  const firstSection = sections[0];
  if (!firstSection) return;

  let activeSection: HTMLElement | null = null;

  const setActiveSection = (targetSection: HTMLElement | null) => {
    if (!targetSection || targetSection === activeSection) return;
    activeSection = targetSection;

    sectionLinks.forEach((link, section) => {
      if (section === targetSection) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  const visibleEntries = new Map<Element, IntersectionObserverEntry>();
  const footer = document.querySelector('.footer');
  let footerVisible = false;

  const pickActiveSection = () => {
    const lastSection = sections.at(-1);
    if (footerVisible && lastSection) {
      setActiveSection(lastSection);
      return;
    }

    if (visibleEntries.size === 0) return;

    let bestSection: HTMLElement | null = null;
    let bestScore = -1;

    sections.forEach((section) => {
      const entry = visibleEntries.get(section);
      if (!entry) return;

      const visibleHeight = entry.intersectionRect.height;
      // Favor a short section when it is almost entirely visible in the active zone.
      const score =
        entry.intersectionRatio >= MOSTLY_VISIBLE_RATIO
          ? visibleHeight + FULLY_VISIBLE_SCORE_BONUS_PX
          : visibleHeight;

      if (score > bestScore) {
        bestScore = score;
        bestSection = section;
      }
    });

    if (bestSection) {
      setActiveSection(bestSection);
    }
  };

  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          visibleEntries.set(entry.target, entry);
        } else {
          visibleEntries.delete(entry.target);
        }
      });

      pickActiveSection();
    },
    {
      rootMargin: '-15% 0px -45% 0px',
      threshold: [0, 0.25, 0.5, 0.75, 0.9, 1],
    }
  );

  const footerObserver = footer
    ? new IntersectionObserver(
        (entries) => {
          footerVisible = entries.some((entry) => entry.isIntersecting);
          pickActiveSection();
        },
        { threshold: 0.75 }
      )
    : null;

  let isObserving = false;

  const observe = () => {
    if (isObserving) return;
    sections.forEach((section) => sectionObserver.observe(section));
    if (footer && footerObserver) {
      footerObserver.observe(footer);
    }
    isObserving = true;
  };

  const disconnect = () => {
    if (!isObserving) return;
    sectionObserver.disconnect();
    footerObserver?.disconnect();
    visibleEntries.clear();
    footerVisible = false;
    isObserving = false;
  };

  // Update immediately when a nav link is activated so feedback feels instant.
  // Anchors fire 'click' for Enter as well as pointer clicks, so keyboard
  // users get the same aria-current update without a separate key handler.
  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      const id = link.getAttribute('href')?.slice(1) ?? '';
      const target = id ? document.getElementById(id) : null;
      if (target && sectionLinks.has(target)) {
        setActiveSection(target);
      }
    });
  });

  setActiveSection(firstSection);
  observe();

  window.addEventListener('pagehide', disconnect);
  window.addEventListener('pageshow', (event: PageTransitionEvent) => {
    if (event.persisted) observe();
  });
}
