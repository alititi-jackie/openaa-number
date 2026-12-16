/* Image lightbox (0.22.0): images with data-lightbox (or inside
   .oa-content when opts say so) open fullscreen; click/Esc closes. */
(function () {
  let box = null;
  function close() { if (box) { box.remove(); box = null; } }
  function open(img) {
    close();
    box = document.createElement('figure');
    box.className = 'oa-lightbox open';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', img.alt || '图片');
    const big = document.createElement('img');
    big.src = img.currentSrc || img.src; big.alt = img.alt || '';
    box.appendChild(big);
    if (img.alt) {
      const cap = document.createElement('figcaption');
      cap.textContent = img.alt; box.appendChild(cap);
    }
    box.addEventListener('click', close);
    document.body.appendChild(box);
  }
  document.addEventListener('click', e => {
    const img = e.target.closest('img[data-lightbox]');
    if (img) open(img);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.OpenAAUI = Object.assign(window.OpenAAUI || {}, {openLightbox: open, closeLightbox: close});
})();
