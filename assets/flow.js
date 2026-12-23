// Hero backdrop: ink strands, a few of them vermilion, drifting down a slowly meandering current.
(() => {
  const canvas = document.querySelector('#flow');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointer = { x: -9999, y: -9999 };
  const reach = 150 * 150;
  let width = 0, height = 0, particles = [], tick = 0, frame = 0, last = 0, running = false;
  function spawn(particle, upstream) {
    particle.x = upstream ? -20 : Math.random() * width;
    particle.y = Math.random() * height;
    particle.age = 0;
    particle.life = 140 + Math.random() * 300;
    particle.speed = .6 + Math.random() * 1.3;
    particle.color = Math.random() < .16 ? '#d0300f' : 'hsl(218,12%,' + (10 + Math.random() * 30) + '%)';
    return particle;
  }
  function heading(x, y) {
    return Math.sin(x * .0021 + tick * .0011) * Math.cos(y * .0034 - tick * .0007) * .8
      + Math.sin((x * .6 + y) * .0017 + tick * .0005) * .35;
  }
  function step() {
    tick++;
    const edge = Math.max(64, height - window.scrollY);
    if (!still) {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = .07;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const particle of particles) {
      const angle = heading(particle.x, particle.y);
      let vx = Math.cos(angle) * particle.speed, vy = Math.sin(angle) * particle.speed;
      const dx = particle.x - pointer.x, dy = particle.y - pointer.y, distance = dx * dx + dy * dy;
      if (distance < reach) {
        const push = (1 - distance / reach) * 2.4 / (Math.sqrt(distance) + 1);
        vx += dx * push;
        vy += dy * push;
      }
      const x = particle.x + vx, y = particle.y + vy;
      ctx.globalAlpha = Math.max(0, Math.min(1, particle.age++ / 30, (particle.life - particle.age) / 60)) * (still ? .1 : .5);
      ctx.strokeStyle = particle.color;
      if (y < edge) {
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      particle.x = x;
      particle.y = y;
      if (particle.age > particle.life || x > width + 20 || y < -20 || y > height + 20) spawn(particle, Math.random() < .4);
    }
  }
  function resize() {
    if (canvas.clientWidth === width && canvas.clientHeight === height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    particles = Array.from({ length: Math.min(700, Math.round(width * height / 2400)) }, () => spawn({}));
    if (still) for (let i = 0; i < 260; i++) step();
  }
  function loop(now) {
    frame = requestAnimationFrame(loop);
    if (now - last < 15) return;
    last = now;
    step();
  }
  function toggle(on) {
    if (still || on === running) return;
    running = on;
    if (on) frame = requestAnimationFrame(loop);
    else cancelAnimationFrame(frame);
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(entries => toggle(entries[0].isIntersecting)).observe(canvas);
  window.addEventListener('pointermove', event => {
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
  });
  document.addEventListener('pointerleave', () => { pointer.x = pointer.y = -9999; });
})();
