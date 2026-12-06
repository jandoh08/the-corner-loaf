export function initActiveNav() {
  const links = Array.from(
    document.querySelectorAll('.nav-links a[href^="#"]')
  );
  if (!links.length || !('IntersectionObserver' in window)) return;

  const items = links
    .map((link) => {
      const id = link.getAttribute('href').slice(1);
      const section = document.getElementById(id);
      return section ? { link, section } : null;
    })
    .filter(Boolean);

  if (!items.length) return;

  const setActive = (activeLink) => {
    items.forEach(({ link }) => {
      if (link === activeLink) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  const visible = new Set();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          visible.add(entry.target);
        } else {
          visible.delete(entry.target);
        }
      });

      const activeItem = items.find(({ section }) => visible.has(section));
      if (activeItem) {
        setActive(activeItem.link);
      }
    },
    {
      rootMargin: '-20% 0px -60% 0px',
    }
  );

  let isObserving = false;

  const observeAll = () => {
    if (isObserving) return;
    items.forEach(({ section }) => observer.observe(section));
    isObserving = true;
  };

  const disconnectAll = () => {
    if (!isObserving) return;
    observer.disconnect();
    isObserving = false;
  };

  observeAll();

  items.forEach(({ link }) => {
    link.addEventListener('click', () => setActive(link));
  });

  window.addEventListener('pagehide', disconnectAll);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) observeAll();
  });
}
