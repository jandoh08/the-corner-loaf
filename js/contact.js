import {
  bakeDays,
  openingHours,
  PHONE_DISPLAY,
  WHATSAPP_NUMBER,
} from './data.js';
import {
  createWhatsAppLink,
  formatHour,
  validateContactMessage,
  validateCustomerName,
} from './helpers.js';

const SUBMIT_COOLDOWN_MS = 1000;

// Monday to Saturday, then Sunday last, so days with identical hours sit
// next to each other and can be grouped into one row ("Monday to Friday").
const hoursDisplayOrder = [...bakeDays, 'Sunday'];

function buildWhatsAppUrl(name, message) {
  const text = [`Hi, it's ${name}.`, '', message].join('\n');
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function initContactForm() {
  const contactForm = document.querySelector('.contact-form');
  const contactStatus = document.getElementById('contact-status');
  const nameEl = document.getElementById('contact-name');
  const messageEl = document.getElementById('contact-message');
  if (!contactForm || !contactStatus || !nameEl || !messageEl) return;

  const submitButton = contactForm.querySelector('button[type="submit"]');
  const fields = [nameEl, messageEl];

  let isSubmitting = false;
  let cooldownId = null;
  let hasSubmittedStatus = false;

  const showStatus = (message, isError) => {
    hasSubmittedStatus = false;
    contactStatus.textContent = message;
    contactStatus.classList.toggle('is-error', isError);
  };

  const clearSubmittedStatus = () => {
    if (!hasSubmittedStatus) return;
    hasSubmittedStatus = false;
    contactStatus.replaceChildren();
  };

  const clearFieldError = (field) => {
    if (!field.hasAttribute('aria-invalid')) return;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');

    const hasRemainingInvalid = fields.some((control) =>
      control.hasAttribute('aria-invalid')
    );

    if (!hasRemainingInvalid && contactStatus.classList.contains('is-error')) {
      showStatus('', false);
    }
  };

  const clearAllFieldErrors = () => {
    fields.forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    });
  };

  const releaseCooldown = () => {
    if (cooldownId !== null) {
      clearTimeout(cooldownId);
      cooldownId = null;
    }
    isSubmitting = false;
    submitButton?.removeAttribute('aria-disabled');
  };

  const startCooldown = () => {
    releaseCooldown();
    isSubmitting = true;
    submitButton?.setAttribute('aria-disabled', 'true');
    cooldownId = setTimeout(releaseCooldown, SUBMIT_COOLDOWN_MS);
  };

  nameEl.addEventListener('input', () => {
    if (nameEl.value.trim()) clearSubmittedStatus();
    if (validateCustomerName(nameEl.value).valid) {
      clearFieldError(nameEl);
    }
  });

  messageEl.addEventListener('input', () => {
    if (messageEl.value.trim()) clearSubmittedStatus();
    if (validateContactMessage(messageEl.value).valid) {
      clearFieldError(messageEl);
    }
  });

  contactForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const fail = (field, message) => {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', 'contact-status');
      showStatus(message, true);
      field.focus();
    };

    clearAllFieldErrors();

    const nameCheck = validateCustomerName(nameEl.value);
    if (!nameCheck.valid) {
      fail(nameEl, nameCheck.error);
      return;
    }

    const messageCheck = validateContactMessage(messageEl.value);
    if (!messageCheck.valid) {
      fail(messageEl, messageCheck.error);
      return;
    }

    startCooldown();

    const url = buildWhatsAppUrl(nameCheck.value, messageCheck.value);
    window.open(url, '_blank', 'noopener,noreferrer');

    const fallback = createWhatsAppLink(url);

    contactStatus.classList.remove('is-error');
    contactStatus.replaceChildren(
      'WhatsApp should open with your message pre-filled. Press send there to reach us. If nothing opens, ',
      fallback,
      ` or call/message ${PHONE_DISPLAY}.`
    );
    hasSubmittedStatus = true;

    contactForm.reset();
    clearAllFieldErrors();
  });

  window.addEventListener('pagehide', releaseCooldown);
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
