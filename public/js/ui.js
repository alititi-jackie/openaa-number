/* 全站分享按钮：优先系统分享，其次复制链接。 */
document.addEventListener('click', async function (e) {
  var b = e.target.closest('[data-share]');
  if (!b) return;
  var url = location.href;
  try {
    if (navigator.share) {
      await navigator.share({ title: document.title, url: url });
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showSiteToast('链接已复制');
    }
  } catch (err) {
    if (err && err.name !== 'AbortError') showSiteToast('请复制当前页面链接');
  }
});

function showSiteToast(text) {
  var old = document.querySelector('.site-toast');
  if (old) old.remove();
  var t = document.createElement('div');
  t.className = 'site-toast';
  t.textContent = text;
  t.style.cssText =
    'position:fixed;left:50%;bottom:calc(28px + env(safe-area-inset-bottom));transform:translateX(-50%);' +
    'background:rgba(17,24,39,.92);color:#fff;font-size:14px;padding:10px 18px;border-radius:999px;z-index:9999;' +
    'box-shadow:0 8px 24px rgba(15,23,42,.25)';
  document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, 2400);
}
window.showSiteToast = showSiteToast;

/* OpenAA 家族站点下拉菜单 */
document.addEventListener('DOMContentLoaded', function () {
  var btn = document.querySelector('[data-sites-btn]');
  var menu = document.getElementById('sitesMenu');
  if (!btn || !menu) return;
  function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', function (e) {
    if (!menu.hidden && !menu.contains(e.target)) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
});
