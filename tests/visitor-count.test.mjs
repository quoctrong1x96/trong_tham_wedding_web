import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { webcrypto } from 'node:crypto';

export async function verifyVisitorCount() {
  const source = await readFile(new URL('../src/scripts/visitor-count.js', import.meta.url), 'utf8');
  const storage = new Map();
  async function load({ configured = true, hostname = 'wedding.example', protocol = 'https:', fail = false, blocked = false, total = 7 } = {}) {
    const calls = [], events = {};
    const badge = { append(...children) { this.children = children; } };
    let observer;
    const context = vm.createContext({
      Intl, crypto: webcrypto, AbortSignal,
      location: { hostname, protocol },
      localStorage: { getItem(key) { if (blocked) throw Error('Blocked'); return storage.get(key); }, setItem(key, value) { if (blocked) throw Error('Blocked'); storage.set(key, value); } },
      sessionStorage: { getItem: key => storage.get(`session:${key}`), setItem: (key, value) => storage.set(`session:${key}`, value) },
      document: { documentElement: { lang: 'vi' }, createElement: tag => tag === 'div' ? badge : { setAttribute() {} }, body: { append() {} }, addEventListener(type, handler) { events[type] = handler; } },
      MutationObserver: class { constructor(fn) { observer = fn; } observe() {} },
      addEventListener(type, handler) { events[type] = handler; },
      WeddingStore: { configured, uuid: () => webcrypto.randomUUID(), async registerVisit(visitor) { calls.push({ backend: 'supabase', visitor }); if (fail) throw Error('Offline'); return total; } },
      async fetch(url, options) { calls.push({ backend: 'node', url, visitor: JSON.parse(options.body).visitor }); return { ok: !fail, json: async () => ({ count: total }) }; },
    });
    context.window = context;
    vm.runInContext(source, context);
    await new Promise(resolve => setTimeout(resolve, 0));
    return { calls, badge, events, context, changeLanguage(lang) { context.document.documentElement.lang = lang; observer(); } };
  }
  const first = await load();
  assert.equal(first.badge.hidden, false);
  assert.equal(first.badge.children[1].textContent, '307 người truy cập');
  assert.match(first.badge.title, /300 lượt trước khi bật bộ đếm/);
  const zero = await load({ total: 0 });
  assert.equal(zero.badge.children[1].textContent, '300 người truy cập');
  const second = await load();
  assert.equal(second.calls[0].visitor, first.calls[0].visitor, 'same identity after navigation');
  second.changeLanguage('en'); assert.equal(second.badge.children[1].textContent, '307 visitors');
  second.changeLanguage('zh-TW'); assert.equal(second.badge.children[1].textContent, '307 位訪客');
  const offline = await load({ fail: true }); assert.equal(offline.badge.hidden, true, 'no invented number while offline');
  const invalid = await load({ total: '7' }); assert.equal(invalid.badge.hidden, true);
  const overflow = await load({ total: Number.MAX_SAFE_INTEGER });
  assert.equal(overflow.badge.hidden, true, 'do not show overflow when adding the historical baseline');
  const local = await load({ hostname: 'localhost', protocol: 'http:', total: 1 });
  assert.equal(local.calls[0].backend, 'node'); assert.equal(local.badge.children[1].textContent, '301 người truy cập');
  const nodeHosted = await load({ configured: false }); assert.equal(nodeHosted.calls[0].backend, 'node');
  const blocked = await load({ blocked: true }); const blockedAgain = await load({ blocked: true });
  assert.equal(blocked.calls[0].visitor, blockedAgain.calls[0].visitor, 'session fallback when local storage is blocked');
  const file = await load({ protocol: 'file:' }); assert.equal(file.calls.length, 0); assert.equal(file.badge.hidden, true);
  return 'PASS: visitor identity across pages, Node/Supabase routing, storage fallback, translations, real counts and offline states.';
}

if (typeof process !== 'undefined') {
  const { test } = await import('node:test');
  test('visitor badge uses real shared counts', verifyVisitorCount);
}
