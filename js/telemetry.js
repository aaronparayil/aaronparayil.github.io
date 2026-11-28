/**
 * telemetry.js
 * The live data behind the "control room": everything here is real and
 * measured from the visitor's own browser.
 *
 * - Health checks: HEAD requests to this site, the RaptorSense site and
 *   Rig Builder, timed. aaronkp.tech is re-checked every few seconds while
 *   the hero is on screen, which feeds the latency graph.
 * - GitHub: when each project's repo was last pushed, and the site's latest
 *   commits (the deploy log). Cached in sessionStorage for 5 minutes.
 *   RaptorSense downloads and versions come from js/live-stats.js.
 *
 * Fills any element with a data-t="…" attribute, the service bars
 * ([data-svc]) and the latency graph. Without JS, or if a request fails,
 * the HTML fallbacks stay.
 */

(function () {
  'use strict';

  if (!window.fetch || !window.Promise) return;
  // Lets the CSS show the parts that only make sense with live data
  document.documentElement.classList.add('has-telemetry');

  const ORIGIN = 'https://aaronkp.tech';
  const SITE_REPO = 'aaronparayil/aaronparayil.github.io';
  const SERVICES = {
    site:        { path: '/',                      repo: SITE_REPO },
    raptorsense: { path: '/RaptorSense/',          repo: 'aaronparayil/RaptorSense' },
    rigbuilder:  { path: '/pc_builder_simulator/', repo: 'aaronparayil/pc_builder_simulator' },
    havamana:    { path: null,                     repo: 'aaronparayil/havamana-digitaltwin' },
  };
  const LATENCY_EVERY = 5000;   // ms between latency samples
  const LATENCY_KEEP = 36;      // samples on the graph
  const CACHE_MS = 5 * 60 * 1000;

  // On the real site the checks are same-origin and can read the status;
  // anywhere else (local preview) they can only tell that something answered
  const sameOrigin = location.origin === ORIGIN;

  const state = { checks: {}, latency: [], pushed: {}, commits: [], made: 0, failed: 0 };
  const startedAt = Date.now();
  window.__telemetry = state;

  /* ── helpers ─────────────────────────────────────────────────── */
  const $$ = (sel) => document.querySelectorAll(sel);
  const set = (key, value) => $$(`[data-t="${key}"]`).forEach((n) => { n.textContent = value; });

  function ago(iso) {
    const secs = Math.max(0, (Date.now() - new Date(iso)) / 1000);
    if (secs < 60) return 'just now';
    if (secs < 3600) return `${Math.round(secs / 60)} min ago`;
    if (secs < 86400) return `${Math.round(secs / 3600)} hr ago`;
    const days = Math.round(secs / 86400);
    if (days === 1) return 'yesterday';
    if (days < 60) return `${days} days ago`;
    return `${Math.round(days / 30)} months ago`;
  }

  async function cachedJSON(url) {
    const key = `tm:${url}`;
    try {
      const hit = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
    } catch (e) { /* no storage: just fetch */ }
    const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    const data = await res.json();
    try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch (e) { /* fine */ }
    return data;
  }

  /* ── health checks ───────────────────────────────────────────── */
  async function check(path) {
    const controller = window.AbortController ? new AbortController() : null;
    const timer = controller && setTimeout(() => controller.abort(), 8000);
    const start = performance.now();
    state.made += 1;
    try {
      const res = await fetch(sameOrigin ? path : ORIGIN + path, {
        method: 'HEAD',
        cache: 'no-store',
        mode: sameOrigin ? 'same-origin' : 'no-cors',
        signal: controller ? controller.signal : undefined,
      });
      return { up: res.type === 'opaque' ? true : res.ok, ms: Math.round(performance.now() - start), at: Date.now() };
    } catch (e) {
      state.failed += 1;
      return { up: false, ms: null, at: Date.now() };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function checkAll() {
    const hosted = Object.keys(SERVICES).filter((k) => SERVICES[k].path);
    const results = await Promise.all(hosted.map((k) => check(SERVICES[k].path)));
    hosted.forEach((k, i) => { state.checks[k] = results[i]; });
    if (state.checks.site.up && state.checks.site.ms !== null) pushLatency(state.checks.site.ms);
    renderStatus();
    renderServices();
  }

  /* ── latency graph ───────────────────────────────────────────── */
  const graphs = [...$$('canvas[data-t-graph="latency"]')];

  function pushLatency(ms) {
    state.latency.push(ms);
    if (state.latency.length > LATENCY_KEEP) state.latency.shift();
    set('latency', `${ms}`);
    const vals = state.latency;
    set('latency-avg', `avg ${Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)} ms · ${vals.length} sample${vals.length === 1 ? '' : 's'}`);
    graphs.forEach(drawGraph);
  }

  function drawGraph(cv) {
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);

    const vals = state.latency;
    if (!vals.length) return;
    const max = Math.max(80, ...vals) * 1.15;
    // Spread the first few samples across the panel, then scroll
    const step = w / (Math.min(LATENCY_KEEP, Math.max(vals.length, 10)) - 1);
    const x0 = w - (vals.length - 1) * step;
    const pt = (v, i) => [x0 + i * step, h - (v / max) * h];

    // Soft fill under the line, then the line, then the latest sample
    c.beginPath();
    vals.forEach((v, i) => { const [x, y] = pt(v, i); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.lineTo(w, h); c.lineTo(x0, h); c.closePath();
    c.fillStyle = 'rgba(255, 143, 63, 0.12)';
    c.fill();

    c.beginPath();
    vals.forEach((v, i) => { const [x, y] = pt(v, i); i ? c.lineTo(x, y) : c.moveTo(x, y); });
    c.strokeStyle = '#FF8F3F';
    c.lineWidth = 1.5;
    c.lineJoin = 'round';
    c.stroke();

    const [lx, ly] = pt(vals[vals.length - 1], vals.length - 1);
    c.beginPath();
    c.arc(lx - 2, ly, 3, 0, Math.PI * 2);
    c.fillStyle = '#FF8F3F';
    c.fill();
  }

  /* ── system bar + service bars ───────────────────────────────── */
  function renderStatus() {
    const hosted = Object.values(state.checks);
    const up = hosted.filter((r) => r.up).length;
    const all = up === hosted.length;
    $$('[data-t-status]').forEach((n) => {
      n.classList.toggle('is-up', all);
      n.classList.toggle('is-down', !all);
    });
    set('status', all ? 'All systems operational' : `${hosted.length - up} service${hosted.length - up === 1 ? '' : 's'} not answering`);
    set('services', `${up}/${hosted.length} up`);
  }

  function renderServices() {
    $$('[data-svc]').forEach((bar) => {
      const key = bar.dataset.svc;
      const svc = SERVICES[key];
      const r = state.checks[key];
      const stateEl = bar.querySelector('.svc-state');
      const msEl = bar.querySelector('.svc-ms');
      if (svc && svc.path && r) {
        bar.classList.toggle('is-up', r.up);
        bar.classList.toggle('is-down', !r.up);
        stateEl.textContent = r.up ? 'Up' : 'Not answering';
        msEl.textContent = r.up && r.ms !== null ? (sameOrigin ? `${r.ms} ms` : 'reachable') : '';
      }
      const pushed = state.pushed[key];
      const pushEl = bar.querySelector('.svc-push');
      if (pushed && pushEl) pushEl.textContent = `pushed ${ago(pushed)}`;
    });
  }

  /* ── GitHub: last push per repo, the site's deploy log ───────── */
  async function loadGitHub() {
    const keys = Object.keys(SERVICES).filter((k) => k !== 'site');
    await Promise.all(keys.map(async (k) => {
      try {
        const repo = await cachedJSON(`https://api.github.com/repos/${SERVICES[k].repo}`);
        state.pushed[k] = repo.pushed_at;
      } catch (e) { /* keep the fallback text */ }
    }));
    renderServices();

    try {
      const commits = await cachedJSON(`https://api.github.com/repos/${SITE_REPO}/commits?per_page=5`);
      state.commits = commits.map((c) => ({
        sha: c.sha.slice(0, 7),
        date: c.commit.committer.date,
        message: c.commit.message.split('\n')[0],
        url: c.html_url,
      }));
      renderDeploy();
    } catch (e) { /* keep the fallback text */ }
  }

  function renderDeploy() {
    const last = state.commits[0];
    if (!last) return;
    set('deploy-ago', ago(last.date));
    set('deploy-msg', last.message.length > 64 ? `${last.message.slice(0, 61)}…` : last.message);
    $$('a[data-t="deploy-sha"]').forEach((a) => { a.textContent = last.sha; a.href = last.url; });
  }

  /* ── RaptorSense numbers, shared by js/live-stats.js ─────────── */
  function fillStats(d) {
    if (!d) return;
    set('downloads', d.downloads);
    set('version', d.version);
    set('stars', d.stars);
  }
  fillStats(window.__liveStats);
  document.addEventListener('livestats', (e) => fillStats(e.detail));

  /* ── session report (footer) ─────────────────────────────────── */
  function renderReport() {
    const secs = Math.round((Date.now() - startedAt) / 1000);
    set('session', secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, '0')}s`);
    set('checks', state.made);
    set('failures', state.failed);
  }
  setInterval(renderReport, 1000);

  /* ── run ─────────────────────────────────────────────────────── */
  checkAll();
  loadGitHub();

  // A few quick samples first, so the graph has a line straight away
  [900, 1800, 2700, 3600].forEach((delay) => setTimeout(async () => {
    const r = await check('/');
    if (r.up && r.ms !== null) pushLatency(r.ms);
  }, delay));

  // Keep sampling latency while the hero is on screen and the tab is open
  const hero = document.getElementById('hero');
  let heroOnScreen = true;
  if (hero && 'IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => { heroOnScreen = e.isIntersecting; }).observe(hero);
  }
  setInterval(async () => {
    if (document.hidden || !heroOnScreen) return;
    const r = await check('/');
    state.checks.site = r;
    if (r.up && r.ms !== null) pushLatency(r.ms);
    renderStatus();
  }, LATENCY_EVERY);

  // Refresh the other checks and the "x min ago" wording now and then
  setInterval(() => { if (!document.hidden) { checkAll(); renderDeploy(); renderServices(); } }, 60000);
  window.addEventListener('resize', () => graphs.forEach(drawGraph));
})();
