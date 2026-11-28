(() => {
  const storageKey = 'wedding-floating-wishes';
  const duration = 10500;
  const lanes = [22, 46, 71];
  const store = window.WeddingStore;
  const layer = document.createElement('div');
  layer.className = 'floating-wishes';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  function readState(fallback) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey));
      if (saved) {
        if (!Array.isArray(saved.active)) {
          saved.active = saved.active ? [{ ...saved.active, lane: 2, x: 12, y: lanes[2] }] : [];
        }
        return saved;
      }
    } catch {}
    return fallback;
  }

  let state = readState({ wishes: [], lastId: null, active: [], nextAt: 0 });
  let timer;
  const cards = new Map();
  let refreshing = false;
  let refreshAgain = false;

  function persist() {
    try { sessionStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
  }

  function render({ wish, x, y }, elapsed) {
    const card = document.createElement('div');
    card.className = 'floating-wish';
    card.style.setProperty('--wish-duration', duration + 'ms');
    card.style.setProperty('--wish-elapsed', -elapsed + 'ms');
    card.style.setProperty('--wish-x', x + '%');
    card.style.setProperty('--wish-anchor', -x + '%');
    card.style.setProperty('--wish-y', y + '%');
    const name = document.createElement('strong');
    name.textContent = wish.name;
    const message = document.createElement('p');
    message.textContent = wish.message;
    card.append(name, message);
    for (const symbol of ['♥', '♡', '♥']) {
      const heart = document.createElement('span');
      heart.className = 'floating-wish-heart';
      heart.textContent = symbol;
      card.append(heart);
    }
    layer.append(card);
    cards.set(wish.id, card);
  }

  function tick() {
    clearTimeout(timer);
    if (document.hidden) return;
    const now = Date.now();
    state.active = state.active.filter(card => now < card.startedAt + duration);
    const activeIds = new Set(state.active.map(card => card.wish.id));
    for (const [id, card] of cards) {
      if (activeIds.has(id)) continue;
      card.remove();
      cards.delete(id);
    }

    const nextAt = state.nextAt || 0;
    const freeLanes = lanes.map((_, i) => i).filter(i => !state.active.some(card => card.lane === i));
    const last = state.wishes.findIndex(wish => wish.id === state.lastId);
    const wish = state.wishes.slice(last + 1).concat(state.wishes.slice(0, last + 1))
      .find(item => !activeIds.has(item.id));
    if (wish && freeLanes.length && now >= nextAt) {
      const lane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
      state.active.push({
        wish, lane, startedAt: now,
        x: 5 + Math.random() * 90, y: lanes[lane] + Math.random() * 6,
      });
      state.lastId = wish.id;
      state.nextAt = now + 2400 + Math.random() * 4600;
      persist();
    }

    for (const card of state.active) {
      if (!cards.has(card.wish.id)) render(card, now - card.startedAt);
    }
    const wakeups = state.active.map(card => card.startedAt + duration);
    if (wish && freeLanes.length && state.nextAt > now) wakeups.push(state.nextAt);
    if (wakeups.length) timer = setTimeout(tick, Math.max(1, Math.ceil(Math.min(...wakeups) - now)));
  }

  async function loadServerWishes(side) {
    const response = await fetch('api/state?side=' + side, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Public wishes unavailable');
    const { messages } = await response.json();
    return messages.filter(message => message.kind === 'wish')
      .map(({ id, name, message, createdAt }) => ({ id: side + ':' + id, name, message, created_at: createdAt }));
  }

  async function refresh() {
    if (refreshing) { refreshAgain = true; return; }
    refreshing = true;
    try {
      const requests = store.configured ? [store.loadWishes()] : [];
      // GitHub Pages serves static files. The local Node server also has invitation wishes.
      const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
      if (local || (!store.configured && /^https?:$/.test(location.protocol))) {
        requests.push(loadServerWishes('bride'), loadServerWishes('groom'));
      }
      const results = await Promise.allSettled(requests);
      if (!results.some(result => result.status === 'fulfilled')) return;
      const wishes = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
      if (results.some(result => result.status === 'rejected')) wishes.push(...state.wishes);
      const unique = new Map();
      for (const wish of wishes) {
        if (wish?.id && typeof wish.name === 'string' && typeof wish.message === 'string' && !unique.has(wish.id)) {
          unique.set(wish.id, wish);
        }
      }
      // Oldest first within the recent set so newly added wishes join the end of the cycle.
      state.wishes = [...unique.values()].sort((a, b) =>
        Date.parse(a.created_at) - Date.parse(b.created_at) || String(a.id).localeCompare(String(b.id))).slice(-50);
      persist();
      tick();
    } finally {
      refreshing = false;
      if (refreshAgain) { refreshAgain = false; refresh(); }
    }
  }

  window.addEventListener('wedding-wish-saved', refresh);
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    state = readState(state);
    layer.replaceChildren();
    cards.clear();
    tick();
    refresh();
  });
  document.addEventListener('visibilitychange', tick);
  setInterval(() => { if (!document.hidden) refresh(); }, 45000);
  tick();
  refresh();
})();
