/* Generic dialog behaviour (0.22.0): focus trap, Esc, backdrop close,
   focus restore. Registers on window.OpenAAUI like sibling scripts. */
(function () {
  let active = null, previousFocus = null;
  const focusable = () => active ? [...active.querySelectorAll(
    'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(el => !el.disabled && !el.closest('[hidden], [inert]') &&
      el.getClientRects().length) : [];
  function closeDialog() {
    if (!active) return;
    active.classList.remove('open');
    active.setAttribute('aria-hidden', 'true');
    active = null;
    if (previousFocus && previousFocus.isConnected) previousFocus.focus();
    previousFocus = null;
  }
  function openDialog(id) {
    const sheet = typeof id === 'string' ? document.getElementById(id) : id;
    if (!sheet) return;
    closeDialog();
    previousFocus = document.activeElement;
    active = sheet;
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
    const dialog = sheet.querySelector('[role="dialog"]') || sheet;
    dialog.tabIndex = -1;
    (focusable()[0] || dialog).focus();
  }
  document.addEventListener('click', e => {
    if (!active) return;
    if (e.target === active || e.target.closest('[data-dialog-close]')) closeDialog();
  });
  document.addEventListener('keydown', e => {
    if (!active) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDialog(); return; }
    if (e.key !== 'Tab') return;
    const items = focusable(), first = items[0], last = items[items.length - 1];
    if (!first) { e.preventDefault(); return; }
    if (!active.contains(document.activeElement) ||
        (e.shiftKey && document.activeElement === first) ||
        (!e.shiftKey && document.activeElement === last)) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    }
  });
  document.addEventListener('focusin', e => {
    if (active && !active.contains(e.target))
      (focusable()[0] || active.querySelector('[role="dialog"]')).focus();
  });
  window.OpenAAUI = Object.assign(window.OpenAAUI || {}, {openDialog, closeDialog});
})();
