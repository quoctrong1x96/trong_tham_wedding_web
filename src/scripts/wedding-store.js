(() => {
  const config = window.WEDDING_CONFIG || {};
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(config.supabaseUrl || '') && !!config.supabasePublishableKey;
  const uuid = () => crypto.randomUUID();
  const readDraft = () => { try { return JSON.parse(sessionStorage.getItem('wedding-welcome') || 'null'); } catch { return null; } };
  const writeDraft = value => { try { sessionStorage.setItem('wedding-welcome', JSON.stringify(value)); } catch {} };
  async function request(path, options = {}) {
    if (!configured) throw Object.assign(new Error('Database is not configured'), { code: 'unconfigured' });
    const headers = { apikey: config.supabasePublishableKey, ...options.headers };
    // Legacy anon JWTs need the Authorization header. Publishable keys do not.
    if (config.supabasePublishableKey.startsWith('eyJ')) headers.Authorization = `Bearer ${config.supabasePublishableKey}`;
    const response = await fetch(`${config.supabaseUrl}/rest/v1/${path}`, { ...options, headers, signal: AbortSignal.timeout(15000), cache: 'no-store' });
    if (!response.ok) throw new Error(`Database request failed (${response.status})`);
    return response.status === 204 || response.headers.get('content-length') === '0' ? null : response.text().then(text => text ? JSON.parse(text) : null);
  }
  async function saveResponse(response) {
    const body = {
      id: response.responseId, session_id: response.sessionId, name: response.name,
      language: response.lang, guest_group: response.group, transport: response.transport,
      pickup_point: response.transport === 'shuttle' ? (response.group === 'groom' ? 1 : 2) : null,
      event_date: window.WEDDING_DATA.date,
    };
    // Retry the same UUID safely after an uncertain network response.
    await request('rpc/submit_guest_response', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_input: body }),
    });
  }
  async function saveWish(wish) {
    await request('wedding_wishes?on_conflict=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
      body: JSON.stringify({ id: wish.id, name: wish.name, message: wish.message, language: wish.lang }),
    });
    allWishesRequest = null;
  }
  const loadWishes = ({ offset = 0, limit = 50 } = {}) =>
    request(`wedding_wishes?select=id,name,message,created_at&order=created_at.desc,id.desc&limit=${limit}&offset=${offset}`);
  // Read every public wish in a stable keyset traversal. New wishes do not shift
  // positions of records already fetched; a later refresh picks them up.
  let allWishesRequest;
  async function fetchAllWishes() {
    const limit = 100;
    const all = [];
    let cursor = '';
    for (;;) {
      const page = await request(`wedding_wishes?select=id,name,message,created_at&order=created_at.desc,id.desc&limit=${limit}${cursor}`);
      if (!Array.isArray(page)) throw new Error('Invalid wish list');
      all.push(...page);
      if (page.length < limit) return all;
      const { id, created_at: at } = page.at(-1);
      if (!/^[a-f0-9-]{36}$/i.test(id) || !Number.isFinite(Date.parse(at))) throw new Error('Invalid wish cursor');
      const next = '&or=' + encodeURIComponent(`(created_at.lt.${at},and(created_at.eq.${at},id.lt.${id}))`);
      if (cursor === next) throw new Error('Wish cursor did not advance');
      cursor = next;
    }
  }
  function loadAllWishes() {
    if (!allWishesRequest) {
      const current = fetchAllWishes().finally(() => { if (allWishesRequest === current) allWishesRequest = null; });
      allWishesRequest = current;
    }
    return allWishesRequest;
  }
  const normalizeWishText = text => text.normalize('NFC').trim().replace(/\s+/g, ' ');
  const wishKey = wish => JSON.stringify([normalizeWishText(wish.name).toLowerCase(), normalizeWishText(wish.message)]);
  function uniqueWishes(wishes) {
    const pool = new Map();
    const ids = new Set();
    for (const wish of wishes) {
      if (!wish?.id || ids.has(wish.id) || typeof wish.name !== 'string' || typeof wish.message !== 'string') continue;
      ids.add(wish.id);
      const key = wishKey(wish);
      if (!pool.has(key)) pool.set(key, wish);
    }
    return [...pool.values()];
  }
  function shuffle(values) {
    const copy = [...values];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function makeWishCycle(saved = {}) {
    let pool = new Map();
    let seen = new Set(Array.isArray(saved.seen) ? saved.seen : []);
    let pending = Array.isArray(saved.pending) ? [...saved.pending] : [];
    let last = saved.last ?? null;
    return {
      update(wishes) {
        pool = new Map(uniqueWishes(wishes).map(wish => [wishKey(wish), wish]));
        pending = [...new Set(pending)].filter(key => pool.has(key) && !seen.has(key));
        const queued = new Set(pending);
        pending.push(...shuffle([...pool.keys()].filter(key => !queued.has(key) && !seen.has(key))));
      },
      refill() {
        if (pending.length || !pool.size) return;
        seen = new Set();
        pending = shuffle(pool.keys());
        if (pending.length > 1 && pending[0] === last) [pending[0], pending[1]] = [pending[1], pending[0]];
      },
      take() {
        if (!pending.length) return null;
        last = pending.shift(); seen.add(last); return pool.get(last);
      },
      snapshot() { return { pending: [...pending], seen: [...seen], last }; },
      get size() { return pool.size; },
      get left() { return pending.length; },
    };
  }
  const registerVisit = visitor => request('rpc/register_wedding_visit', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_visitor: visitor }),
  });
  window.WeddingStore = { configured, uuid, readDraft, writeDraft, saveResponse, saveWish, loadWishes, loadAllWishes, uniqueWishes, makeWishCycle, registerVisit };
})();
