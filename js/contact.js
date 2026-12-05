import { bakeDays, openingHours, PHONE_DISPLAY } from './data.js';
import { buildWhatsAppUrl, createWhatsAppLink, formatHour } from './helpers.js';

// Monday to Saturday, then Sunday last, so days with identical hours sit
// next to each other and can be grouped into one row ("Monday to Friday").
const hoursDisplayOrder = [...bakeDays, 'Sunday'];

function buildContactWhatsAppUrl(name, message) {
  const text = [`Hi, it's ${name}.`, '', message].join('\n');
  return buildWhatsAppUrl(text);
}

export function initContactForm() {
  const contactForm = document.querySelector('.contact-form');
  const contactStatus = document.getElementById('contact-status');
  const nameEl = document.getElementById('contact-name');
  const messageEl = document.getElementById('contact-message');
  if (!contactForm || !contactStatus || !nameEl || !messageEl) return;

  const showStatus = (message, isError) => {
    contactStatus.textContent = message;
    contactStatus.classList.toggle('is-error', isError);
  };

  const clearFieldError = (field) => {
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
  };

  [nameEl, messageEl].forEach((field) => {
    field.addEventListener('input', () => {
      if (field.getAttribute('aria-invalid') !== 'true') return;
      clearFieldError(field);
      if (contactStatus.classList.contains('is-error')) {
        showStatus('', false);
      }
    });
  });

  let isSubmitting = false;

  contactForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const fail = (field, message) => {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', 'contact-status');
      showStatus(message, true);
      field.focus();
    };

    [nameEl, messageEl].forEach(clearFieldError);

    const name = nameEl.value.trim();
    const message = messageEl.value.trim();

    if (!name) {
      fail(nameEl, 'Please enter your name.');
      return;
    }

    if (!message) {
      fail(messageEl, 'Please enter a message.');
      return;
    }

    isSubmitting = true;
    setTimeout(() => {
      isSubmitting = false;
    }, 1000);

    const url = buildContactWhatsAppUrl(name, message);
    window.open(url, '_blank', 'noopener,noreferrer');

    const fallback = createWhatsAppLink(url);

    contactForm.reset();
    contactStatus.classList.remove('is-error');
    contactStatus.replaceChildren(
      `WhatsApp should open with your message pre-filled. Press send there to reach us. If nothing opens, `,
      fallback,
      ` or call/message ${PHONE_DISPLAY}.`
    );
  });
}

function describeHours(hours) {
  return hours
    ? `${formatHour(hours.open)} to ${formatHour(hours.close)}`
    : 'Closed';
}

function groupDays() {
  const groups = [];

  hoursDisplayOrder.forEach((day) => {
    const text = describeHours(openingHours[day]);
    const last = groups.at(-1);

    if (last && last.text === text) {
      last.days.push(day);
    } else {
      groups.push({ days: [day], text });
    }
  });

  return groups;
}

function formatDayRange(days) {
  if (days.length === 1) return days[0];
  if (days.length === 2) return `${days[0]} and ${days[1]}`;
  return `${days[0]} to ${days.at(-1)}`;
}

export function renderOpeningHours() {
  const list = document.getElementById('contact-hours');
  if (!list) return;

  list.replaceChildren(
    ...groupDays().map(({ days, text }) => {
      const row = document.createElement('div');
      row.className = 'contact-hours-row';

      const term = document.createElement('dt');
      term.textContent = formatDayRange(days);

      const detail = document.createElement('dd');
      detail.textContent = text;

      row.append(term, detail);
      return row;
    })
  );
}
