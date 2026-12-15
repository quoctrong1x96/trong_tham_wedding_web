import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../src/scripts/', import.meta.url);
const sources = Object.fromEntries(await Promise.all(['wedding-store', 'wedding-copy', 'details'].map(async k => [k, await readFile(new URL(k + '.js', root), 'utf8')])));
const date = '2026-12-13T10:00:00+00:00';
const make = i => ({ id: '01234567-2345-4567-8567-' + String(i).padStart(12, '0'), name: 'Khách ' + i, message: 'Chúc mừng!', created_at: date });

function harness(initial) {
  const nodes = new Map(), paths = [];
  let wishes = initial, seed = 12;
  class El {
    constructor() { this.children = []; this.events = {}; }
    addEventListener(name, fn) { this.events[name] = fn; }
    setAttribute() {}
    append(...items) { this.children.push(...items); }
    replaceChildren(...items) { this.children = items; }
    focus() {}
  }
  const el = name => { if (!nodes.has(name)) nodes.set(name, new El()); return nodes.get(name); };
  const context = vm.createContext({
    URL, URLSearchParams, Intl, AbortSignal, Math: Object.assign(Object.create(Math), { random: () => (seed = (seed * 48271) % 2147483647) / 2147483647 }),
    location: { search: '' }, WEDDING_CONFIG: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'sb_publishable_test' },
    WEDDING_DATA: { date: '2026-12-13', brideDate: '2026-12-06' }, WEDDING_ALBUM: [],
    document: { documentElement: {}, createElement: () => new El(), getElementById: el, querySelectorAll: () => [] },
    fetch: async url => {
      const parsed = new URL(url);
      paths.push(parsed);
      const cursor = parsed.searchParams.get('or');
      const start = cursor ? wishes.findIndex(w => cursor.endsWith('id.lt.' + w.id + '))')) + 1 : 0;
      assert.ok(!cursor || start > 0, 'keyset cursor references a known record');
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(wishes.slice(start, start + 100)) };
    },
  });
  context.window = context;
  for (const k of ['wedding-store', 'wedding-copy']) vm.runInContext(sources[k], context);
  return { context, paths, el, setWishes: rows => { wishes = rows; } };
}
const takeAll = cycle => { const taken = []; while (cycle.left) taken.push(cycle.take().id); return taken; };

test('shuffle bag runs complete rounds, skips duplicates, resumes and incorporates new wishes', () => {
  const { context } = harness([]);
  const rows = Array.from({ length: 19 }, (_, i) => make(i + 1));
  let cycle = context.WeddingStore.makeWishCycle();
  cycle.update([...rows, rows[0], { ...rows[1], id: make(99).id, name: '  KHÁCH 2  ' }]);
  const first = cycle.take().id;
  cycle = context.WeddingStore.makeWishCycle(cycle.snapshot());
  const newWish = make(20);
  cycle.update([...rows, newWish]);
  const round = [first, ...takeAll(cycle)];
  assert.equal(new Set(round).size, 20);
  assert.equal(round.length, 20);
  assert.notDeepEqual(round, [...rows, newWish].map(row => row.id));
  cycle.refill();
  const second = takeAll(cycle);
  assert.equal(second.length, 20);
  assert.deepEqual([...second].sort(), [...round].sort());
  assert.notEqual(second[0], round.at(-1));
});

test('fetches beyond the old limits without offset or skipped rows', async () => {
  const rows = Array.from({ length: 103 }, (_, i) => make(200 - i));
  const { context, paths } = harness(rows);
  assert.equal((await context.WeddingStore.loadAllWishes()).length, 103);
  assert.equal(paths.length, 2);
  assert.equal(paths[1].searchParams.get('offset'), null);
  assert.ok(paths[1].searchParams.get('or').includes(date));
});

test('guestbook covers two pages then starts a new round without appending old entries', async () => {
  const rows = Array.from({ length: 8 }, (_, i) => make(i));
  const { context, el } = harness(rows);
  vm.runInContext(sources.details, context);
  await new Promise(resolve => setImmediate(resolve));
  const names = () => el('wish-list').children.map(x => x.children[0].textContent);
  const more = el('more-wishes');
  assert.equal(names().length, 6);
  more.events.click();
  const firstRound = names();
  assert.equal(new Set(firstRound).size, 8);
  assert.equal(more.textContent, 'Xáo lại lời chúc');
  more.events.click();
  assert.equal(names().length, 6);
  assert.notEqual(names()[0], firstRound.at(-1));
});
