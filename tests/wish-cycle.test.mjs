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

const ready = () => new Promise(resolve => setImmediate(resolve));

test('guestbook opens newest-first and stops after the last spread', async () => {
  const rows = Array.from({ length: 7 }, (_, i) => ({ ...make(7 - i), created_at: `2026-12-13T${String(13 - i).padStart(2, '0')}:00:00Z` }));
  const { context, el, paths } = harness([...rows, { ...rows[0] }]);
  vm.runInContext(sources.details, context);
  await ready();
  assert.equal(paths[0].searchParams.get('order'), 'created_at.desc,id.desc');
  const names = () => el('wish-list').children.map(x => x.children[0].textContent);
  const cover = el('open-wish-book'), next = el('more-wishes'), previous = el('previous-wishes');
  assert.equal(cover.disabled, false);
  assert.equal(el('wish-list').hidden, true);
  assert.equal(el('wish-count').textContent, '7 lời chúc');
  cover.events.click();
  assert.equal(cover.hidden, true);
  assert.equal(el('wish-list').hidden, false);
  assert.equal(el('wish-count').textContent, 'Trang 1 / 4');
  assert.equal(previous.disabled, true);
  const first = names();
  next.events.click();
  const second = names();
  previous.events.click();
  assert.deepEqual(names(), first);
  next.events.click();
  assert.deepEqual(names(), second);
  next.events.click();
  const third = names();
  next.events.click();
  const fourth = names();
  assert.deepEqual([...first, ...second, ...third, ...fourth], rows.map(row => row.name));
  assert.equal(fourth.length, 1);
  assert.equal(el('wish-count').textContent, 'Trang 4 / 4');
  assert.equal(next.hidden, true);
  next.events.click();
  assert.deepEqual(names(), fourth);
});

test('a new wish appears on the first page after sending from an open guestbook', async () => {
  const rows = [make(3), make(2), make(1)];
  const { context, el, setWishes } = harness(rows);
  const form = el('wish-form');
  form.querySelector = () => el('submit');
  context.Event = class {};
  context.dispatchEvent = () => {};
  context.WeddingStore.uuid = () => make(4).id;
  context.WeddingStore.saveWish = async wish => setWishes([{ ...make(4), name: wish.name, message: wish.message }, ...rows]);
  vm.runInContext(sources.details, context);
  await ready();
  el('open-wish-book').events.click();
  el('more-wishes').events.click();
  assert.equal(el('wish-count').textContent, 'Trang 2 / 2');
  el('wish-name').value = 'Khách mới';
  el('wish-message').value = 'Chúc mừng hai bạn!';
  await form.events.submit({ preventDefault() {}, currentTarget: form });
  assert.equal(el('wish-count').textContent, 'Trang 1 / 2');
  assert.deepEqual(el('wish-list').children.map(x => x.children[0].textContent), ['Khách mới', 'Khách 3']);
});

test('letter still saves real form values and keeps the writing on failure', async () => {
  const { context, el, setWishes } = harness([]);
  const button = el('submit');
  const form = el('wish-form');
  form.querySelector = () => button;
  const name = el('wish-name'), message = el('wish-message');
  context.Event = class { constructor(type) { this.type = type; } };
  const emissions = [];
  context.dispatchEvent = event => emissions.push(event.type);
  context.WeddingStore.uuid = () => make(1).id;
  let sent, fail = true;
  context.WeddingStore.saveWish = async wish => {
    sent = wish;
    if (fail) throw Error('Connection lost');
    setWishes([{ ...make(1), name: wish.name, message: wish.message }]);
  };
  vm.runInContext(sources.details, context);
  await ready();
  assert.equal(el('open-wish-book').disabled, true);
  name.value = ' Khách ';
  message.value = 'Chúc mừng! 💕';
  message.events.input();
  assert.equal(el('wish-characters').textContent, message.value.length + ' / 1000');
  const event = { preventDefault() {}, currentTarget: form };
  await form.events.submit(event);
  assert.equal(message.value, 'Chúc mừng! 💕');
  assert.equal(emissions.length, 0);
  fail = false;
  await form.events.submit(event);
  assert.equal(sent.name, 'Khách');
  assert.equal(sent.message, 'Chúc mừng! 💕');
  assert.equal(message.value, '');
  assert.equal(el('wish-characters').textContent, '0 / 1000');
  assert.deepEqual(emissions, ['wedding-wish-saved']);
  assert.equal(el('open-wish-book').disabled, false);
  assert.equal(el('wish-count').textContent, '1 lời chúc');
  el('open-wish-book').events.click();
  assert.equal(el('more-wishes').hidden, true);
  assert.equal(el('wish-list').children[0].children[2].textContent, sent.message);
});
