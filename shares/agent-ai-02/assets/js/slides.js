/* ===== 逐页交互 ===== */
(() => {
  const H = window.SLIDE_HOOKS = {};
  const D = window.DATA;
  const raf = (fn) => { let on = true; const loop = (t) => { if (!on) return; fn(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); return () => { on = false; }; };
  const stops = {};
  const stop = (k) => { if (stops[k]) { stops[k](); stops[k] = null; } };

  /* ---------- 信号线（封面 / 终场） ---------- */
  function signal(canvas, yc = 800, amp = 1) {
    const g = canvas.getContext('2d');
    return raf((ms) => {
      const t = ms / 1000; g.clearRect(0, 0, 1920, 1080);
      const wave = (u, k, li) => Math.sin(Math.PI * u) ** 2 * amp * (Math.sin(u * 14 * k + t * (0.6 + li * 0.25)) * 26 + Math.sin(u * 37 * k - t * 1.1) * 9 + Math.sin(u * 5 + t * 0.3) * 18);
      [[0.9, 1.0, '#69E2D4', 2.2], [0.5, 1.7, '#8BBDFC', 1.2], [0.25, 2.6, '#69E2D4', 1]].forEach(([a, k, c, w], li) => {
        g.beginPath();
        for (let x = 0; x <= 1920; x += 6) { const y = yc + wave(x / 1920, k, li); x ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.strokeStyle = c; g.globalAlpha = a * 0.55; g.lineWidth = w; g.shadowColor = c; g.shadowBlur = 16; g.stroke();
      });
      g.globalAlpha = 1; g.shadowBlur = 0;
      const px = ((t * 160) % 2200) - 140, py = yc + wave(px / 1920, 1, 0);
      const gr = g.createRadialGradient(px, py, 0, px, py, 60); gr.addColorStop(0, '#69E2D4aa'); gr.addColorStop(1, '#69E2D400');
      g.fillStyle = gr; g.fillRect(px - 60, py - 60, 120, 120);
    });
  }
  H.s00 = { enter(s) { stop('sig'); stops.sig = signal(s.querySelector('.sig'), 820, 1); }, leave() { stop('sig'); } };
  H.s24 = { enter(s) { stop('sig'); stops.sig = signal(s.querySelector('.sig'), 760, 0.7); }, leave() { stop('sig'); } };

  /* ---------- 02 散落的光点 ---------- */
  H.s02 = {
    enter(s) {
      const c = s.querySelector('.dots'), g = c.getContext('2d');
      const P = Array.from({ length: 46 }, (_, i) => ({ x: 980 + Math.random() * 860, y: 120 + Math.random() * 840, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25, r: 2 + Math.random() * 2.5 }));
      stop('dots');
      stops.dots = raf(() => {
        const k = Number(s.dataset.step || 0);
        g.clearRect(0, 0, 1920, 1080);
        P.forEach(p => { p.x += p.vx; p.y += p.vy; if (p.x < 960 || p.x > 1860) p.vx *= -1; if (p.y < 100 || p.y > 980) p.vy *= -1; });
        if (k >= 2) {
          g.strokeStyle = 'rgba(105,226,212,.22)'; g.lineWidth = 1;
          for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y); if (d < 120 && (i + j) % 3 === 0) { g.globalAlpha = 1 - d / 120; g.beginPath(); g.moveTo(P[i].x, P[i].y); g.lineTo(P[j].x, P[j].y); g.stroke(); } }
          g.globalAlpha = 1;
        }
        P.forEach(p => { g.fillStyle = '#69E2D4'; g.globalAlpha = .55; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); g.globalAlpha = .08; g.beginPath(); g.arc(p.x, p.y, p.r * 6, 0, 7); g.fill(); });
        g.globalAlpha = 1;
      });
    },
    leave() { stop('dots'); },
  };

  /* ---------- 03 语言与工具一直在变 ---------- */
  let cycT = null;
  H.s03 = {
    step(s, k) {
      clearInterval(cycT);
      const el = s.querySelector('.cyc'); const list = ['C', 'C++', 'Python', 'SystemVerilog', 'CUDA', 'Rust', 'Copilot', '通义灵码', 'OpenCode', '……'];
      let i = 0; el.textContent = list[0];
      if (k >= 2) cycT = setInterval(() => { i = (i + 1) % list.length; el.textContent = list[i]; el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); }, 650);
    },
    leave() { clearInterval(cycT); },
  };

  /* ---------- 09 Intra mismatch 演示：两个 4×4 块 + 上/左 edge reference pixel（示意数值）：edge 一致，pred pixel 不同 ---------- */
  H.s08 = {
    enter(s) {
      const ref = [[118, 120, 124, 126], [116, 118, 122, 124], [112, 116, 120, 122], [110, 114, 118, 120]];
      const act = [[118, 120, 124, 126], [116, 118, 122, 124], [112, 117, 122, 122], [110, 114, 120, 120]];
      const etR = [120, 122, 126, 128], elR = [116, 114, 112, 110];
      const etA = etR.slice(), elA = elR.slice();
      const P = 62, O = 70;
      const grp = (name, lab, blk, et, el, cmp, ecmpT, ecmpL, isAct) => {
        let h = `<div class="grp it2" style="--gt:.5s"><div class="gbox">`;
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
          const bad = isAct && blk[r][c] !== cmp[r][c];
          h += `<i class="cell${bad ? ' bad' : ''}" style="left:${O + c * P}px;top:${O + r * P}px;--bt:2s">${blk[r][c]}</i>`;
        }
        for (let c = 0; c < 4; c++) { const bad = isAct && et[c] !== ecmpT[c]; h += `<i class="cell edge${bad ? ' bad' : ' same'}" style="left:${O + c * P}px;top:0;--et:4.5s;--bt:7s">${et[c]}</i>`; }
        for (let r = 0; r < 4; r++) { const bad = isAct && el[r] !== ecmpL[r]; h += `<i class="cell edge${bad ? ' bad' : ' same'}" style="left:0;top:${O + r * P}px;--et:4.5s;--bt:7s">${el[r]}</i>`; }
        return h + `</div><div class="glab">${lab}</div></div>`;
      };
      s.querySelector('#intra08').innerHTML =
        grp('ref', '期望 · 4×4 pred', ref, etR, elR, ref, etR, elR, false) +
        '<div class="neq it2" style="--gt:1s">≠</div>' +
        grp('act', '实际 · 4×4 pred', act, etA, elA, ref, etR, elR, true) +
        '<div class="elg it2" style="--gt:4.5s"><i></i>蓝色：edge reference pixel（上边、左边），两边一致</div>' +
        '<div class="demon mono it2" style="--gt:.2s">示意数值，非真实数据</div>';
    },
  };

  /* ---------- 11 倒计时 ---------- */
  let cdT = null;
  H.s11 = {
    step(s, k) {
      clearInterval(cdT); const el = s.querySelector('.cd'); if (!el) return;
      if (k === 0) { let n = 10; el.textContent = n; cdT = setInterval(() => { n = Math.max(0, n - 1); el.textContent = n; if (!n) clearInterval(cdT); }, 1000); }
    },
    leave() { clearInterval(cdT); },
  };

  /* ---------- 16 模型气泡图 ---------- */
  H.s16 = {
    enter(s) {
      const W = 1300, Hh = 600, L = 110, B = 70, T = 20, R = 260;
      const lx = (v) => L + (Math.log10(v) - Math.log10(0.8)) / (Math.log10(16) - Math.log10(0.8)) * (W - L - R);
      const ly = (v) => Hh - B - (v - 12) / (38 - 12) * (Hh - B - T);
      let svg = `<svg viewBox="0 0 ${W} ${Hh}">`;
      [1, 2, 4, 8, 16].forEach(v => { svg += `<line class="gl" x1="${lx(v)}" y1="${T}" x2="${lx(v)}" y2="${Hh - B}"/><text class="tk" x="${lx(v)}" y="${Hh - B + 30}" text-anchor="middle">¥${v}</text>`; });
      [15, 20, 25, 30, 35].forEach(v => { svg += `<line class="gl" x1="${L}" y1="${ly(v)}" x2="${W - R}" y2="${ly(v)}"/><text class="tk" x="${L - 16}" y="${ly(v) + 6}" text-anchor="end">${v}%</text>`; });
      svg += `<text class="axl" x="${(L + W - R) / 2}" y="${Hh - 6}" text-anchor="middle">单任务估算费用（对数刻度）→</text>`;
      svg += `<text class="axl" transform="translate(26 ${(T + Hh - B) / 2}) rotate(-90)" text-anchor="middle">编码评测得分（通过率）→</text>`;
      D.models.forEach((m, i) => {
        const x = lx(m.cost), y = ly(m.score), r = 10 + Math.sqrt(m.speed) * 2.2;
        const tx = m.flip ? x - r - 10 : x + r + 10, an = m.flip ? 'end' : 'start';
        svg += `<g class="bb ${m.ref ? 'ref' : ''}" style="--d:${0.25 + i * 0.18}s"><circle cx="${x}" cy="${y}" r="${r}"/><text class="nm" text-anchor="${an}" x="${tx}" y="${y - 4 + (m.dy || 0)}">${m.name}</text><text class="vv" text-anchor="${an}" x="${tx}" y="${y + 20 + (m.dy || 0)}">¥${m.cost.toFixed(2)}/任务 · 得分 ${m.score}%</text></g>`;
      });
      svg += '</svg>';
      s.querySelector('#bubbles').innerHTML = svg + '<div class="range"><span class="mono dim">同一个假设任务</span><b>¥1.26 → ¥10.68</b><span class="dim">相差约 8 倍，能力却未必更强</span></div>';
      s.querySelector('.mnote').textContent = D.modelNote;
    },
  };

  /* ---------- 20 成本曲线 ---------- */
  H.s20 = {
    enter(s) {
      const W = 1500, Hh = 560, L = 120, R = 60, T = 30, B = 70;
      const xs = [L + 40, L + 40 + (W - L - R - 80) * (23 / 45), W - R - 40];
      const ly = (v) => T + (Math.log10(60) - Math.log10(v)) / (Math.log10(60) - Math.log10(0.03)) * (Hh - T - B);
      let svg = `<svg viewBox="0 0 ${W} ${Hh}">`;
      [30, 10, 1, 0.1, 0.03].forEach(v => { svg += `<line class="gl" x1="${L}" y1="${ly(v)}" x2="${W - R}" y2="${ly(v)}"/><text class="tk" x="${L - 16}" y="${ly(v) + 6}" text-anchor="end">$${v}</text>`; });
      const p = D.cost.map((c, i) => [xs[i], ly(c.v)]);
      svg += `<path class="seg1" d="M${p[0][0]} ${p[0][1]} L${p[1][0]} ${p[1][1]}"/>`;
      // 总用量：示意曲线（用自己的刻度，不对应左侧美元轴），起点在左下，终点在右上，与价格线交叉
      const U0 = [xs[0], Hh - B - 50], U1 = [xs[2] - 30, T + 40], C1 = [xs[0] + 560, Hh - B - 70], C2 = [xs[2] - 520, T + 120];
      const bez = (t) => { const m = 1 - t; return [0, 1].map(k => m * m * m * U0[k] + 3 * m * m * t * C1[k] + 3 * m * t * t * C2[k] + t * t * t * U1[k]); };
      svg += `<path class="usep" pathLength="1" d="M${U0[0]} ${U0[1]} C${C1[0]} ${C1[1]} ${C2[0]} ${C2[1]} ${U1[0]} ${U1[1]}"/>`;
      // 求两线交点
      let cross = null;
      const priceY = (x) => p[0][1] + (p[1][1] - p[0][1]) * (x - p[0][0]) / (p[1][0] - p[0][0]);
      let prev = null;
      for (let i = 0; i <= 400; i++) { const t = i / 400, q = bez(t), d = q[1] - priceY(q[0]); if (q[0] > p[0][0] && q[0] < p[1][0]) { if (prev !== null && prev * d <= 0) { cross = { x: q[0], y: q[1], t }; break; } prev = d; } }
      if (cross) svg += `<g class="xmark" style="--d:${(1.2 + 2.4 * cross.t).toFixed(2)}s"><circle class="xr" cx="${cross.x}" cy="${cross.y}" r="14"/><circle class="xr2" cx="${cross.x}" cy="${cross.y}" r="14"/></g>`;
      D.cost.forEach((c, i) => {
        svg += `<g class="pt${i === 2 ? ' alt' : ''}" style="--d:${0.3 + i * 0.9}s"><circle cx="${p[i][0]}" cy="${p[i][1]}" r="10"/><text class="v" x="${p[i][0]}" y="${p[i][1] - 26}" text-anchor="middle">$${c.v}</text><text class="t" x="${p[i][0]}" y="${Hh - B + 34}" text-anchor="middle">${c.t}</text><text class="w" x="${p[i][0]}" y="${Hh - B + 58}" text-anchor="middle">${c.who} · ${c.src}</text></g>`;
      });
      svg += `<text class="alt" x="${p[2][0]}" y="${p[2][1] + 46}" text-anchor="middle">另一口径 · 仅作参考</text>`;
      svg += `<text class="mult" x="${(p[0][0] + p[1][0]) / 2 - 150}" y="${(p[0][1] + p[1][1]) / 2 - 36}">单价 ↓ 约 214 倍</text>`;
      svg += `<text class="usel" x="${U1[0] - 20}" y="${U1[1] - 18}" text-anchor="end">总用量 ↑</text>`;
      svg += `<text class="usen" x="${L}" y="${Hh + 36}" text-anchor="start">总用量曲线为示意：用自己的刻度，与左轴无关，交叉点没有数值含义</text>`;
      svg += '</svg>';
      s.querySelector('#costchart').innerHTML = svg + `<div class="unit mono">达到 GPT-4 水平的最低价格 · 美元 / 百万 token（对数刻度）</div><div class="cnote">${D.costNote}</div>`;
      const mx = Math.max(...D.usage.map(u => u.v));
      s.querySelector('#ucard').innerHTML = `<span class="mono t">真实的一例 · Google 模型 API 每分钟处理的 token</span><div class="ub">${D.usage.map(u => `<div><em>${u.lab}</em><i style="--h:${Math.round(u.v / mx * 64)}px"></i><span>${u.t}</span></div>`).join('')}</div><small>一年增长 4 倍以上 · 仅为一家公司的数据，出自其 CEO 财报致辞</small>`;
      s.querySelector('.cfoot').innerHTML = '单价在降，总量在涨：<em>账单不会自己变小。</em>';
    },
  };

  /* ---------- 23 手电筒 ---------- */
  H.s23 = {
    enter(s) {
      const c = s.querySelector('.torch'), g = c.getContext('2d');
      const beams = [{ x: 960, y: 1250, r: 40, sx: 960, sy: 1250 }];
      const spots = [[420, 330, -200, -100], [1500, 300, 2150, -100], [300, 800, -250, 1100], [1620, 820, 2200, 1200], [760, 230, 600, -200], [1200, 880, 1300, 1300], [1100, 380, 1400, -200], [560, 620, -200, 600]];
      spots.forEach(([x, y, sx, sy]) => beams.push({ x: sx, y: sy, r: 60, tx: x, ty: y, sx, sy }));
      const field = []; for (let i = 0; i < 140; i++) field.push([Math.random() * 1920, 120 + Math.random() * 860, Math.random() * 2 + 1]);
      stop('torch');
      stops.torch = raf((ms) => {
        const t = ms / 1000, k = Number(s.dataset.step || 0);
        g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, 1920, 1080);
        field.forEach(([x, y, r]) => { g.fillStyle = '#8BBDFC'; g.globalAlpha = .55; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(3,7,12,0.975)'; g.fillRect(0, 0, 1920, 1080);
        beams.forEach((b, i) => {
          const on = i === 0 ? k >= 1 : k >= 2;
          const tx = i === 0 ? 960 : (on ? b.tx : b.sx), ty = i === 0 ? (on ? 620 : 1250) : (on ? b.ty : b.sy);
          const tr = k >= 2 ? (i === 0 ? 330 : 300) : (i === 0 ? (on ? 190 : 40) : 150);
          b.x += (tx - b.x) * .03; b.y += (ty - b.y) * .03; b.r += (tr - b.r) * .025;
          const x = b.x + Math.sin(t * .8 + i) * 8, y = b.y + Math.cos(t * .7 + i * 1.3) * 6;
          g.globalCompositeOperation = 'destination-out';
          const gr = g.createRadialGradient(x, y, b.r * .1, x, y, b.r); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(.6, 'rgba(0,0,0,.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fill();
          g.globalCompositeOperation = 'lighter';
          const wg = g.createRadialGradient(x, y, 0, x, y, b.r); wg.addColorStop(0, 'rgba(255,236,180,.22)'); wg.addColorStop(1, 'rgba(255,240,190,0)');
          g.fillStyle = wg; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fill();
        });
        g.globalCompositeOperation = 'source-over';
      });
    },
    leave() { stop('torch'); },
  };

  /* ---------- 片尾彩蛋 · 冬至：程序绘制的水墨远山，点击后初阳升起 ---------- */
  const INK = { layers: null };
  function buildInk() {
    if (INK.layers) return INK.layers;
    const W = 1920, HH = 1080;
    const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const noise = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const ridged = (x, seed) => { let s = 0, a = .5, f = 1; for (let o = 0; o < 6; o++) { s += a * (1 - Math.abs(2 * noise(x * f, seed + o * 17) - 1)); a *= .48; f *= 2.1; } return s; };
    // base 山脚高度 · amp 起伏 · freq 疏密 · ink 墨色 · a 浓淡 · fade 山体没入雾中的深度 · env 各处高度
    const bump = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
    const defs = [
      { base: 720, amp: 170, freq: 1 / 330, seed: 11, ink: [92, 116, 138], a: .42, fade: 190, env: x => .5 + .5 * bump(x, 1750, 420) + .25 * bump(x, 850, 300) },
      { base: 800, amp: 330, freq: 1 / 400, seed: 47, ink: [66, 88, 109], a: .96, fade: 270, env: x => .3 + .75 * bump(x, 1720, 270) + .25 * bump(x, 820, 260) },
      { base: 905, amp: 270, freq: 1 / 370, seed: 83, ink: [34, 51, 68], a: .96, fade: 270, env: x => .35 + .5 * bump(x, 1850, 330) + .45 * bump(x, 930, 260) + .2 * bump(x, 60, 260) },
      { base: 1030, amp: 230, freq: 1 / 430, seed: 131, ink: [13, 23, 34], a: .97, fade: 330, env: x => .35 + .5 * bump(x, 1480, 340) + .4 * bump(x, 180, 380) },
    ];
    INK.layers = defs.map(d => {
      const c = document.createElement('canvas'); c.width = W; c.height = HH;
      const g = c.getContext('2d'), im = g.createImageData(W, HH), px = im.data;
      const tops = Array.from({ length: W }, (_, x) => d.base - d.amp * d.env(x) * ridged(x * d.freq, d.seed) * 1.15);
      for (let x = 0; x < W; x++) {
        const top = tops[x];
        // 雾的边界用平滑后的山脊线，避免锯齿被拖成竖纹
        let sm = 0, cnt = 0; for (let j = Math.max(0, x - 60); j <= Math.min(W - 1, x + 60); j += 6) { sm += tops[j]; cnt++; } sm /= cnt;
        const slope = ridged((x + 6) * d.freq, d.seed) - ridged((x - 6) * d.freq, d.seed);
        for (let y = Math.max(0, Math.floor(top)); y < Math.min(HH, Math.max(top, sm) + d.fade * 1.25); y++) {
          const dep = y - top, q = Math.max(0, y - sm) / d.fade;
          const n = noise(x / 90 + d.seed, y / 60), wr = noise((x + dep * slope * 6) / 9, y / 46 + d.seed);
          const body = Math.max(0, 1 - q * (.8 + n * .5));
          const alpha = Math.min(1, dep + 1 - (top - Math.floor(top))) * d.a * body ** 1.3 * (.88 + .12 * wr + .12 * Math.exp(-dep / 14));
          const i = (y * W + x) * 4, li = (wr - .5) * 16 * (1 - q);
          px[i] = d.ink[0] + li; px[i + 1] = d.ink[1] + li; px[i + 2] = d.ink[2] + li; px[i + 3] = Math.max(0, Math.min(1, alpha)) * 255;
        }
      }
      g.putImageData(im, 0, 0);
      return c;
    });
    return INK.layers;
  }
  H.s25 = {
    enter(s) {
      const g = s.querySelector('.ink').getContext('2d'), layers = buildInk();
      const mix = (a, b, p) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * p)).join(',')})`;
      const glow = (x, y, r, rgb, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(.45, `rgba(${rgb},${a * .32})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080); };
      const SX = 1270;
      let p = 0, last = 0;
      stop('ink');
      stops.ink = raf((ms) => {
        const dt = last ? Math.min(.05, (ms - last) / 1000) : 0, t = ms / 1000; last = ms;
        const up = Number(s.dataset.step || 0) >= 1;
        p = Math.max(0, Math.min(1, p + (up ? dt / 9 : -dt / 2)));
        const e = p * p * (3 - 2 * p), sy = 690 - 290 * e;
        const sky = g.createLinearGradient(0, 0, 0, 1080);
        sky.addColorStop(0, mix([10, 20, 33], [17, 33, 52], e)); sky.addColorStop(.42, mix([24, 41, 59], [52, 73, 92], e)); sky.addColorStop(.7, mix([49, 69, 88], [142, 126, 112], e)); sky.addColorStop(1, mix([37, 54, 71], [92, 98, 104], e));
        g.fillStyle = sky; g.fillRect(0, 0, 1920, 1080);
        glow(SX, sy + 40, 900, '255,176,96', .12 + .5 * e);
        glow(SX, sy, 300, '255,226,170', .6 * e);
        g.globalAlpha = Math.min(1, e * 2.2); g.fillStyle = '#FFF1D2'; g.shadowColor = '#FFD58F'; g.shadowBlur = 50;
        g.beginPath(); g.arc(SX, sy, 58, 0, 7); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
        layers.forEach((c, i) => {
          g.drawImage(c, 0, 0);
          const my = [735, 815, 925, 1075][i], tone = mix([92, 116, 137], [214, 190, 164], e).slice(4, -1);
          for (let k = 0; k < 3; k++) {
            const mx = 320 + k * 640 + Math.sin(t * .05 + i * 1.9 + k * 2.3) * 150;
            g.save(); g.translate(mx, my + Math.sin(t * .07 + k + i) * 8); g.scale(1, .13);
            const gr = g.createRadialGradient(0, 0, 0, 0, 0, 640); gr.addColorStop(0, `rgba(${tone},.34)`); gr.addColorStop(1, `rgba(${tone},0)`);
            g.fillStyle = gr; g.fillRect(-640, -640, 1280, 1280); g.restore();
          }
        });
        glow(SX, sy + 60, 620, '255,190,120', .16 * e);
      });
    },
    leave() { stop('ink'); },
  };
})();
