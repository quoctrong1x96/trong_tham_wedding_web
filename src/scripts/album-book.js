(() => {
  const book = document.getElementById('album-book');
  const pages = window.WEDDING_BOOK;
  const stage = book.querySelector('.book-stage');
  const paper = book.querySelector('.book-paper');
  const image = book.querySelector('.book-image');
  const previous = book.querySelector('[data-book-prev]');
  const next = book.querySelector('[data-book-next]');
  const status = book.querySelector('.book-status');
  const thanks = book.querySelector('.book-thanks');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const last = pages.length - 1;
  const url = index => 'assets/images/album/book/' + pages[index];
  let current = 0;
  let turning = false;

  function render() {
    const copy = window.WEDDING_COPY[document.documentElement.lang];
    stage.toggleAttribute('data-cover', current === 0 || current === last);
    image.src = url(current);
    previous.disabled = current === 0;
    next.textContent = current === 0 ? copy.bookOpen : current === last ? copy.bookRestart : copy.bookNext;
    stage.setAttribute('aria-label', next.textContent);
    status.textContent = current === 0 ? copy.bookFront : current === last ? copy.bookBack : current + ' / ' + (last - 1);
    thanks.hidden = current !== last;
  }

  function half(index, side, className) {
    const face = document.createElement('span');
    face.className = className;
    face.style.backgroundImage = 'url("' + url(index) + '")';
    face.style.backgroundPosition = side + ' center';
    return face;
  }

  async function flipSpread(target) {
    const forward = target > current;
    const from = forward ? 'right' : 'left';
    const to = forward ? 'left' : 'right';
    const turn = document.createElement('span');
    turn.className = 'book-turn';
    turn.setAttribute('aria-hidden', 'true');
    const leaf = document.createElement('span');
    leaf.className = 'book-leaf book-' + from;
    leaf.append(half(current, from, 'book-face'), half(target, to, 'book-face book-reverse'));
    turn.append(half(current, to, 'book-half book-' + to), half(target, from, 'book-half book-' + from), leaf);
    paper.append(turn);
    const angle = forward ? -180 : 180;
    try {
      await leaf.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(' + angle + 'deg)' }],
        { duration: 570, easing: 'ease-in-out', fill: 'forwards' }).finished;
      current = target;
      render();
    } finally { turn.remove(); }
  }

  async function goTo(target) {
    if (turning || target < 0 || target > last || target === current) return;
    turning = true;
    try {
      const preload = new Image();
      preload.src = url(target);
      await preload.decode().catch(() => {});
      if (!reducedMotion.matches && current > 0 && current < last && target > 0 && target < last) {
        await flipSpread(target);
      } else {
        const direction = target > current ? -1 : 1;
        const edge = 'rotateY(' + (direction * 82) + 'deg)';
        const reverseEdge = 'rotateY(' + (-direction * 82) + 'deg)';
        if (!reducedMotion.matches) {
          await paper.animate([{ transform: 'none' }, { transform: edge }],
            { duration: 245, easing: 'ease-in', fill: 'forwards' }).finished.then(animation => animation.cancel());
        }
        current = target;
        render();
        if (!reducedMotion.matches) {
          await paper.animate([{ transform: reverseEdge }, { transform: 'none' }],
            { duration: 275, easing: 'ease-out' }).finished;
        }
      }
    } finally { turning = false; }
  }

  const advance = () => goTo(current === last ? 0 : current + 1);
  stage.addEventListener('click', advance);
  next.addEventListener('click', advance);
  previous.addEventListener('click', () => goTo(current - 1));
  book.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    goTo(current + (event.key === 'ArrowRight' ? 1 : -1));
  });
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
})();
