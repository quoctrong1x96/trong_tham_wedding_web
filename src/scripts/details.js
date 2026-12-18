(() => {
  const store = window.WeddingStore, data = window.WEDDING_DATA, copies = window.WEDDING_COPY;
  const draft = store.readDraft();
  const params = new URLSearchParams(location.search);
  const requested = params.get('lang');
  const languages = ['vi', 'en', 'zh-TW'];
  let lang = languages.includes(requested) ? requested : languages.includes(draft?.lang) ? draft.lang : 'vi';
  let currentPhoto = 0, photoTrigger, wishAttempt = null, sending = false, loadVersion = 0;
  const photos = window.WEDDING_ALBUM;
  const c = () => copies[lang];
  const escape = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  function render() {
    document.documentElement.lang = lang; document.getElementById('details-language').value = lang;
    document.querySelectorAll('[data-copy]').forEach(element => { element.textContent = c()[element.dataset.copy]; });
    document.getElementById('bridal-book-link').href = `album-nha-gai.html?lang=${encodeURIComponent(lang)}`;
    document.getElementById('memories-home').href = `index.html?lang=${encodeURIComponent(lang)}`;
    document.getElementById('wish-name').placeholder = c().namePlaceholder;
    document.getElementById('wish-message').placeholder = c().messagePlaceholder;
    document.getElementById('close-album').setAttribute('aria-label', c().close);
    document.getElementById('previous-photo').setAttribute('aria-label', c().previous);
    document.getElementById('next-photo').setAttribute('aria-label', c().next);
    document.getElementById('album-grid').innerHTML = photos.map((photo, index) => `<button type="button" class="album-tile" data-photo="${index}" aria-label="${escape(c().photo)} ${index + 1}"><img src="assets/images/album/thumbs/${photo}" alt="${escape(c().photo)} ${index + 1} · ${escape(data.groom)} &amp; ${escape(data.bride)}" loading="lazy" decoding="async" /></button>`).join('');
    document.querySelectorAll('[data-photo]').forEach(button => button.addEventListener('click', () => { photoTrigger = button; currentPhoto = Number(button.dataset.photo); showPhoto(); document.getElementById('album-dialog').showModal(); }));
    if (document.getElementById('album-dialog').open) showPhoto();
    renderWishList();
  }
  function showPhoto() {
    const image = document.getElementById('album-image'); image.src = `assets/images/album/${photos[currentPhoto]}`; image.alt = `${c().photo} ${currentPhoto + 1} · ${data.groom} & ${data.bride}`;
    document.getElementById('photo-index').textContent = `${currentPhoto + 1} / ${photos.length}`;
  }
  const dialog = document.getElementById('album-dialog');
  document.getElementById('close-album').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => photoTrigger?.focus());
  document.getElementById('previous-photo').addEventListener('click', () => { currentPhoto = (currentPhoto + photos.length - 1) % photos.length; showPhoto(); });
  document.getElementById('next-photo').addEventListener('click', () => { currentPhoto = (currentPhoto + 1) % photos.length; showPhoto(); });
  dialog.addEventListener('keydown', event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); currentPhoto = (currentPhoto + (event.key === 'ArrowRight' ? 1 : photos.length - 1)) % photos.length; showPhoto(); } });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  const wishPageSize = 2;
  const wishList = document.getElementById('wish-list');
  const wishCount = document.getElementById('wish-count');
  const wishListError = document.getElementById('wish-list-error');
  const cover = document.getElementById('open-wish-book');
  const previousWishes = document.getElementById('previous-wishes');
  const moreWishes = document.getElementById('more-wishes');
  const refreshWishes = document.getElementById('refresh-wishes');
  let wishes = [], activePage = -1, wishLoadState = 'loading';
  function renderWishList(animate = false) {
    const open = activePage >= 0;
    const start = activePage * wishPageSize;
    const spread = open ? wishes.slice(start, start + wishPageSize) : [];
    const entries = spread.map((wish, index) => {
      const article = document.createElement('article'); article.className = 'wish-entry wish-leaf' + (animate ? ' wish-leaf-turn' : '');
      const number = document.createElement('span'); number.className = 'wish-page-number';
      number.textContent = String(start + index + 1).padStart(2, '0');
      number.setAttribute('aria-hidden', 'true');
      const name = document.createElement('strong'); name.textContent = wish.name;
      const time = document.createElement('time'); time.dateTime = wish.created_at;
      time.textContent = new Intl.DateTimeFormat(c().locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(wish.created_at));
      const message = document.createElement('p'); message.textContent = wish.message;
      article.append(name, time, message, number); return article;
    });
    const lastScroll = animate ? 0 : wishList.scrollTop;
    wishList.replaceChildren(...entries);
    wishList.hidden = !open;
    wishList.scrollTop = lastScroll || 0;
    cover.hidden = open;
    cover.disabled = !wishes.length;
    const totalPages = Math.ceil(wishes.length / wishPageSize);
    wishCount.textContent = open ? c().wishPage.replace('{page}', activePage + 1).replace('{total}', totalPages)
      : !store.configured ? c().wishesOffline
      : wishes.length ? c().wishTotal.replace('{count}', wishes.length)
      : wishLoadState === 'loading' ? c().loadingWishes : wishLoadState === 'error' ? '' : c().emptyWishes;
    previousWishes.hidden = !open;
    previousWishes.disabled = activePage < 1;
    const hasNext = open && activePage + 1 < totalPages;
    moreWishes.textContent = c().wishNext;
    moreWishes.hidden = !hasNext;
    wishListError.hidden = wishLoadState !== 'error';
    wishListError.textContent = c().wishLoadError;
    refreshWishes.hidden = wishLoadState !== 'error';
  }
  function showNextWishes() {
    if ((activePage + 1) * wishPageSize >= wishes.length) return;
    activePage++;
    renderWishList(true);
    if (moreWishes.hidden) wishList.focus({ preventScroll: true });
  }
  async function loadWishes({ newest = false } = {}) {
    if (!store.configured) return;
    const version = ++loadVersion;
    wishLoadState = 'loading';
    try {
      // The server already orders by created_at DESC, then id DESC across pages.
      const rows = await store.loadAllWishes();
      if (version !== loadVersion) return;
      wishes = store.uniqueWishes(rows);
      if (activePage >= 0) {
        activePage = newest && wishes.length ? 0 : Math.min(activePage, Math.ceil(wishes.length / wishPageSize) - 1);
        if (newest) wishList.scrollTop = 0;
      }
      wishLoadState = 'ready';
    } catch {
      if (version !== loadVersion) return;
      wishLoadState = 'error';
    }
    renderWishList();
  }
  cover.addEventListener('click', () => { if (wishes.length) { showNextWishes(); wishList.focus({ preventScroll: true }); } });
  moreWishes.addEventListener('click', showNextWishes);
  previousWishes.addEventListener('click', () => {
    if (activePage > 0) { activePage--; renderWishList(true); if (activePage === 0) moreWishes.focus({ preventScroll: true }); }
  });
  refreshWishes.addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await loadWishes(); if (button.hidden) (activePage >= 0 ? wishList : cover).focus(); } finally { button.disabled = false; }
  });
  const wishMessage = document.getElementById('wish-message');
  const wishCharacters = document.getElementById('wish-characters');
  const updateWishCharacters = () => { wishCharacters.textContent = `${(wishMessage.value || '').length} / 1000`; };
  wishMessage.addEventListener('input', updateWishCharacters);
  updateWishCharacters();
  document.getElementById('wish-form').addEventListener('submit', async event => {
    event.preventDefault(); if (sending) return;
    const form = event.currentTarget, name = document.getElementById('wish-name').value.trim(), message = document.getElementById('wish-message').value.trim(), status = document.getElementById('wish-status');
    if (!name || !message) { status.textContent = c().wishError; return; }
    if (!store.configured) { status.textContent = c().wishesOffline; return; }
    if (!wishAttempt || wishAttempt.name !== name || wishAttempt.message !== message) wishAttempt = { id: store.uuid(), name, message, lang };
    sending = true; const button = form.querySelector('[type=submit]'); button.disabled = true; status.textContent = c().saving;
    const submitted = { ...wishAttempt };
    try {
      await store.saveWish(submitted); status.textContent = c().wishSaved;
      window.dispatchEvent(new Event('wedding-wish-saved'));
      if (wishMessage.value.trim() === submitted.message) wishMessage.value = '';
      updateWishCharacters();
      wishAttempt = null; await loadWishes({ newest: true });
    } catch { status.textContent = c().wishError; }
    finally { sending = false; button.disabled = false; }
  });
  document.getElementById('details-language').addEventListener('change', event => {
    lang = event.target.value; const url = new URL(location.href); url.searchParams.set('lang', lang); history.replaceState(null, '', url);
    const latest = store.readDraft(); if (latest) store.writeDraft({ ...latest, lang }); render();
  });
  if (typeof draft?.name === 'string') document.getElementById('wish-name').value = draft.name;
  render();
  loadWishes();
})();
