(() => {
  const visitorKey = 'wedding-count-visitor';
  const countKey = 'wedding-visitor-count';
  const store = window.WeddingStore;
  let visitor;
  let count = 201;
  try {
    visitor = localStorage.getItem(visitorKey);
    const cached = Number(sessionStorage.getItem(countKey));
    if (Number.isSafeInteger(cached) && cached >= 201) count = cached;
  } catch {}

  const badge = document.createElement('div');
  badge.className = 'visitor-count';
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '♡';
  const label = document.createElement('span');
  badge.append(icon, label);
  document.body.append(badge);

  function render() {
    const lang = document.documentElement.lang || 'vi';
    const value = new Intl.NumberFormat(lang).format(count);
    label.textContent = lang === 'en' ? value + ' visitors'
      : lang === 'zh-TW' ? value + ' 位訪客' : value + ' người truy cập';
  }
  render();
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  async function update() {
    try {
      if (!/^[a-f0-9-]{36}$/i.test(visitor || '')) {
        visitor = store.uuid();
        localStorage.setItem(visitorKey, visitor);
      }
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      let total;
      if (local) {
        const response = await fetch('api/interactions?side=groom', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'visit', visitor }), signal: AbortSignal.timeout(5000),
        });
        if (!response.ok) return;
        total = (await response.json()).count;
      } else if (store.configured) {
        total = await store.registerVisit(visitor);
      }
      if (!Number.isSafeInteger(total) || total < 201) return;
      count = Math.max(count, total);
      render();
      sessionStorage.setItem(countKey, String(count));
    } catch {}
  }
  update();
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
})();
