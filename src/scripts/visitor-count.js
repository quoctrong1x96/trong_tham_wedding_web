(() => {
  // Owner-provided total from before browser tracking began. Display only.
  const historicalVisitBaseline = 300;
  const visitorKey = 'wedding-count-visitor';
  const store = window.WeddingStore;
  let visitor;
  let count = null;
  let pending = false;
  try {
    visitor = localStorage.getItem(visitorKey);
  } catch {}
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(visitor || '')) {
    try { visitor = sessionStorage.getItem(visitorKey); } catch {}
  }
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(visitor || '')) visitor = store?.uuid?.() || crypto.randomUUID();
  try { localStorage.setItem(visitorKey, visitor); } catch {}
  try { sessionStorage.setItem(visitorKey, visitor); } catch {}

  const badge = document.createElement('div');
  badge.className = 'visitor-count';
  badge.hidden = true;
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '♡';
  const label = document.createElement('span');
  badge.append(icon, label);
  document.body.append(badge);

  function render() {
    if (count === null) return;
    const lang = document.documentElement.lang || 'vi';
    const value = new Intl.NumberFormat(lang).format(historicalVisitBaseline + count);
    label.textContent = lang === 'en' ? value + ' visitors'
      : lang === 'zh-TW' ? value + ' 位訪客' : value + ' người truy cập';
    badge.hidden = false;
    badge.title = lang === 'en' ? '300 historical visits, plus unique browsers recorded since tracking began'
      : lang === 'zh-TW' ? '包含啟用計數前的 300 次瀏覽，以及啟用後記錄的不重複瀏覽器' : '300 lượt trước khi bật bộ đếm, cộng số trình duyệt được ghi nhận từ khi bật bộ đếm';
  }
  render();
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  async function update() {
    if (pending || location.protocol === 'file:') return;
    pending = true;
    try {
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      let total;
      if (local || !store?.configured) {
        const response = await fetch('api/interactions?side=groom', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'visit', visitor }), signal: AbortSignal.timeout(10000), cache: 'no-store',
        });
        if (!response.ok) throw new Error('Visitor counter unavailable');
        total = (await response.json()).count;
      } else if (store.configured) {
        total = await store.registerVisit(visitor);
      }
      if (!Number.isSafeInteger(total) || total < 0 || total > Number.MAX_SAFE_INTEGER - historicalVisitBaseline) throw new Error('Invalid visitor count');
      count = total;
      render();
    } catch { badge.hidden = count === null; }
    finally { pending = false; }
  }
  update();
  window.addEventListener('pageshow', event => { if (event.persisted) update(); });
  window.addEventListener('online', update);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });
})();
