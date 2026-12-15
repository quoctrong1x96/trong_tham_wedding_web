(() => {
  const selector = document.getElementById('memory-language');
  const copies = window.WEDDING_COPY;
  const url = new URL(window.location.href);
  const requested = url.searchParams.get('lang');
  const supported = lang => ['vi', 'en', 'zh-TW'].includes(lang);
  const previous = window.WeddingStore?.readDraft()?.lang;
  function render(lang) {
    selector.value = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-copy]').forEach(node => { node.textContent = copies[lang][node.dataset.copy]; });
    document.querySelectorAll('[data-memory-link]').forEach(link => {
      const target = new URL(link.href);
      target.searchParams.set('lang', lang);
      link.href = target.href;
    });
  }
  selector.addEventListener('change', () => {
    const lang = selector.value;
    if (!supported(lang)) return;
    url.searchParams.set('lang', lang);
    window.history.replaceState(null, '', url);
    render(lang);
  });
  render(supported(requested) ? requested : supported(previous) ? previous : 'vi');
})();
