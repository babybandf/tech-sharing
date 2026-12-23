/* ===== Deck engine: steps, navigation, presenter sync, sound cues, video ===== */
(() => {
  const qs = new URLSearchParams(location.search);
  const IS_PREVIEW = qs.has('preview');           // thumbnails inside presenter view
  const stage = document.getElementById('stage');
  const slides = [...document.querySelectorAll('.slide')];
  const CH = window.DECK_CHAPTERS || [];
  let cur = 0, step = 0;

  /* ---------- scale to fit ---------- */
  function fit() {
    const s = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `scale(${s})`;
  }
  addEventListener('resize', fit); fit();

  /* ---------- grain ---------- */
  (() => {
    const c = document.createElement('canvas'); c.id = 'grain'; c.width = 480; c.height = 270;
    const g = c.getContext('2d'), im = g.createImageData(480, 270);
    for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); c.style.width = '1920px'; c.style.height = '1080px'; c.style.imageRendering = 'pixelated';
    stage.appendChild(c);
  })();

  /* ---------- sound cues (WebAudio, synthesized, very quiet) ---------- */
  const SFX = (() => {
    let ctx = null, master = null, muted = IS_PREVIEW || localStorage.getItem('deck-muted') === '1';
    const init = () => {
      if (ctx) return ctx;
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.55;
      const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
      return ctx;
    };
    const tone = (f, at, dur, gain, type = 'sine') => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f; o.connect(g); g.connect(master);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.start(at); o.stop(at + dur + 0.05);
    };
    const noise = (at, dur, gain, from, to) => {
      const n = ctx.sampleRate * dur, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + dur);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + dur * 0.6); g.gain.linearRampToValueAtTime(0, at + dur);
      s.connect(f); f.connect(g); g.connect(master); s.start(at);
    };
    const cues = {
      step: (t) => tone(2300, t, 0.05, 0.035),
      slide: (t) => { noise(t, 0.45, 0.05, 400, 2400); },
      rejudge: (t) => { tone(659.25, t, 1.6, 0.06); tone(987.77, t + 0.12, 1.8, 0.05); },
      insight: (t) => { [261.63, 329.63, 392, 523.25].forEach((f, i) => tone(f, t + i * 0.06, 3.2, 0.035)); tone(1046.5, t + 0.3, 2.4, 0.02); },
      bad: (t) => { tone(196, t, 0.5, 0.06, 'triangle'); tone(185, t + 0.09, 0.6, 0.05, 'triangle'); },
      good: (t) => { tone(880, t, 0.5, 0.035); tone(1318.5, t + 0.07, 0.6, 0.03); },
      tick: (t) => tone(3000, t, 0.03, 0.02),
      light: (t) => { noise(t, 1.4, 0.05, 300, 1500); tone(523.25, t + 0.3, 2.5, 0.025); },
      chapter: (t) => { noise(t, 0.9, 0.05, 200, 1200); tone(130.81, t + 0.1, 2.5, 0.05); tone(196, t + 0.1, 2.5, 0.03); },
    };
    return {
      play(name, delay = 0) {
        if (muted) return; init(); if (ctx.state === 'suspended') ctx.resume();
        const f = cues[name]; if (f) f(ctx.currentTime + 0.01 + delay);
      },
      toggle() { muted = !muted; localStorage.setItem('deck-muted', muted ? '1' : '0'); return muted; },
      get muted() { return muted; },
    };
  })();
  window.SFX = SFX;

  /* ---------- chrome ---------- */
  const mk = (tag, id, parent = stage) => { const e = document.createElement(tag); if (id) e.id = id; parent.appendChild(e); return e; };
  const chap = mk('div', 'chap'); chap.className = 'chrome';
  const pno = mk('div', 'pno'); pno.className = 'chrome';
  const prog = mk('div', 'progress');
  const chapIdx = slides.map(s => Number(s.dataset.ch || 0));
  const TOTAL = String(Math.max(...slides.map(s => Number(s.dataset.no || 0)))).padStart(2, '0');
  const segs = CH.map((c, i) => { const d = document.createElement('div'); d.className = 'seg'; d.style.flex = slides.filter(s => Number(s.dataset.ch) === i + 1).length || 1; d.innerHTML = '<i></i>'; prog.appendChild(d); return d; });
  const toast = mk('div', 'toast', document.body);
  const showToast = (txt) => { toast.textContent = txt; toast.classList.add('on'); clearTimeout(showToast.t); showToast.t = setTimeout(() => toast.classList.remove('on'), 1400); };

  /* ---------- steps ---------- */
  const maxStep = (s) => Number(s.dataset.steps || 0);
  function applyStep(s, k, dir) {
    s.querySelectorAll('[data-s]').forEach(e => {
      const v = String(e.dataset.s);
      let on;
      if (v.includes('-')) { const [a, b] = v.split('-').map(Number); on = k >= a && k <= b; }
      else on = k >= Number(v);
      e.classList.toggle('on', on);
    });
    s.querySelectorAll('[data-hide]').forEach(e => e.classList.toggle('off', k >= Number(e.dataset.hide)));
    for (let i = 0; i <= 20; i++) s.classList.toggle('st' + i, k >= i);
    s.dataset.step = k;
    const cc = s.querySelector('.chapcard'); if (cc) cc.classList.toggle('gone', k >= 1);
    const hook = window.SLIDE_HOOKS && window.SLIDE_HOOKS[s.id];
    if (hook && hook.step) hook.step(s, k, dir);
    if (dir > 0) {
      const name = s.dataset['cue' + k];
      if (name) SFX.play(name); else if (k > 0) SFX.play('step');
    }
  }

  function render(dir = 0, fromRemote = false) {
    slides.forEach((s, i) => {
      const was = s.classList.contains('active');
      s.classList.toggle('active', i === cur);
      s.classList.toggle('before', i < cur);
      if (was && i !== cur) { stopVideo(s); const h = window.SLIDE_HOOKS && window.SLIDE_HOOKS[s.id]; if (h && h.leave) h.leave(s); }
    });
    const s = slides[cur];
    const entering = s.dataset.entered !== '1';
    if (entering) { slides.forEach(x => x.dataset.entered = '0'); s.dataset.entered = '1'; const h = window.SLIDE_HOOKS && window.SLIDE_HOOKS[s.id]; if (h && h.enter) h.enter(s); }
    applyStep(s, step, dir);
    const ci = chapIdx[cur];
    chap.innerHTML = ci ? `<b>${(window.DECK_CHAPTER_MARKS || [])[ci] || ci}</b>${CH[ci - 1]}` : '';
    pno.innerHTML = s.dataset.no ? `<b>${s.dataset.no}</b> / ${TOTAL}` : '';
    document.body.classList.toggle('hide-chrome', s.dataset.chrome === 'off' || (s.querySelector('.chapcard') && step === 0) || (s.querySelector('.vwrap.on') != null));
    segs.forEach((g, i) => {
      const inCh = slides.map((x, j) => j).filter(j => chapIdx[j] === i + 1);
      const done = inCh.filter(j => j <= cur).length;
      g.querySelector('i').style.width = (inCh.length ? done / inCh.length * 100 : 0) + '%';
    });
    handleVideo(s);
    if (!fromRemote) broadcast();
    if (!IS_PREVIEW) history.replaceState(null, '', `#${cur}.${step}`);
  }

  function next() {
    const s = slides[cur];
    if (step < maxStep(s)) { step++; render(1); }
    else if (cur < slides.length - 1) { cur++; step = 0; SFX.play(slides[cur].querySelector('.chapcard') ? 'chapter' : 'slide'); render(1); }
  }
  function prev() {
    if (step > 0) { step--; render(-1); }
    else if (cur > 0) { cur--; step = maxStep(slides[cur]); slides[cur].dataset.entered = '0'; render(-1); }
  }
  function go(i, k = 0) { cur = Math.max(0, Math.min(slides.length - 1, i)); step = Math.max(0, Math.min(maxStep(slides[cur]), k)); slides[cur].dataset.entered = '0'; render(0); }
  window.DECK = { next, prev, go, get cur() { return cur; }, get step() { return step; }, slides, SFX };

  /* ---------- video ---------- */
  const vids = IS_PREVIEW ? [] : [...stage.querySelectorAll('.vwrap video')];
  function preload(v) { if (!v || v.preload === 'auto') return; v.preload = 'auto'; if (v.paused) v.load(); }
  // one download at a time: the next video starts once this one is fully buffered,
  // or while it is not playing and the browser has stopped fetching it (Chrome never fully buffers a paused video)
  vids.forEach((v, i) => {
    const check = () => {
      const full = v.buffered.length && v.buffered.end(v.buffered.length - 1) >= v.duration - .5;
      const idle = v.paused && v.networkState === v.NETWORK_IDLE && v.readyState >= 4;
      if (full || idle || v.error) preload(vids[i + 1]);
    };
    ['progress', 'suspend', 'pause', 'error'].forEach(e => v.addEventListener(e, check));
  });
  // loading hint; offers retry / skip after 8s of waiting or on error
  vids.forEach((v) => {
    const w = v.closest('.vwrap'), el = mk('div', '', w); el.className = 'vload';
    el.innerHTML = '<div class="tx"></div><div class="bt"><button type="button">重试</button><button type="button">跳过</button></div>';
    const tx = el.querySelector('.tx'), [retry, skip] = el.querySelectorAll('button');
    let t1 = 0, t2 = 0;
    const hide = () => { clearTimeout(t1); clearTimeout(t2); t1 = t2 = 0; el.classList.remove('on', 'slow', 'err'); };
    const wait = () => {
      if (t1 || !w.classList.contains('on')) return;
      el.classList.remove('slow', 'err'); tx.textContent = '视频加载中';
      t1 = setTimeout(() => el.classList.add('on'), 300);
      t2 = setTimeout(() => { tx.textContent = '网络较慢，仍在加载'; el.classList.add('slow'); }, 8000);
    };
    const fail = () => { if (!w.classList.contains('on')) return; hide(); tx.textContent = '视频加载失败'; el.classList.add('on', 'err'); };
    v.addEventListener('waiting', wait); v.addEventListener('playing', hide); v.addEventListener('error', fail);
    retry.onclick = () => { const at = v.currentTime; retry.blur(); hide(); v.load(); v.currentTime = at; playVideo(v); };
    skip.onclick = () => { skip.blur(); next(); };
    v.loadingUI = { wait, hide };
  });
  function playVideo(v) {
    if (v.readyState < 3) v.loadingUI.wait();
    v.muted = false;
    v.play().catch((e) => { if (e.name === 'NotAllowedError') { v.muted = true; v.play().catch(() => { }); } });
  }
  function handleVideo(s) {
    const w = s.querySelector('.vwrap'); if (!w) return;
    const v = w.querySelector('video'), playAt = Number(w.dataset.play);
    if (!IS_PREVIEW) preload(v);
    if (step === playAt) {
      w.classList.add('on'); document.body.classList.add('hide-chrome');
      const from = Number(w.dataset.from || 0), to = Number(w.dataset.to || 0);
      if (!IS_PREVIEW) { if (v.error) v.load(); v.currentTime = from; playVideo(v); }
      const done = () => { if (cur === slides.indexOf(s) && step === playAt) next(); };
      v.onended = done;
      v.ontimeupdate = to ? () => { if (v.currentTime >= to) { v.pause(); done(); } } : null;
    } else { w.classList.remove('on'); v.pause(); if (v.loadingUI) v.loadingUI.hide(); }
  }
  function stopVideo(s) { const v = s.querySelector('video'); if (v) { v.pause(); if (v.loadingUI) v.loadingUI.hide(); } const w = s.querySelector('.vwrap'); if (w) w.classList.remove('on'); }

  /* ---------- presenter sync ---------- */
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel('ai-coding-deck') : null;
  let presenterWin = null;
  function broadcast() { if (IS_PREVIEW) return; const S = slides[cur]; const m = { type: 'state', cur, step, id: S.id, steps: maxStep(S), title: S.dataset.title || '', no: S.dataset.no || '', total: slides.length, ids: slides.map(x => x.id), titles: slides.map(x => x.dataset.title || ''), nos: slides.map(x => x.dataset.no || '') }; bc && bc.postMessage(m); try { if (presenterWin && !presenterWin.closed) presenterWin.postMessage(m, '*'); } catch (e) { } try { localStorage.setItem('deck-state', JSON.stringify({ ...m, ts: Date.now() })); } catch (e) { } }
  let lastCmd = null;
  const onRemote = (m) => {
    if (!m || IS_PREVIEW || m.type !== 'cmd' || m.id === lastCmd) return;
    lastCmd = m.id;
    if (m.type === 'cmd') { if (m.cmd === 'next') next(); else if (m.cmd === 'prev') prev(); else if (m.cmd === 'go') go(m.cur, m.step); }
  };
  bc && (bc.onmessage = (e) => { if (e.data && e.data.type === 'hello') broadcast(); else onRemote(e.data); });
  addEventListener('message', (e) => {
    const m = e.data; if (IS_PREVIEW || !m || e.source === window || (m.type !== 'cmd' && m.type !== 'hello')) return;
    presenterWin = e.source;
    m.type === 'hello' ? broadcast() : onRemote(m);
  });
  addEventListener('storage', (e) => { if (e.key === 'deck-cmd' && e.newValue) { const m = JSON.parse(e.newValue); m.type === 'hello' ? broadcast() : onRemote(m); } });

  /* ---------- overview ---------- */
  const ov = mk('div', 'ov', document.body);
  slides.forEach((s, i) => {
    const it = document.createElement('div'); it.className = 'it';
    it.innerHTML = `<b>${s.dataset.no || '··'}</b><span>${s.dataset.title || ''}</span><i>${s.dataset.time || ''}</i>`;
    it.onclick = () => { ov.classList.remove('on'); go(i); };
    ov.appendChild(it);
  });
  const help = mk('div', 'help', document.body);
  help.innerHTML = ['→ / 空格 / 点击|下一步', '← |上一步', 'O|总览跳转', 'M|音效开 / 关', 'F|全屏', 'B|黑屏', 'H|隐藏页脚', '数字 + 回车|跳到第 N 页', '?|本帮助'].map(x => { const [k, v] = x.split('|'); return `<b>${k}</b>${v}`; }).join('<br>');
  const black = mk('div', 'black', document.body);

  /* ---------- input ---------- */
  let num = '';
  addEventListener('keydown', (e) => {
    if (IS_PREVIEW || e.metaKey || e.ctrlKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { num += k; showToast('跳到 ' + num); return; }
    if (k === 'Enter' && num) { const n = Number(num); num = ''; const i = slides.findIndex(s => Number(s.dataset.no) === n); go(i >= 0 ? i : n); return; }
    num = '';
    if (['ArrowRight', 'PageDown', ' ', 'ArrowDown'].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'PageUp', 'ArrowUp'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0); else if (k === 'End') go(slides.length - 1);
    else if (k === 'o' || k === 'O' || k === 'Escape') { ov.classList.toggle('on', k !== 'Escape' ? !ov.classList.contains('on') : false); [...ov.children].forEach((c, i) => c.classList.toggle('cur', i === cur)); }
    else if (k === 'm' || k === 'M') showToast(SFX.toggle() ? '音效 关' : '音效 开');
    else if (k === 'f' || k === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
    else if (k === 'b' || k === 'B' || k === '.') black.classList.toggle('on');
    else if (k === 'h' || k === 'H') { document.body.classList.toggle('force-hide'); chap.style.display = pno.style.display = prog.style.display = document.body.classList.contains('force-hide') ? 'none' : ''; }
    else if (k === '?') help.classList.toggle('on');
  });
  stage.addEventListener('click', (e) => { if (IS_PREVIEW) return; if (e.target.closest('button,a,video,[data-click]')) return; next(); });

  /* ---------- boot ---------- */
  const h = (location.hash || '').slice(1).split('.');
  if (qs.has('s')) { cur = Number(qs.get('s')); step = Number(qs.get('k') || 0); }
  else if (h[0]) { cur = Number(h[0]) || 0; step = Number(h[1]) || 0; }
  cur = Math.min(cur, slides.length - 1);
  if (IS_PREVIEW) { document.body.classList.add('preview'); slides.forEach(s => s.style.transition = 'none'); document.querySelectorAll('video').forEach(v => { v.preload = 'none'; v.removeAttribute('src'); }); }
  render(0);
  if (IS_PREVIEW) {
    // follow messages from presenter: ?preview&offset=0|1
    const off = Number(qs.get('offset') || 0);
    const follow = (st) => {
      let c = st.cur, k = st.step + off;
      if (off && k > maxStep(slides[c])) { c = Math.min(slides.length - 1, c + 1); k = c === st.cur ? maxStep(slides[c]) : 0; }
      if (c !== cur || k !== step) { cur = c; step = k; slides[cur].dataset.entered = '0'; render(0, true); }
    };
    addEventListener('message', (e) => { if (e.source === parent && e.data && e.data.type === 'state') follow(e.data); });
    bc && (bc.onmessage = (e) => e.data.type === 'state' && follow(e.data));
    addEventListener('storage', (e) => { if (e.key === 'deck-state' && e.newValue) follow(JSON.parse(e.newValue)); });
    try { const st = JSON.parse(localStorage.getItem('deck-state')); if (st) follow(st); } catch (e) { }
  }
  if (!IS_PREVIEW && !sessionStorage.getItem('deck-help-shown')) { sessionStorage.setItem('deck-help-shown', '1'); showToast('按 ? 查看快捷键'); }
})();
