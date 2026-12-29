import { headerMenu, headerMenuButton } from './dom.js';

function openHeaderMenu() {
  if (!headerMenu.hidden) return;

  headerMenu.hidden = false;
  headerMenuButton.setAttribute('aria-expanded', 'true');
}

function closeHeaderMenu({ restoreFocus = false } = {}) {
  if (headerMenu.hidden) return;

  headerMenu.hidden = true;
  headerMenuButton.setAttribute('aria-expanded', 'false');

  if (restoreFocus) {
    headerMenuButton.focus();
  }
}

function handleMenuClick(event) {
  if (!(event.target instanceof Element)) return;

  const item = event.target.closest('button');
  if (!item || !headerMenu.contains(item)) return;

  closeHeaderMenu({ restoreFocus: true });
}

export function initHeaderMenu() {
  headerMenuButton.addEventListener('click', () => {
    if (headerMenu.hidden) {
      openHeaderMenu();
    } else {
      closeHeaderMenu({ restoreFocus: true });
    }
  });

  // Capture phase: fokus dikembalikan ke tombol pembuka sebelum handler item
  // (mis. dialog Bookmarklet/Impor) mencatat elemen pemicunya.
  headerMenu.addEventListener('click', handleMenuClick, true);

  document.addEventListener('click', (event) => {
    if (headerMenu.hidden) return;
    if (!(event.target instanceof Node)) return;
    if (headerMenu.contains(event.target)) return;
    if (headerMenuButton.contains(event.target)) return;

    const target =
      event.target instanceof Element ? event.target : event.target.parentElement;
    const isInteractive = Boolean(
      target?.closest(
        'button, a[href], input, select, textarea, label, summary, [tabindex]:not([tabindex="-1"])',
      ),
    );

    closeHeaderMenu({ restoreFocus: !isInteractive });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !headerMenu.hidden) {
      event.preventDefault();
      closeHeaderMenu({ restoreFocus: true });
    }
  });
}
