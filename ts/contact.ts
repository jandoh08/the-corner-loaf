import { type Weekday, bakeDays, openingHours, PHONE_DISPLAY } from './data.js';
import {
  buildWhatsAppUrl,
  createWhatsAppLink,
  formatHour,
  validateContactMessage,
  validateCustomerName,
} from './helpers.js';

const SUBMIT_COOLDOWN_MS = 1000;

// Monday to Saturday, then Sunday last, so days with identical hours sit
// next to each other and can be grouped into one row ("Monday to Friday").
const hoursDisplayOrder: Weekday[] = [...bakeDays, 'Sunday'];

export function initContactForm(): void {
  const contactForm = document.querySelector<HTMLFormElement>('.contact-form');
  const contactStatus = document.getElementById('contact-status');
  const nameEl = document.querySelector<HTMLInputElement>('#contact-name');
  const messageEl =
    document.querySelector<HTMLTextAreaElement>('#contact-message');
  if (!contactForm || !contactStatus || !nameEl || !messageEl) return;

  const submitButton = contactForm.querySelector<HTMLButtonElement>(
    'button[type="submit"]'
  );
  const fields: (HTMLInputElement | HTMLTextAreaElement)[] = [
    nameEl,
    messageEl,
  ];

  let isSubmitting = false;
  let cooldownId: number | null = null;
  let hasSubmittedStatus = false;

  const showStatus = (message: string, isError: boolean): void => {
    contactStatus.textContent = message;
    contactStatus.classList.toggle('is-error', isError);
  };

  const clearSubmittedStatus = (): void => {
    if (!hasSubmittedStatus) return;
    hasSubmittedStatus = false;
    contactStatus.replaceChildren();
  };

  const clearFieldError = (
    field: HTMLInputElement | HTMLTextAreaElement
  ): void => {
    if (!field.hasAttribute('aria-invalid')) return;
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');

    const hasRemainingInvalid = fields.some((control) =>
      control.hasAttribute('aria-invalid')
    );

    if (!hasRemainingInvalid && contactStatus.classList.contains('is-error')) {
      hasSubmittedStatus = false;
      showStatus('', false);
    }
  };

  const clearAllFieldErrors = (): void => {
    fields.forEach((field) => {
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    });
  };

  const releaseCooldown = (): void => {
    if (cooldownId !== null) {
      clearTimeout(cooldownId);
      cooldownId = null;
    }
    isSubmitting = false;
    submitButton?.removeAttribute('aria-disabled');
  };

  const startCooldown = (): void => {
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

    const fail = (
      field: HTMLInputElement | HTMLTextAreaElement,
      message: string
    ): void => {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', 'contact-status');
      hasSubmittedStatus = false;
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

    const url = buildWhatsAppUrl(
      [`Hi, it's ${nameCheck.value}.`, '', messageCheck.value].join('\n')
    );
    window.open(url, '_blank', 'noopener,noreferrer');

    const fallback = createWhatsAppLink(url);

    contactStatus.classList.remove('is-error');
    contactStatus.replaceChildren(
      'WhatsApp should open with your message pre-filled (opens in a new tab). Press send there to reach us. If nothing opens, ',
      fallback,
      ` or call/message ${PHONE_DISPLAY}.`
    );
    hasSubmittedStatus = true;

    contactForm.reset();
    clearAllFieldErrors();
  });

  window.addEventListener('pagehide', releaseCooldown);
}

function describeHours(
  hours: { open: number; close: number } | null | undefined
): string {
  return hours
    ? `${formatHour(hours.open)} to ${formatHour(hours.close)}`
    : 'Closed';
}

function groupDays(): { days: Weekday[]; text: string }[] {
  const groups: { days: Weekday[]; text: string }[] = [];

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

function formatDayRange(days: readonly Weekday[]): string {
  const firstDay = days[0];
  const lastDay = days.at(-1);
  if (!firstDay || !lastDay) return '';
  if (days.length === 1) return firstDay;
  if (days.length === 2) return `${days[0]} and ${days[1]}`;
  return `${firstDay} to ${lastDay}`;
}

export function renderOpeningHours(): void {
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
