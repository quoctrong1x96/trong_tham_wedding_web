(() => {
  const vi = { back:'← Các album', title:'Ngày cưới Nhà gái', cover:'Album Nhà gái', intro:'Một ngày để nhớ, hai trang ảnh mỗi lần lật.', open:'Mở album →', prev:'← Trang trước', next:'Trang tiếp →', tip:'Vuốt ngang để lật. Chạm vào ảnh để xem lớn.', photo:'Ảnh cưới Nhà gái', spread:'Cặp trang', close:'Đóng', zoom:'Xem ảnh lớn', unavailable:'Album chưa có ảnh.' };
  const en = { back:'← All albums', title:"The bride’s wedding day", cover:"Bride’s album", intro:'A day to remember, two photos at a time.', open:'Open album →', prev:'← Previous', next:'Next →', tip:'Swipe to turn the pages. Tap a photo to enlarge it.', photo:'Bride’s wedding photo', spread:'Spread', close:'Close', zoom:'Enlarge photo', unavailable:'No photos are available yet.' };
  const zh = { back:'← 所有相簿', title:'女方婚禮', cover:'女方婚禮相簿', intro:'值得珍藏的一天，每次翻閱兩張照片。', open:'打開相簿 →', prev:'← 上一頁', next:'下一頁 →', tip:'左右滑動翻頁，點擊照片可放大。', photo:'女方婚禮照片', spread:'跨頁', close:'關閉', zoom:'放大照片', unavailable:'相簿暫無照片。' };
  const $ = id => document.getElementById(id);
  const standalone = Boolean($('bridal-return'));
  const scope = standalone ? document : $('album-nha-gai');
  if (!scope) return;
  let lang, c;
  const book = $('bridal-book'), stage = $('bridal-stage'), cover = $('bridal-cover'), spread = $('bridal-spread');
  const leaves = Array.from(spread.querySelectorAll('.bridal-leaf'));
  const next = $('bridal-next'), prev = $('bridal-prev'), status = $('bridal-index');
  const dialog = $('bridal-zoom'), zoom = dialog.querySelector('img');
  const photos = Array.isArray(window.WEDDING_BRIDAL_PHOTOS) ? window.WEDDING_BRIDAL_PHOTOS : [];
  const totals = Math.ceil(photos.length / 2);
  const loc = n => new Intl.NumberFormat(lang).format(n);
  let page = -1, touch = null, ignoreClickUntil = 0, focusedLeaf;
  function labelLeaf(leaf, index) {
    const img = leaf.querySelector('img');
    img.alt = c.photo + ' ' + loc(index + 1);
    leaf.setAttribute('aria-label', img.alt + ': ' + c.zoom);
    leaf.querySelector('.bridal-folio').textContent = loc(index + 1);
  }
  function labelStatus() {
    status.textContent = !totals ? c.unavailable : page < 0 ? '' : c.spread + ' ' + loc(page + 1) + ' / ' + loc(totals);
  }
  function localize() {
    const requested = standalone ? new URLSearchParams(location.search).get('lang') : document.documentElement.lang;
    lang = ['vi','en','zh-TW'].includes(requested) ? requested : 'vi';
    c = lang === 'en' ? en : lang === 'zh-TW' ? zh : vi;
    if (standalone) {
      document.documentElement.lang = lang;
      document.title = c.cover + ' · Trọng & Thắm';
      $('bridal-return').href = 'details.html?lang=' + lang + '#album-nha-gai';
    }
    scope.querySelectorAll('[data-words]').forEach(el => { el.textContent = c[el.dataset.words]; });
    book.setAttribute('aria-label', c.cover);
    dialog.setAttribute('aria-label', c.zoom); dialog.querySelector('button').setAttribute('aria-label', c.close);
    if (page >= 0) leaves.forEach((leaf, side) => { if (photos[page * 2 + side]) labelLeaf(leaf, page * 2 + side); });
    labelStatus();
  }
  cover.disabled = !totals;
  localize();
  $('details-language')?.addEventListener('change', localize);
  function goto(wanted) {
    if (wanted < 0 || wanted >= totals || wanted === page) return;
    const direction = wanted < page ? 'back' : 'forward';
    const first = page < 0;
    page = wanted;
    cover.hidden = true; spread.hidden = false;
    delete spread.dataset.turn;
    for (const [side, leaf] of leaves.entries()) {
      const i = page * 2 + side, img = leaf.querySelector('img'), folio = leaf.querySelector('.bridal-folio');
      const file = photos[i];
      leaf.toggleAttribute('data-empty', !file); leaf.disabled = !file;
      if (!file) { img.removeAttribute('src'); img.alt = ''; folio.textContent = ''; continue; }
      labelLeaf(leaf, i); img.src = file;
    }
    // Keep the book shell stationary while animating the two leaves.
    void spread.offsetWidth;
    spread.dataset.turn = direction;
    labelStatus();
    next.disabled = page >= totals - 1; prev.disabled = page <= 0;
    if (first || (document.activeElement === next && next.disabled) || (document.activeElement === prev && prev.disabled)) leaves[0].focus({preventScroll:true});
  }
  cover.addEventListener('click', () => goto(0));
  next.addEventListener('click', () => goto(page + 1));
  prev.addEventListener('click', () => goto(page - 1));
  book.addEventListener('keydown', e => {
    if (page < 0 || !['ArrowRight','ArrowLeft','Home','End'].includes(e.key)) return;
    e.preventDefault(); goto(e.key === 'Home' ? 0 : e.key === 'End' ? totals - 1 : page + (e.key === 'ArrowRight' ? 1 : -1));
  });
  stage.addEventListener('touchstart', e => { const t = e.touches[0]; touch = e.touches.length === 1 ? [t.clientX,t.clientY] : null; }, {passive:true});
  stage.addEventListener('touchcancel', () => { touch = null; });
  stage.addEventListener('touchend', e => {
    if (page < 0 || !touch) { touch = null; return; }
    const t = e.changedTouches[0], dx = t.clientX - touch[0], dy = t.clientY - touch[1];
    touch = null;
    if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
    ignoreClickUntil = Date.now() + 450;
    goto(page + (dx < 0 ? 1 : -1));
  }, {passive:true});
  leaves.forEach(leaf => leaf.addEventListener('click', () => {
    if (Date.now() < ignoreClickUntil || !dialog.showModal) return;
    const img = leaf.querySelector('img'); if (!img.getAttribute('src')) return;
    focusedLeaf = leaf; zoom.src = img.src; zoom.alt = img.alt; dialog.showModal();
  }));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { zoom.removeAttribute('src'); focusedLeaf?.focus({preventScroll:true}); });
})();
