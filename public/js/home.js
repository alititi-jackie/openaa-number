/* OpenAA Number 首页交互：号码卡片由构建时静态渲染，本脚本负责
   分页、搜索、号码咨询弹窗、复制与回到顶部。逻辑与旧站一致。 */
(function () {
  'use strict';

  /* Measure the sticky stack (header + primary nav) so anchor landings
     and the searching-state bars sit flush below it. */
  var nmHeader = document.querySelector('.oa-header');
  var nmSitenav = document.querySelector('.oa-sitenav');
  var nmSearchBar = document.querySelector('.nm-search-sticky');
  function nmMeasureSticky() {
    var header = nmHeader ? nmHeader.getBoundingClientRect().height : 0;
    var sitenav = nmSitenav ? nmSitenav.getBoundingClientRect().height : 0;
    var searchBar = nmSearchBar ? nmSearchBar.getBoundingClientRect().height : 0;
    var style = document.documentElement.style;
    style.setProperty('--nm-header-height', header + 'px');
    style.setProperty('--nm-stack-height', (header + sitenav) + 'px');
    /* While searching, the search box sticks under the sitenav and the
       results panel sticks right below the search box. */
    style.setProperty('--nm-search-top', (header + sitenav) + 'px');
    style.setProperty('--nm-results-top', (header + sitenav + searchBar) + 'px');
    return header + sitenav;
  }
  nmMeasureSticky();
  if (typeof ResizeObserver !== 'undefined') {
    var nmStickyObserver = new ResizeObserver(nmMeasureSticky);
    [nmHeader, nmSitenav, nmSearchBar].forEach(function (el) {
      if (el) nmStickyObserver.observe(el);
    });
  }
  window.addEventListener('resize', nmMeasureSticky, { passive: true });

  /* Fit against the actual rendered text and card width, including WebView
     text magnification. CSS supplies a conservative no-JS fallback. */
  var nmFitFrame = 0;
  var nmFitMax = 19;
  var nmFitObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(nmScheduleFit) : null;
  function nmFitNumbers() {
    nmFitFrame = 0;
    var numbers = Array.prototype.map.call(document.querySelectorAll('.nm-number'), function (el) {
      var text = el.querySelector('.nm-number-text');
      var width = el.clientWidth - 6; // 3px breathing room on each side
      return text && width > 0 ? { el: el, text: text, width: width, size: nmFitMax } : null;
    }).filter(Boolean);
    // Batch each read/write phase to avoid one forced layout per card.
    numbers.forEach(function (n) { n.el.style.fontSize = nmFitMax + 'px'; });
    for (var pass = 0; pass < 4; pass++) {
      var changes = numbers.filter(function (n) {
        var actual = n.text.getBoundingClientRect().width;
        if (actual <= n.width) return false;
        n.size = Math.max(1, Math.min(n.size - 0.1, Math.floor(n.size * n.width / actual * 10) / 10));
        return true;
      });
      if (!changes.length) break;
      changes.forEach(function (n) { n.el.style.fontSize = n.size + 'px'; });
    }
  }
  function nmScheduleFit() {
    if (!nmFitFrame) nmFitFrame = requestAnimationFrame(nmFitNumbers);
  }
  function nmObserveNumbers() {
    if (nmFitObserver) {
      nmFitObserver.disconnect();
      document.querySelectorAll('.nm-number-grid, .nm-number-text').forEach(function (el) {
        nmFitObserver.observe(el);
      });
    }
    nmScheduleFit();
  }
  window.addEventListener('resize', nmScheduleFit, { passive: true });
  window.addEventListener('pageshow', nmScheduleFit);
  if (typeof MutationObserver !== 'undefined') {
    var nmGridObserver = new MutationObserver(nmObserveNumbers);
    document.querySelectorAll('.nm-number-grid').forEach(function (grid) {
      nmGridObserver.observe(grid, { childList: true });
    });
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(nmScheduleFit);
  nmObserveNumbers();

  /* ---------- Toast ---------- */
  function showToast(text) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var t = document.createElement('div');
    t.className = 'toast';
    t.textContent = text;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2400);
  }
  window.showToast = showToast;

  /* ---------- 分类条 ---------- */

  function setNmActive(hash) {
    var target = (hash || '').replace(/^\//, '');
    document.querySelectorAll('.oa-sitenav a').forEach(function (a) {
      var on = (a.getAttribute('href') || '').replace(/^\//, '') === target;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  document.querySelectorAll('.oa-sitenav a').forEach(function (a) {
    a.addEventListener('click', function () { setNmActive(a.getAttribute('href')); });
  });
  if (location.hash) setNmActive(location.hash);

  if ('IntersectionObserver' in window) {
    var nmObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setNmActive('#' + entry.target.id);
      });
    }, { root: null, rootMargin: '-120px 0px -65% 0px', threshold: 0.01 });
    ['top', 'triple', 'quad', 'other', 'contact'].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) nmObserver.observe(node);
    });
  }

  /* ---------- 联系方式：默认折叠；显式联系入口打开 ---------- */
  var nmContactDetails = document.getElementById('nmContactDetails');
  function revealNmContact() {
    if (nmContactDetails) nmContactDetails.open = true;
  }
  if (nmContactDetails) {
    // The article retains #contact, including existing links from guide pages.
    if (location.hash === '#contact') revealNmContact();
    window.addEventListener('hashchange', function () {
      if (location.hash === '#contact') revealNmContact();
    });
    // Clicking the same hash again must reopen a manually collapsed panel.
    document.addEventListener('click', function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest('a[href]');
      if (!link) return;
      var href = link.getAttribute('href');
      if (href === '#contact' || href === '/#contact') revealNmContact();
    });
  }

  /* ---------- 咨询弹窗 ---------- */
  var nmContactModal = null;
  var nmContactNumber = '';
  var nmContactReturnFocus = null;
  var nmContactCloseTimer = null;
  var nmContactSession = 0;

  function clearNmContactCloseTimer() {
    if (nmContactCloseTimer) { clearTimeout(nmContactCloseTimer); nmContactCloseTimer = null; }
  }
  function showNmToast(message) { showToast(message); }
  function clearNmCopyStatus() {
    var status = nmContactModal && nmContactModal.querySelector('#nmCopyStatus');
    if (!status) return;
    status.textContent = '';
    status.classList.remove('is-visible', 'is-error');
  }
  function showNmCopyStatus(message, isError) {
    var status = nmContactModal && nmContactModal.querySelector('#nmCopyStatus');
    if (!status) { showNmToast(message); return; }
    status.textContent = message;
    status.classList.toggle('is-error', !!isError);
    status.classList.add('is-visible');
  }
  function nmFlashCopiedButton(btn) {
    if (!btn) return;
    if (btn.dataset.nmOrigText == null) btn.dataset.nmOrigText = btn.textContent;
    btn.classList.add('is-copied');
    btn.textContent = '✓ 已复制';
    clearTimeout(btn._nmCopyTimer);
    btn._nmCopyTimer = setTimeout(function () {
      btn.classList.remove('is-copied');
      btn.textContent = btn.dataset.nmOrigText;
    }, 2000);
  }
  function nmResetCopyButtons() {
    if (!nmContactModal) return;
    nmContactModal.querySelectorAll('button.is-copied').forEach(function (btn) {
      clearTimeout(btn._nmCopyTimer);
      btn.classList.remove('is-copied');
      if (btn.dataset.nmOrigText != null) btn.textContent = btn.dataset.nmOrigText;
    });
  }
  function copyNmText(value, successMessage, closeModalOnSuccess, btnEl) {
    var text = String(value || '');
    var session = nmContactSession;
    function handleCopySuccess() {
      if (closeModalOnSuccess && (session !== nmContactSession || !nmContactModal || nmContactModal.hidden)) return;
      showNmCopyStatus(successMessage, false);
      nmFlashCopiedButton(btnEl);
      showNmToast(successMessage);
      if (closeModalOnSuccess) {
        clearNmContactCloseTimer();
        nmContactCloseTimer = setTimeout(function () {
          nmContactCloseTimer = null;
          if (session === nmContactSession) closeNmContact();
        }, 1500);
      }
    }
    function fallbackCopy() {
      var field = document.createElement('textarea');
      field.value = text;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.left = '-9999px';
      document.body.appendChild(field);
      field.select();
      field.setSelectionRange(0, field.value.length);
      var copied = false;
      try { copied = document.execCommand('copy'); } catch (err) { copied = false; }
      field.remove();
      if (copied) handleCopySuccess();
      else if (!closeModalOnSuccess || session === nmContactSession) {
        showNmCopyStatus('复制失败，请长按文字手动复制：' + text, true);
        var statusEl = nmContactModal && nmContactModal.querySelector('#nmCopyStatus');
        if (statusEl && statusEl.scrollIntoView) statusEl.scrollIntoView({ block: 'nearest' });
        showNmToast('复制失败，请长按文字手动复制');
      }
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(handleCopySuccess).catch(fallbackCopy);
    } else {
      fallbackCopy();
    }
  }
  function copyNmWechat(btn) { copyNmText('hola24', '微信号已复制：hola24', false, btn); }
  window.copyNmWechat = copyNmWechat;

  function ensureNmContactModal() {
    if (nmContactModal) return nmContactModal;
    nmContactModal = document.createElement('div');
    nmContactModal.className = 'nm-contact-overlay';
    nmContactModal.hidden = true;
    nmContactModal.innerHTML = '<section class="nm-contact-dialog" role="dialog" aria-modal="true" aria-labelledby="nmContactTitle">' +
      '<button class="nm-contact-close" type="button" aria-label="关闭弹窗">×</button>' +
      '<div class="nm-contact-mark" aria-hidden="true">微信</div>' +
      '<h2 id="nmContactTitle">查询号码在售情况</h2>' +
      '<p class="nm-contact-intro">请添加微信：<strong>hola24</strong></p>' +
      '<p class="nm-contact-desc">查询号码是否仍在售及购买事宜。</p>' +
      '<div class="nm-purchase-notice" id="nmPurchaseNotice">' +
        '<h3>购买须知</h3>' +
        '<p><strong>号码与套餐：</strong>本站仅出售号码，不包含手机套餐。购买成功后提供转网所需账号及密码，需自行办理转网。</p>' +
        '<p><strong>付款方式：</strong>支持微信、Zelle 等常见付款方式。</p>' +
        '<p><strong>转网与退换：</strong>本站号码均为虚拟网络运营商号码，不保证所有号码均可转入指定运营商。号码售出后，概不退换。若指定运营商无法接收，建议更换为支持转入的运营商；具体规则以适用法律为准。</p>' +
        '<p><strong>转出期限：</strong>请尽量在购买后 20 天内完成转出。</p>' +
        '<p><strong>逾期托管：</strong>超过 20 天仍未转出的号码，按每月 $4 收取托管费用。具体计费规则请在购买前确认。</p>' +
        '<a href="/purchase-guide/" target="_blank" rel="noopener">查看完整购买说明 →</a>' +
      '</div>' +
      '<div class="nm-contact-number-label">您选择的手机号</div>' +
      '<div class="nm-contact-number" id="nmContactNumber"></div>' +
      '<div class="nm-contact-actions">' +
      '<button class="nm-contact-copy-primary" type="button" id="nmCopyWechatBtn">复制微信号</button>' +
      '<button class="nm-contact-copy-secondary" type="button" id="nmCopyNumberBtn">复制当前手机号</button>' +
      '</div>' +
      '<p class="nm-copy-status" id="nmCopyStatus" role="status" aria-live="polite"></p>' +
      '<p class="nm-contact-tip">添加微信时，请备注您要查询的手机号。</p>' +
      '</section>';
    document.body.appendChild(nmContactModal);
    nmContactModal.addEventListener('click', function (event) {
      if (event.target === nmContactModal || event.target.classList.contains('nm-contact-close')) closeNmContact();
    });
    nmContactModal.querySelector('#nmCopyWechatBtn').addEventListener('click', function (event) {
      copyNmText('hola24', '微信号已复制：hola24', true, event.currentTarget);
    });
    nmContactModal.querySelector('#nmCopyNumberBtn').addEventListener('click', function (event) {
      copyNmText(nmContactNumber, '手机号已复制：' + nmContactNumber, true, event.currentTarget);
    });
    document.addEventListener('keydown', function (event) {
      if (!nmContactModal || nmContactModal.hidden) return;
      if (event.key === 'Escape') { closeNmContact(); return; }
      if (event.key !== 'Tab') return;
      var focusables = nmContactModal.querySelectorAll('a[href], button:not([disabled])');
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (!nmContactModal.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    return nmContactModal;
  }

  function openNmContact(number, triggerEl) {
    nmContactReturnFocus = triggerEl || document.activeElement || null;
    clearNmContactCloseTimer();
    nmContactSession++;
    nmContactNumber = String(number || '').trim();
    var modal = ensureNmContactModal();
    clearNmCopyStatus();
    nmResetCopyButtons();
    modal.querySelector('#nmContactNumber').textContent = nmContactNumber;
    modal.hidden = false;
    document.body.classList.add('nm-contact-open');
    var closeButton = modal.querySelector('.nm-contact-close');
    if (closeButton) closeButton.focus();
  }
  function closeNmContact() {
    clearNmContactCloseTimer();
    nmContactSession++;
    clearNmCopyStatus();
    if (nmContactModal) nmContactModal.hidden = true;
    document.body.classList.remove('nm-contact-open');
    if (nmContactReturnFocus && document.contains(nmContactReturnFocus)) nmContactReturnFocus.focus();
    nmContactReturnFocus = null;
  }

  /* 卡片点击（事件委托，含搜索结果里的克隆卡片） */
  document.addEventListener('click', function (event) {
    var card = event.target.closest('.nm-number-card');
    if (!card || card.classList.contains('nm-nav-card')) return;
    if (card.dataset.sold) { showToast('此号码已售出'); }
    else { openNmContact(card.dataset.formatted, card); }
  });

  /* ---------- 分页（在静态卡片上切换可见页） ---------- */
  var NM_PAGE_SIZE = 30;
  var NM_GROUP_PAGES = { triple: 1, quad: 1, other: 1 };

  function nmPageLayout(total) {
    var layout = [];
    if (total <= NM_PAGE_SIZE) {
      layout.push({ start: 0, count: total, hasPrev: false, hasNext: false });
      return layout;
    }
    var i = 0;
    var first = true;
    while (i < total) {
      var remaining = total - i;
      if (first) {
        layout.push({ start: i, count: NM_PAGE_SIZE - 1, hasPrev: false, hasNext: true });
        i += NM_PAGE_SIZE - 1;
        first = false;
      } else if (remaining <= NM_PAGE_SIZE - 1) {
        layout.push({ start: i, count: remaining, hasPrev: true, hasNext: false });
        i = total;
      } else {
        layout.push({ start: i, count: NM_PAGE_SIZE - 2, hasPrev: true, hasNext: true });
        i += NM_PAGE_SIZE - 2;
      }
    }
    return layout;
  }

  function nmScrollToGroup(key) {
    var sec = document.getElementById(key);
    if (!sec) return;
    var top = sec.getBoundingClientRect().top + window.pageYOffset - nmMeasureSticky() - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }

  function nmNavButton(key, dir, label, targetPage, pages) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nm-number-card nm-nav-card';
    btn.style.background = 'linear-gradient(135deg, #1a73e8, #1765cc)';
    btn.style.borderColor = '#1765cc';
    btn.style.color = '#fff';
    btn.setAttribute('aria-label', label);
    var main = document.createElement('span');
    main.className = 'nm-nav-label';
    main.textContent = (dir < 0 ? '‹ ' : '') + label + (dir > 0 ? ' ›' : '');
    btn.appendChild(main);
    var sub = document.createElement('span');
    sub.className = 'nm-nav-sub';
    sub.textContent = '第 ' + targetPage + ' / ' + pages + ' 页';
    btn.appendChild(sub);
    btn.addEventListener('click', function () {
      if (targetPage >= 1 && targetPage <= pages) {
        NM_GROUP_PAGES[key] = targetPage;
        renderNmGroup(key);
        nmScrollToGroup(key);
      }
    });
    return btn;
  }

  function renderNmPagination(key, total) {
    var pages = nmPageLayout(total).length;
    var current = Math.min(Math.max(1, NM_GROUP_PAGES[key] || 1), Math.max(1, pages));
    NM_GROUP_PAGES[key] = current;
    ['Top', 'Bottom'].forEach(function (position) {
      var el = document.getElementById(key + 'Pagination' + position);
      if (!el) return;
      el.hidden = total <= NM_PAGE_SIZE;
      el.textContent = '';
      if (el.hidden) return;
      var info = document.createElement('span');
      info.className = 'nm-pagination-info';
      info.textContent = '第 ' + current + ' / ' + pages + ' 页';
      var actions = document.createElement('div');
      actions.className = 'nm-pagination-actions';
      var prev = document.createElement('button');
      prev.type = 'button';
      prev.className = 'nm-page-btn';
      prev.textContent = '上一页';
      prev.disabled = current <= 1;
      prev.setAttribute('aria-label', key + '上一页');
      prev.addEventListener('click', function () {
        if (NM_GROUP_PAGES[key] > 1) {
          NM_GROUP_PAGES[key]--;
          renderNmGroup(key);
          nmScrollToGroup(key);
        }
      });
      var page = document.createElement('span');
      page.className = 'nm-page-current';
      page.textContent = current;
      page.setAttribute('aria-current', 'page');
      var next = document.createElement('button');
      next.type = 'button';
      next.className = 'nm-page-btn';
      next.textContent = '下一页';
      next.disabled = current >= pages;
      next.setAttribute('aria-label', key + '下一页');
      next.addEventListener('click', function () {
        if (NM_GROUP_PAGES[key] < pages) {
          NM_GROUP_PAGES[key]++;
          renderNmGroup(key);
          nmScrollToGroup(key);
        }
      });
      actions.appendChild(prev);
      actions.appendChild(page);
      actions.appendChild(next);
      el.appendChild(info);
      el.appendChild(actions);
    });
  }

  function groupCards(key) {
    var grid = document.getElementById(key + 'Grid');
    if (!grid) return [];
    return Array.prototype.filter.call(grid.children, function (el) {
      return el.classList.contains('nm-number-card') && !el.classList.contains('nm-nav-card');
    });
  }

  function renderNmGroup(key) {
    var grid = document.getElementById(key + 'Grid');
    if (!grid) return;
    var cards = groupCards(key);
    var total = cards.length;
    grid.querySelectorAll('.nm-nav-card').forEach(function (n) { n.remove(); });
    if (!total) {
      grid.innerHTML = '<div class="nm-loading">暂无号码</div>';
      return;
    }
    var layout = nmPageLayout(total);
    var pages = layout.length;
    var current = Math.min(Math.max(1, NM_GROUP_PAGES[key] || 1), pages);
    NM_GROUP_PAGES[key] = current;
    renderNmPagination(key, total);
    var page = layout[current - 1];
    cards.forEach(function (card, i) {
      card.hidden = !(i >= page.start && i < page.start + page.count);
    });
    if (page.hasPrev) grid.insertBefore(nmNavButton(key, -1, '上一页', current - 1, pages), cards[page.start]);
    if (page.hasNext) grid.appendChild(nmNavButton(key, 1, '下一页', current + 1, pages));
    nmScheduleFit();
  }

  /* ---------- 搜索（数据源 = 页面上全部静态卡片） ---------- */
  function allCards() {
    var out = [];
    ['freshGrid', 'tripleGrid', 'quadGrid', 'otherGrid'].forEach(function (id) {
      var grid = document.getElementById(id);
      if (!grid) return;
      Array.prototype.forEach.call(grid.children, function (el) {
        if (el.classList.contains('nm-number-card') && !el.classList.contains('nm-nav-card')) out.push(el);
      });
    });
    return out;
  }

  function cardMatches(card, query, digits) {
    var d = card.dataset;
    var number = d.number || '';
    var group = d.group;
    var groupText = group === 'triple' ? '三连号 三连' : group === 'quad' ? '四连号 四连' : '精品 好记号 其它';
    var searchable = [
      number, d.formatted || '', groupText,
      d.sold ? '已售 已售出' : '',
      d.hot ? '热卖 热门' : '',
      d.drop ? '降价 特价' : '',
      d.freshnew ? '新号 新上架' : '',
      d.price || '',
    ].join(' ').toLowerCase();
    if (digits && number.indexOf(digits) >= 0) return true;
    if (query.indexOf('三连') >= 0 && group === 'triple') return true;
    if (query.indexOf('四连') >= 0 && group === 'quad') return true;
    if ((query.indexOf('精品') >= 0 || query.indexOf('好记') >= 0) && group === 'other') return true;
    if ((query.indexOf('降价') >= 0 || query.indexOf('特价') >= 0) && d.drop) return true;
    if ((query.indexOf('新号') >= 0 || query.indexOf('新上架') >= 0) && d.freshnew) return true;
    if ((query.indexOf('热卖') >= 0 || query.indexOf('热门') >= 0) && d.hot) return true;
    if ((query.indexOf('已售') >= 0 || query.indexOf('售出') >= 0) && d.sold) return true;
    return searchable.indexOf(query) >= 0;
  }

  function runNmSearch(value) {
    var input = document.getElementById('nmSearchInput');
    var results = document.getElementById('nmSearchResults');
    var count = document.getElementById('nmSearchCount');
    var grid = document.getElementById('searchGrid');
    var query = String(value == null ? (input ? input.value : '') : value).trim().toLowerCase();
    var digits = query.replace(/\D/g, '');
    if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
    var sections = ['triple', 'quad', 'other'];
    var freshSection = document.getElementById('fresh');
    var freshGrid = document.getElementById('freshGrid');
    var hasFresh = !!(freshGrid && freshGrid.querySelector('.nm-number-card'));
    if (!query) {
      if (results) { results.hidden = true; results.classList.remove('nm-search-results-active'); }
      if (nmSearchBar) nmSearchBar.classList.remove('nm-searching');
      sections.forEach(function (key) { var el = document.getElementById(key); if (el) el.hidden = false; });
      if (freshSection) freshSection.hidden = !hasFresh;
      nmScheduleFit();
      return;
    }
    sections.forEach(function (key) { var el = document.getElementById(key); if (el) el.hidden = true; });
    if (freshSection) freshSection.hidden = true;
    if (results) { results.hidden = false; results.classList.add('nm-search-results-active'); }
    if (nmSearchBar) nmSearchBar.classList.add('nm-searching');
    var matched = allCards().filter(function (card) { return cardMatches(card, query, digits); });
    if (count) count.textContent = matched.length ? '找到 ' + matched.length + ' 个号码' : '没有找到符合条件的号码';
    if (grid) {
      grid.textContent = '';
      matched.forEach(function (card) {
        var clone = card.cloneNode(true);
        clone.hidden = false;
        grid.appendChild(clone);
      });
      if (!matched.length) grid.innerHTML = '<div class="nm-loading">试试输入区号（如 917）、尾号（如 8888）或更短的数字</div>';
    }
    nmScheduleFit();
  }

  var nmSearchForm = document.getElementById('nmSearchForm');
  var nmSearchInput = document.getElementById('nmSearchInput');
  var nmSearchClear = document.getElementById('nmSearchClear');
  function syncNmSearchClear() {
    if (nmSearchClear && nmSearchInput) nmSearchClear.hidden = !nmSearchInput.value;
  }
  if (nmSearchClear && nmSearchInput) {
    nmSearchClear.addEventListener('click', function () {
      nmSearchInput.value = '';
      runNmSearch('');
      syncNmSearchClear();
      nmSearchInput.focus();
    });
  }
  if (nmSearchForm) nmSearchForm.addEventListener('submit', function (event) { event.preventDefault(); runNmSearch(); });
  if (nmSearchInput) {
    nmSearchInput.addEventListener('input', function () { runNmSearch(); syncNmSearchClear(); });
    nmSearchInput.addEventListener('search', function () { runNmSearch(); syncNmSearchClear(); });
  }

  /* ---------- 初始化 ---------- */
  ['triple', 'quad', 'other'].forEach(renderNmGroup);
  var initialQuery = new URLSearchParams(location.search).get('q') || '';
  if (initialQuery) {
    if (nmSearchInput && !nmSearchInput.value) nmSearchInput.value = initialQuery;
    runNmSearch(initialQuery);
    syncNmSearchClear();
    var searchSection = document.getElementById('number-search');
    if (searchSection) searchSection.scrollIntoView();
  } else if (location.hash) {
    var ht = document.getElementById(location.hash.slice(1));
    if (ht) ht.scrollIntoView();
  }
})();
