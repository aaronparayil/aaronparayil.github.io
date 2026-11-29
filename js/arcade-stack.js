/* ═══════════════════════════════════════════════════════════════
   SHIP IT — a stacking game in the hidden arcade.
   A container slides back and forth above the stack; drop it. The
   part hanging over the edge is cut off and falls away, so the next
   container is narrower. Land it dead centre ("perfect") to keep the
   full width; three perfects in a row widen it again.
   No dependencies; the loop only runs while something is moving.
═══════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const canvas = document.getElementById('stack-game');
  if (!canvas || !canvas.getContext) return;

  const ctx = canvas.getContext('2d');
  const panel = document.getElementById('game-stack');
  const shell = canvas.closest('.game-shell');
  const overlay = shell.querySelector('.game-overlay');
  const titleEl = overlay.querySelector('.game-title');
  const msgEl = overlay.querySelector('.game-msg');
  const startBtn = overlay.querySelector('.game-start');
  const bestEl = overlay.querySelector('.game-best span');

  const C = {
    bg: '#151A24', grid: 'rgba(232, 236, 245, 0.05)', text: '#E8ECF5',
    muted: '#8C95A8', accent: '#FF8F3F', ok: '#3DDC97', ground: '#1B2130',
  };
  const COLORS = ['#FF8F3F', '#7FA8FF', '#C9D2E3', '#3DDC97', '#FFB347', '#B79CFF'];
  const FONT = '"Chakra Petch", "Segoe UI", sans-serif';
  const MONO = 'ui-monospace, "Cascadia Code", Consolas, monospace';
  const BEST_KEY = 'akp-stack-best';
  const GRAVITY = 1600;

  let W = 0, H = 0, bh = 24, baseW = 200, groundH = 26;
  let state = 'idle'; // idle | playing | paused | over
  let stack = [];     // { x, w, color }
  let cur = null;     // the sliding container
  let chips = [];     // cut-off pieces falling away
  let cam = 0, camTarget = 0;
  let score = 0, combo = 0, flash = 0;
  let best = 0;
  let raf = 0, last = 0;

  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { /* no storage */ }

  /* ── geometry ───────────────────────────────────────────────── */
  // Screen y of the top edge of stack level n (0 = the base)
  const levelY = (n) => H - groundH - (n + 1) * bh + cam;

  function aimCamera() {
    // Keep the sliding container about a third of the way down
    camTarget = Math.max(0, H * 0.34 - (H - groundH) + (stack.length + 1) * bh);
  }

  function newContainer() {
    const top = stack[stack.length - 1];
    const level = stack.length;
    const dir = level % 2 ? 1 : -1;
    const speed = Math.min(W * 1.35, W * 0.42 * (1 + level * 0.045));
    cur = {
      w: top.w,
      x: dir > 0 ? -top.w * 0.6 : W - top.w * 0.4,
      dir,
      speed,
      color: COLORS[level % COLORS.length],
    };
  }

  function reset() {
    stack = [{ x: (W - baseW) / 2, w: baseW, color: '#3A4458' }];
    chips = [];
    score = 0;
    combo = 0;
    flash = 0;
    cam = camTarget = 0;
    newContainer();
  }

  /* ── play ───────────────────────────────────────────────────── */
  function drop() {
    if (state !== 'playing' || !cur) return;
    const top = stack[stack.length - 1];
    const left = Math.max(cur.x, top.x);
    const right = Math.min(cur.x + cur.w, top.x + top.w);
    const overlap = right - left;
    const level = stack.length;

    if (overlap <= 0) {
      // Missed the stack entirely: it falls, and that's the end
      chips.push({ x: cur.x, w: cur.w, level, y: 0, vy: 0, vx: cur.dir * 60, rot: 0, color: cur.color });
      cur = null;
      return gameOver();
    }

    const tolerance = Math.max(3, W * 0.007);
    if (Math.abs(cur.x - top.x) <= tolerance) {
      combo += 1;
      flash = 1;
      let x = top.x;
      let w = top.w;
      if (combo >= 3 && w < baseW) {
        // Three perfects in a row: a little wider again
        const grow = Math.min(baseW - w, baseW * 0.08);
        x -= grow / 2;
        w += grow;
      }
      stack.push({ x, w, color: cur.color });
    } else {
      combo = 0;
      const cutLeft = cur.x < top.x;
      const chip = cutLeft
        ? { x: cur.x, w: top.x - cur.x }
        : { x: right, w: cur.x + cur.w - right };
      chips.push({ ...chip, level, y: 0, vy: 0, vx: cutLeft ? -70 : 70, rot: 0, color: cur.color });
      stack.push({ x: left, w: overlap, color: cur.color });
    }

    score = stack.length - 1;
    aimCamera();
    newContainer();
  }

  function update(dt) {
    if (state === 'playing' && cur) {
      cur.x += cur.dir * cur.speed * dt;
      if (cur.x + cur.w > W + cur.w * 0.35) { cur.x = W + cur.w * 0.35 - cur.w; cur.dir = -1; }
      if (cur.x < -cur.w * 0.35) { cur.x = -cur.w * 0.35; cur.dir = 1; }
    }
    cam += (camTarget - cam) * Math.min(1, dt * 6);
    flash = Math.max(0, flash - dt * 1.6);
    chips.forEach((c) => {
      c.vy += GRAVITY * dt;
      c.y += c.vy * dt;
      c.x += c.vx * dt;
      c.rot += (c.vx > 0 ? 1 : -1) * dt * 2.2;
    });
    chips = chips.filter((c) => levelY(c.level) + c.y < H + 200);
  }

  /* ── drawing ────────────────────────────────────────────────── */
  function container(x, y, w, color, label) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, bh - 2);
    // Corrugated sides, like a shipping container
    ctx.fillStyle = 'rgba(12, 15, 21, 0.18)';
    for (let rx = x + 6; rx < x + w - 3; rx += 7) ctx.fillRect(rx, y + 3, 2, bh - 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(x, y, w, 2);
    ctx.fillStyle = 'rgba(12, 15, 21, 0.35)';
    ctx.fillRect(x, y + bh - 4, w, 2);
    if (label && w > 64) {
      ctx.fillStyle = 'rgba(12, 15, 21, 0.75)';
      ctx.font = `600 ${Math.round(bh * 0.42)}px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + w / 2, y + bh / 2);
    }
  }

  function draw() {
    if (!W) return;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // Faint rack lines that scroll with the camera
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    const off = cam % (bh * 2);
    for (let y = H - groundH + off; y > 0; y -= bh * 2) {
      ctx.beginPath();
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(W, Math.round(y) + 0.5);
      ctx.stroke();
    }

    // The ground: the node pool everything ships onto
    const gy = H - groundH + cam;
    if (gy < H) {
      ctx.fillStyle = C.ground;
      ctx.fillRect(0, gy, W, H - gy);
      ctx.fillStyle = C.muted;
      ctx.font = `500 11px ${MONO}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('node-pool / ap-south', 12, gy + groundH / 2);
    }

    stack.forEach((b, n) => {
      const y = levelY(n);
      if (y > H || y < -bh) return;
      container(b.x, y, b.w, b.color, n === 0 ? 'cluster' : `pod-${n}`);
    });

    if (cur) container(cur.x, levelY(stack.length), cur.w, cur.color, `pod-${stack.length}`);

    chips.forEach((c) => {
      ctx.save();
      ctx.translate(c.x + c.w / 2, levelY(c.level) + c.y + bh / 2);
      ctx.rotate(c.rot);
      ctx.globalAlpha = 0.85;
      container(-c.w / 2, -bh / 2, c.w, c.color);
      ctx.restore();
    });

    // "Perfect" over the stack
    if (flash > 0 && stack.length > 1) {
      const top = stack[stack.length - 1];
      ctx.globalAlpha = flash;
      ctx.fillStyle = C.ok;
      ctx.font = `700 ${Math.round(bh * 0.7)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(combo >= 3 ? `PERFECT ×${combo}` : 'PERFECT', top.x + top.w / 2, levelY(stack.length - 1) - 6 - (1 - flash) * 14);
      ctx.globalAlpha = 1;
    }

    // Score
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = C.text;
    ctx.font = `700 ${Math.round(Math.min(W, H) * 0.11)}px ${FONT}`;
    ctx.fillText(String(score), 18, 14);
    ctx.fillStyle = C.muted;
    ctx.font = `500 12px ${MONO}`;
    ctx.fillText(`shipped · best ${Math.max(best, score)}`, 20, 18 + Math.min(W, H) * 0.11);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    if (state === 'playing' || chips.length || Math.abs(camTarget - cam) > 0.5) raf = requestAnimationFrame(frame);
    else raf = 0;
  }

  function run() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /* ── states ─────────────────────────────────────────────────── */
  function showOverlay(title, msg, button) {
    titleEl.textContent = title;
    msgEl.textContent = msg;
    startBtn.textContent = button;
    bestEl.textContent = best;
    overlay.hidden = false;
  }

  function start() {
    if (state !== 'paused') reset();
    state = 'playing';
    overlay.hidden = true;
    canvas.focus({ preventScroll: true });
    run();
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    showOverlay('Paused', `${score} shipped so far.`, 'Resume');
  }

  function gameOver() {
    state = 'over';
    if (score > best) {
      best = score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* fine */ }
    }
    run(); // let the last container fall
    setTimeout(() => {
      showOverlay('Toppled', `You shipped ${score} container${score === 1 ? '' : 's'}.`, 'Ship again');
    }, 650);
  }

  /* ── input ──────────────────────────────────────────────────── */
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    drop();
  });

  window.addEventListener('keydown', (e) => {
    if (state !== 'playing' || panel.hidden) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select')) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      drop();
    } else if (e.key === 'Escape' || e.key === 'p') {
      pause();
    }
  });

  startBtn.addEventListener('click', start);

  // Pause when the tab is hidden, the game scrolls away or another game is picked
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.addEventListener('arcade:switch', (e) => {
    if (e.detail === 'game-stack') resize();
    else pause();
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); }, { threshold: 0.3 }).observe(shell);
  }

  /* ── sizing ─────────────────────────────────────────────────── */
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const oldW = W;
    W = r.width;
    H = r.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bh = Math.max(18, Math.round(H / 13));
    groundH = Math.round(bh * 1.1);
    const newBase = Math.round(Math.min(W * (W < 520 ? 0.56 : 0.36), 300));

    if (!stack.length) {
      baseW = newBase;
      reset();
    } else if (oldW && oldW !== W) {
      // Keep a game in progress where it was, scaled to the new width
      const k = W / oldW;
      baseW = newBase;
      stack.forEach((b) => { b.x *= k; b.w *= k; });
      if (cur) { cur.x *= k; cur.w *= k; cur.speed *= k; }
      chips = [];
    }
    aimCamera();
    cam = camTarget;
    draw();
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(shell);
  else window.addEventListener('resize', resize);

  resize();
  bestEl.textContent = best;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (state !== 'playing') draw(); });
})();
