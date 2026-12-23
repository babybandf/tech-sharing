// Collapses the hero into the header bar as the page scrolls, and unfolds it on the way back.
(() => {
  const intro = document.querySelector('.intro');
  if (!intro) return;
  const header = document.querySelector('.site-header');
  const name = header.querySelector('.brand-name');
  const title = intro.querySelector('.title');
  const heading = title.querySelector('h1');
  const flow = intro.querySelector('.flow');
  const fading = [...intro.children].filter(node => node !== title && node !== flow);
  const narrow = matchMedia('(max-width:760px)');
  const mix = (from, to, amount) => from + (to - from) * amount;
  const clamp = value => Math.min(1, Math.max(0, value));
  let bar, bottom, distance, from, to, tops, queued = false;
  function measure() {
    const size = parseFloat(getComputedStyle(title).fontSize);
    const small = narrow.matches ? 21 : 24;
    const label = name.getBoundingClientRect();
    bar = header.offsetHeight;
    bottom = intro.offsetTop + intro.offsetHeight;
    tops = fading.map(node => intro.offsetTop + node.offsetTop);
    // Docks just as the copy below reaches the bar, so the two never overlap.
    distance = Math.max(120, intro.offsetTop + intro.querySelector('.intro-copy').offsetTop - bar - 16);
    from = { x: intro.getBoundingClientRect().left, y: intro.offsetTop + title.offsetTop, scale: 1 };
    to = { x: narrow.matches ? label.left : label.right + 33, y: (bar - small * 1.1) / 2, scale: small / size };
    flow.style.height = bottom + 'px';
    update();
  }
  function update() {
    queued = false;
    const y = Math.max(0, window.scrollY);
    const amount = clamp(y / distance);
    heading.style.translate = mix(from.x, to.x, amount) + 'px ' + mix(from.y, to.y, amount) + 'px';
    heading.style.scale = mix(from.scale, to.scale, amount);
    header.style.setProperty('--dock', amount);
    fading.forEach((node, index) => {
      node.style.opacity = clamp((tops[index] - y - bar) / Math.min(100, tops[index] - bar));
    });
    flow.style.clipPath = 'inset(0 0 ' + Math.min(y, bottom - bar) + 'px)';
    document.body.classList.toggle('is-docked', y >= bottom - bar - 1);
  }
  document.body.classList.add('has-hero');
  window.addEventListener('scroll', () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  }, { passive: true });
  window.addEventListener('resize', measure);
  new ResizeObserver(measure).observe(intro);
  measure();
})();
