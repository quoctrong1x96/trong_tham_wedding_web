import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = path => readFileSync(new URL('../src/' + path, import.meta.url), 'utf8');
const copies = read('scripts/wedding-copy.js');
const memories = read('scripts/memories.js');

test('public welcome page opens as a thank-you with direct album and wish links', () => {
  const home = read('pages/index.html');
  const details = read('pages/details.html');
  assert.match(home, /<h1[^>]*>Cảm ơn/);
  assert.match(home, /href="details.html\?lang=vi#album"/);
  assert.match(home, /href="details.html\?lang=vi#wish-form"/);
  assert.match(details, /id="album"/);
  assert.match(details, /<form id="wish-form"/);
  assert.doesNotMatch(home + details, /\/welcome\.js|id="(?:event-list|gift-dialog|guest-action|rsvp)"/);
});

test('changes all localized captions and preserves selected language on both links', () => {
  const selector = { addEventListener(_, fn) { this.change = fn; } };
  const copy = [...read('pages/index.html').matchAll(/data-copy="([^"]+)"/g)].map(([, key]) => ({ dataset: { copy: key } }));
  const links = ['album', 'wish-form'].map(hash => ({ href: 'https://example.test/weddings/details.html?lang=vi#' + hash }));
  const sandbox = {
    URL,
    document: { documentElement: {}, getElementById: () => selector, querySelectorAll: key => key === '[data-copy]' ? copy : links },
    location: { href: 'https://example.test/weddings/?step=4&lang=zh-TW' },
    history: { replaceState(...args) { this.url = args[2]; } },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(copies + '\n' + memories, sandbox);
  for (const lang of ['zh-TW', 'en', 'vi']) {
    selector.value = lang; selector.change();
    assert.equal(sandbox.document.documentElement.lang, lang);
    assert.equal(sandbox.history.url.searchParams.get('lang'), lang);
    for (const node of copy) assert.equal(node.textContent, sandbox.WEDDING_COPY[lang][node.dataset.copy]);
    for (const [i, link] of links.entries()) {
      const parsed = new URL(link.href);
      assert.equal(parsed.searchParams.get('lang'), lang);
      assert.equal(parsed.hash, ['#album', '#wish-form'][i]);
    }
  }
});
