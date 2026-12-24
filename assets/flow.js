// Hero backdrop: small ink-wash koi, some patched with vermilion, idling around the title.
(() => {
  const canvas = document.querySelector('#flow');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointer = { x: -9999, y: -9999 };
  const reach = 130;
  const INK = '26,29,36', RED = '208,48,15', PALE = '252,251,248';
  // Half-width of the body from head to tail root, as a share of its widest point.
  const girth = [.5, .76, .92, 1, .99, .93, .83, .7, .57, .44, .33, .27];
  const joints = girth.length;
  // Each kind: body wash, fin wash, and the colours its patches may take.
  const kinds = [
    { body: PALE, fin: INK, patches: [RED] },
    { body: INK, fin: INK, patches: [INK] },
    { body: PALE, fin: INK, patches: [RED, INK] },
    { body: INK, fin: INK, patches: [INK] },
    { body: RED, fin: RED, patches: [RED] },
  ];
  const pool = 20;
  let width = 0, height = 0, shoal = [], ripples = [], tick = 0, frame = 0, last = 0, running = false;
  const random = (from, to) => from + Math.random() * (to - from);
  const tint = (color, alpha) => 'rgba(' + color + ',' + alpha + ')';
  const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
  function spawn(_, index) {
    const depth = index / (pool - 1);
    // Mostly fry, a few mid-sized, one or two grown koi.
    const size = (17 + 75 * depth ** 2.3) * random(.92, 1.08);
    const angle = random(0, Math.PI * 2);
    const x = random(width * .36, width * .96), y = random(90, height - 80);
    const kind = kinds[index * 2 % kinds.length];
    return {
      size, base: size, angle, kind, show: 0, wanted: true,
      // Scrambles the order, so a smaller shoal still mixes large and small.
      rank: index * 7 % pool, speed: random(.32, .55) + depth * .18, boost: 0,
      seed: random(0, 1000), phase: random(0, 6), alpha: .64 + depth * .2,
      spine: Array.from({ length: joints }, (_, i) => ({ x: x - Math.cos(angle) * size * i / (joints - 1), y: y - Math.sin(angle) * size * i / (joints - 1) })),
      patches: [.14, .4, .68].map((at, i) => ({ at: at + random(-.06, .06), side: random(-.5, .5), radius: random(.1, .17), color: kind.patches[i % kind.patches.length] })),
    };
  }
  function swim(koi, edge) {
    const head = koi.spine[0];
    let steer = (Math.sin(tick * .006 + koi.seed) + Math.sin(tick * .0137 + koi.seed * 2.3)) * .0065;
    // The smallest follow the hero as it folds into the header, so the bar keeps some life.
    const floor = koi.size < 40 ? edge : height;
    const margin = Math.min(70, floor * .3);
    if (head.x < width * (width < 760 ? .1 : .34) || head.x > width - 30 || head.y < margin || head.y > floor - margin) {
      const home = Math.atan2(floor * .5 - head.y, width * .68 - head.x);
      steer += Math.max(-.022, Math.min(.022, turn(koi.angle, home) * .03));
    }
    for (const other of shoal) {
      if (other === koi || !other.show) continue;
      const dx = head.x - other.spine[4].x, dy = head.y - other.spine[4].y, room = (koi.size + other.size) * .6;
      if (dx * dx + dy * dy < room * room) steer += Math.sign(turn(koi.angle, Math.atan2(dy, dx))) * .009;
    }
    const dx = head.x - pointer.x, dy = head.y - pointer.y;
    if (dx * dx + dy * dy < reach * reach) {
      steer += Math.max(-.06, Math.min(.06, turn(koi.angle, Math.atan2(dy, dx)) * .08));
      koi.boost = Math.min(1.5, koi.boost + .09);
    }
    koi.boost *= .97;
    koi.angle += steer;
    const speed = koi.speed * (1 + .35 * Math.sin(tick * .011 + koi.seed)) + koi.boost;
    koi.phase += .035 + speed * .075;
    head.x += Math.cos(koi.angle) * speed;
    head.y += Math.sin(koi.angle) * speed;
    const gap = koi.size / (joints - 1);
    for (let i = 1; i < joints; i++) {
      const lead = koi.spine[i - 1], joint = koi.spine[i];
      const angle = Math.atan2(joint.y - lead.y, joint.x - lead.x);
      joint.x = lead.x + Math.cos(angle) * gap;
      joint.y = lead.y + Math.sin(angle) * gap;
    }
  }
  // The spine as drawn: the towed joints plus a wave that grows towards the tail.
  function pose(koi) {
    const points = koi.spine.map((joint, i) => {
      const lead = koi.spine[Math.max(0, i - 1)], next = koi.spine[Math.min(joints - 1, i + 1)];
      const back = Math.atan2(next.y - lead.y, next.x - lead.x), t = i / (joints - 1);
      const sway = Math.sin(koi.phase - t * 3.4) * koi.size * (.008 + .062 * t * t);
      return { x: joint.x - Math.sin(back) * sway, y: joint.y + Math.cos(back) * sway };
    });
    points.forEach((point, i) => {
      const lead = points[Math.max(0, i - 1)], next = points[Math.min(joints - 1, i + 1)];
      point.back = Math.atan2(next.y - lead.y, next.x - lead.x);
    });
    return points;
  }
  const beside = (point, offset) => [point.x - Math.sin(point.back) * offset, point.y + Math.cos(point.back) * offset];
  const from = (point, angle, length) => [point.x + Math.cos(angle) * length, point.y + Math.sin(angle) * length];
  function trace(points, half) {
    const head = points[0], outline = [from(head, head.back + Math.PI, half * .55)];
    for (let i = 0; i < joints; i++) outline.push(beside(points[i], girth[i] * half));
    for (let i = joints - 1; i >= 0; i--) outline.push(beside(points[i], -girth[i] * half));
    ctx.beginPath();
    outline.forEach(([x, y], i) => {
      const [nx, ny] = outline[(i + 1) % outline.length];
      if (!i) {
        const [px, py] = outline[outline.length - 1];
        ctx.moveTo((px + x) / 2, (py + y) / 2);
      }
      ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    });
    ctx.closePath();
  }
  // One brush-pressed fin: dense near the root, dissolving at the rim, with a few dry-brush rays.
  function fin(root, angle, side, length, spread, color, strength) {
    const wash = ctx.createRadialGradient(root.x, root.y, 0, root.x, root.y, length);
    wash.addColorStop(0, tint(color, .3 * strength));
    wash.addColorStop(.2, tint(color, .42 * strength));
    wash.addColorStop(.55, tint(color, .22 * strength));
    wash.addColorStop(1, tint(color, .03 * strength));
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.moveTo(root.x, root.y);
    ctx.quadraticCurveTo(...from(root, angle + side * spread, length * .72), ...from(root, angle + side * spread * .45, length));
    ctx.quadraticCurveTo(...from(root, angle - side * spread * .1, length * .86), ...from(root, angle - side * spread * .5, length * .5));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = tint(color, .3 * strength);
    ctx.lineWidth = .5;
    ctx.beginPath();
    for (const [share, extent] of [[.42, .88], [.18, .8], [-.08, .66]]) {
      ctx.moveTo(root.x, root.y);
      ctx.quadraticCurveTo(...from(root, angle + side * spread * share * 1.4, length * .5), ...from(root, angle + side * spread * share, length * extent));
    }
    ctx.stroke();
  }
  function paint(koi) {
    const points = pose(koi), { size, kind } = koi, half = size * .125;
    const tail = points[joints - 1], flick = Math.sin(koi.phase - 4.3) * .34;
    ctx.globalAlpha = koi.alpha * koi.show;
    for (const side of [1, -1]) {
      const paddle = Math.sin(koi.phase * .5 + side * .5) * .16;
      const [x, y] = beside(points[3], side * half * .8), [px, py] = beside(points[6], side * half * .66);
      fin({ x, y }, points[3].back + side * (.86 + paddle), side, size * .32, .72, kind.fin, .95);
      fin({ x: px, y: py }, points[6].back + side * (.6 - paddle), side, size * .18, .6, kind.fin, .8);
      fin(points[joints - 2], tail.back + flick + side * .2, side, size * (.55 + side * .03), .56, kind.fin, 1.15);
    }
    // Ink bleeding into the paper, then the body itself.
    trace(points, half * 1.3);
    ctx.fillStyle = tint(kind.body === PALE ? INK : kind.body, .07);
    ctx.fill();
    trace(points, half);
    const shade = ctx.createLinearGradient(points[0].x, points[0].y, tail.x, tail.y);
    const wash = { [PALE]: [.96, .92, .7], [INK]: [.94, .7, .52], [RED]: [1, .88, .7] }[kind.body];
    wash.forEach((alpha, i) => shade.addColorStop(i / 2, tint(kind.body, alpha)));
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (const patch of koi.patches) {
      const point = points[Math.round(patch.at * (joints - 1))], radius = patch.radius * size;
      const [x, y] = beside(point, patch.side * half);
      const blot = ctx.createRadialGradient(x, y, 0, x, y, radius);
      blot.addColorStop(0, tint(patch.color, .92));
      blot.addColorStop(.62, tint(patch.color, .78));
      blot.addColorStop(1, tint(patch.color, 0));
      ctx.fillStyle = blot;
      ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    ctx.restore();
    ctx.strokeStyle = tint(kind.body === RED ? RED : INK, .5);
    ctx.lineWidth = Math.max(.5, size * .011);
    ctx.stroke();
    // Dorsal fin: a single stroke along the back.
    ctx.strokeStyle = tint(INK, kind.body === INK ? .75 : .42);
    ctx.lineWidth = size * .026;
    ctx.beginPath();
    ctx.moveTo(points[4].x, points[4].y);
    ctx.quadraticCurveTo(points[6].x, points[6].y, points[8].x, points[8].y);
    ctx.stroke();
    ctx.fillStyle = tint(INK, .9);
    for (const side of [1, -1]) {
      const [x, y] = beside(points[1], side * half * .56);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(.6, size * .016), 0, 7);
      ctx.fill();
    }
  }
  function ripple(edge) {
    if (Math.random() < .005 && ripples.length < 3) {
      const koi = shoal[Math.floor(Math.random() * shoal.length)], { x, y } = koi.spine[0];
      if (koi.wanted && y < edge) ripples.push({ x, y, age: 0 });
    }
    ripples = ripples.filter(ring => ring.age++ < 170);
  }
  function draw() {
    const edge = Math.max(64, height - window.scrollY);
    ctx.clearRect(0, 0, width, height);
    ctx.lineWidth = .8;
    ctx.strokeStyle = tint(INK, 1);
    for (const ring of ripples) {
      for (const lag of [0, 34]) {
        const age = ring.age - lag;
        if (age <= 0) continue;
        ctx.globalAlpha = .17 * Math.max(0, 1 - age / 136);
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, age * .34, 0, 7);
        ctx.stroke();
      }
    }
    for (const koi of shoal) if (koi.show && koi.spine[0].y < edge + koi.size * 1.5) paint(koi);
  }
  function step() {
    tick++;
    const edge = Math.max(64, height - window.scrollY);
    for (const koi of shoal) {
      koi.show = Math.max(0, Math.min(1, koi.show + (koi.wanted ? .02 : -.02)));
      if (koi.show) swim(koi, edge);
    }
    ripple(edge);
    draw();
  }
  // Carries the same koi along as the water changes shape; dealing a new shoal would make them jump.
  function reshape(x, y) {
    const scale = width * x < 760 ? .58 : 1;
    for (const koi of shoal) {
      const { x: headX, y: headY } = koi.spine[0], grow = koi.base * scale / koi.size;
      for (const joint of koi.spine) {
        joint.x = headX * x + (joint.x - headX) * grow;
        joint.y = headY * y + (joint.y - headY) * grow;
      }
      koi.size *= grow;
    }
    for (const ring of ripples) {
      ring.x *= x;
      ring.y *= y;
    }
  }
  function resize() {
    const nextWidth = canvas.clientWidth, nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight || (nextWidth === width && nextHeight === height)) return;
    const fresh = !shoal.length;
    if (fresh) {
      width = nextWidth;
      height = nextHeight;
      shoal = Array.from({ length: pool }, spawn);
    }
    reshape(nextWidth / width, nextHeight / height);
    width = nextWidth;
    height = nextHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = 'round';
    // A narrower pond shows fewer koi; they fade in and out rather than pop.
    const total = Math.max(8, Math.min(pool, Math.round(width * height / 68000)));
    for (const koi of shoal) {
      koi.wanted = koi.rank < total;
      if (fresh || still) koi.show = koi.wanted ? 1 : 0;
    }
    if (fresh && still) for (let i = 0; i < 240; i++) step();
    else draw();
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
