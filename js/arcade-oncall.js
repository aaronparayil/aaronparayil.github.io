/* ═══════════════════════════════════════════════════════════════
   ON CALL — a typing game in the hidden arcade.
   Incidents page in, each with the command that fixes it and an SLA
   timer. Type a command and press Enter to resolve whichever incident
   it matches. Three breaches and the shift ends. Pages come faster and
   SLAs get shorter the longer you last.
   Plain DOM, no canvas; the loop only runs during a shift.
═══════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const panel = document.getElementById('game-oncall');
  const shell = panel && panel.querySelector('.oncall-shell');
  if (!shell) return;

  const board = shell.querySelector('.oncall-board');
  const input = shell.querySelector('.oncall-input');
  const overlay = shell.querySelector('.game-overlay');
  const titleEl = overlay.querySelector('.game-title');
  const msgEl = overlay.querySelector('.game-msg');
  const startBtn = overlay.querySelector('.game-start');
  const bestEl = overlay.querySelector('.game-best span');
  const resolvedEl = shell.querySelector('[data-oc="resolved"]');
  const livesEl = shell.querySelector('[data-oc="lives"]');

  const BEST_KEY = 'akp-oncall-best';
  const LIVES = 3;
  const MAX_OPEN = 4;

  // What breaks, and the command that fixes it
  const INCIDENTS = [
    ['API latency spiking', 'kubectl scale deploy/api --replicas=6'],
    ['Bad release on web', 'kubectl rollout undo deploy/web'],
    ['Config drift detected', 'terraform apply'],
    ['Terraform state locked', 'terraform force-unlock'],
    ['nginx down on edge-2', 'systemctl restart nginx'],
    ['TLS cert expires tonight', 'certbot renew'],
    ['Broken commit on main', 'git revert HEAD'],
    ['Cloud Run revision failing', 'gcloud run deploy'],
    ['Stale cache serving errors', 'redis-cli flushall'],
    ['Container image out of date', 'docker pull app:latest'],
    ['node-3 not ready', 'kubectl drain node-3'],
    ['Worker leaking memory', 'kubectl delete pod worker-7'],
    ['CI cache corrupted', 'npm ci'],
    ['Pods stuck pending', 'kubectl get events'],
    ['Disk full on db-1', 'docker system prune'],
    ['Deploy pipeline stalled', 'git push origin main'],
    ['Cron job missed a run', 'kubectl create job --from=cronjob/backup'],
    ['Logs not shipping', 'systemctl restart fluent-bit'],
  ];

  let state = 'idle'; // idle | playing | paused | over
  let open = [];      // { id, title, cmd, ttl, left, el, bar }
  let resolved = 0, lives = LIVES, nextId = 1;
  let spawnIn = 0, elapsed = 0, responseTotal = 0;
  let raf = 0, last = 0;
  let best = 0;

  try { best = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { /* no storage */ }

  // Difficulty over time: pages come faster, SLAs get shorter
  const spawnEvery = () => Math.max(2.4, 6 - elapsed * 0.05);
  const slaFor = (cmd) => Math.max(7, 16 - elapsed * 0.08) + cmd.length * 0.12;

  /* ── incidents ──────────────────────────────────────────────── */
  function page() {
    if (open.length >= MAX_OPEN) return;
    const busy = new Set(open.map((o) => o.cmd));
    const choices = INCIDENTS.filter(([, cmd]) => !busy.has(cmd));
    const [title, cmd] = choices[Math.floor(Math.random() * choices.length)];
    const ttl = slaFor(cmd);

    const el = document.createElement('li');
    el.className = 'oc-incident';
    el.innerHTML = '<p class="oc-title"></p><p class="oc-cmd"><span class="oc-typed"></span><span class="oc-rest"></span></p><span class="oc-bar"><span></span></span>';
    el.querySelector('.oc-title').textContent = `SEV-${ttl < 10 ? 1 : 2} · ${title}`;
    el.querySelector('.oc-rest').textContent = cmd;
    board.append(el);

    open.push({ id: nextId++, title, cmd, ttl, left: ttl, el, bar: el.querySelector('.oc-bar span') });
    highlight();
  }

  function close(inc, ok) {
    open = open.filter((o) => o !== inc);
    inc.el.classList.add(ok ? 'is-resolved' : 'is-breached');
    setTimeout(() => inc.el.remove(), 450);
  }

  // Show how much of each command you've typed so far
  function highlight() {
    const typed = input.value;
    open.forEach((inc) => {
      const match = typed && inc.cmd.startsWith(typed);
      inc.el.classList.toggle('is-target', !!match);
      inc.el.querySelector('.oc-typed').textContent = match ? typed : '';
      inc.el.querySelector('.oc-rest').textContent = match ? inc.cmd.slice(typed.length) : inc.cmd;
    });
  }

  function submit() {
    const typed = input.value.trim().replace(/\s+/g, ' ');
    if (!typed) return;
    const inc = open.find((o) => o.cmd === typed);
    if (inc) {
      resolved += 1;
      responseTotal += inc.ttl - inc.left;
      resolvedEl.textContent = resolved;
      close(inc, true);
      input.value = '';
      shell.classList.remove('is-miss');
    } else {
      // Wrong command: shake the prompt, keep the text to fix
      shell.classList.remove('is-miss');
      void shell.offsetWidth;
      shell.classList.add('is-miss');
    }
    highlight();
  }

  /* ── loop ───────────────────────────────────────────────────── */
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state !== 'playing') { raf = 0; return; }

    elapsed += dt;
    spawnIn -= dt;
    if (spawnIn <= 0 || !open.length) {
      page();
      spawnIn = spawnEvery();
    }

    open.slice().forEach((inc) => {
      inc.left -= dt;
      const f = Math.max(0, inc.left / inc.ttl);
      inc.bar.style.transform = `scaleX(${f})`;
      inc.el.classList.toggle('is-urgent', f < 0.3);
      if (inc.left <= 0) {
        lives -= 1;
        renderLives();
        close(inc, false);
      }
    });

    if (lives <= 0) return gameOver();
    raf = requestAnimationFrame(frame);
  }

  function renderLives() {
    livesEl.textContent = '●'.repeat(Math.max(0, lives)) + '○'.repeat(LIVES - Math.max(0, lives));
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
    if (state !== 'paused') {
      open.forEach((o) => o.el.remove());
      open = [];
      resolved = 0;
      lives = LIVES;
      elapsed = 0;
      spawnIn = 0;
      responseTotal = 0;
      resolvedEl.textContent = '0';
      renderLives();
    }
    state = 'playing';
    overlay.hidden = true;
    input.disabled = false;
    input.value = '';
    input.focus({ preventScroll: true });
    shell.classList.add('is-live');
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function pause() {
    if (state !== 'playing') return;
    state = 'paused';
    input.disabled = true;
    shell.classList.remove('is-live');
    showOverlay('Paused', `${resolved} resolved so far.`, 'Back on shift');
  }

  function gameOver() {
    state = 'over';
    raf = 0;
    input.disabled = true;
    shell.classList.remove('is-live');
    if (resolved > best) {
      best = resolved;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* fine */ }
    }
    const avg = resolved ? (responseTotal / resolved).toFixed(1) : null;
    showOverlay('Postmortem',
      `${resolved} incident${resolved === 1 ? '' : 's'} resolved in ${Math.round(elapsed)}s on call${avg ? `, ${avg}s average response` : ''}.`,
      'Take another shift');
  }

  /* ── input ──────────────────────────────────────────────────── */
  input.addEventListener('input', highlight);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'Escape') {
      input.value = '';
      highlight();
    }
  });
  shell.addEventListener('animationend', () => shell.classList.remove('is-miss'));
  startBtn.addEventListener('click', start);

  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  document.addEventListener('arcade:switch', (e) => { if (e.detail !== 'game-oncall') pause(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); }, { threshold: 0.3 }).observe(shell);
  }

  bestEl.textContent = best;
  renderLives();
})();
