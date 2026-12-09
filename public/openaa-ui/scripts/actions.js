/* Shared behavior; callers retain their own presentation.
   Merge into window.OpenAAUI, never replace or freeze it: sibling
   scripts (e.g. toast.js) register their own members on the same
   object, in any load order. */
window.OpenAAUI = Object.assign(window.OpenAAUI || {}, {
  bindMenu(button, menu, beforeToggle = () => {}) {
    const close = () => { menu.hidden = true; button.setAttribute('aria-expanded','false'); };
    button.addEventListener('click', e => { e.stopPropagation(); const open = menu.hidden; beforeToggle(); menu.hidden = !open; button.setAttribute('aria-expanded', String(open)); });
    menu.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', close);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    return close;
  },
  async copyText(value) {
    if (navigator.clipboard && window.isSecureContext) { try { await navigator.clipboard.writeText(value); return true; } catch (_) {} }
    const ta = document.createElement('textarea'); ta.value = value; ta.setAttribute('readonly',''); ta.style.position = 'fixed'; ta.style.top = '-9999px'; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) {} ta.remove(); return ok;
  },
  async share(data, notify) {
    if (navigator.share) { try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    notify(await this.copyText(data.url));
  }
});
