/**
 * main.js
 * Hero entrance, smooth scrolling (Lenis), scroll motion, big-title
 * reveals, the live-numbers marquee, GSAP + ScrollTrigger reveals, navbar / mobile menu,
 * active nav link.
 *
 * Aaron Koshy Parayil Portfolio — main.js
 */

(function () {
  'use strict';

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Wait for GSAP to be available (give up after ~5s) ── */
  function waitForGSAP(cb, onFail, tries = 0) {
    if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
      cb();
    } else if (tries > 60) {
      onFail();
    } else {
      setTimeout(() => waitForGSAP(cb, onFail, tries + 1), 80);
    }
  }

  /* ── Show everything without animation (no GSAP / reduced motion) ── */
  function revealStatic() {
    document.documentElement.classList.remove('js');
  }

  /* ═══════════════════════════════════════════════════════════════
     0. LOADER — pings aaronkp.tech, types "AARONKP", which a
     chomper eats; then the screen itself gets "bitten" open once
     that's done and the page has loaded. Resolves when the page is revealed. (A CSS failsafe
     hides it if this never runs.)
  ═══════════════════════════════════════════════════════════════ */
  // `typed` lines are typed out; the rest appear at once, like command output
  const LOADER_SCRIPT = [
    { typed: true,  parts: [['tok-prompt', '$ '], ['tok-fn', 'ping'], ['', ' aaronkp.tech']] },
    { typed: false, parts: [['tok-out', 'reply from aaronkp.tech: '], ['tok-ok', 'online ✓']] },
  ];
  const LOADER_WORD = ['A', 'A', 'R', 'O', 'N', 'K', 'P'];

  function initLoader() {
    const loader = document.querySelector('.loader');
    if (!loader || reducedMotion || getComputedStyle(loader).display === 'none') {
      if (loader) loader.remove();
      return Promise.resolve();
    }

    const codeEl   = loader.querySelector('.loader-code');
    const wordEl   = loader.querySelector('.loader-akp');
    const wordLine = loader.querySelector('.loader-word');
    const MAX_MS   = 6500; // never hold people up longer than this
    const start    = performance.now();
    const wait     = (ms) => new Promise((r) => setTimeout(r, ms));

    const pageLoaded = document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((r) => window.addEventListener('load', r, { once: true }));

    document.documentElement.style.overflow = 'hidden';

    // Code cursor follows the typing; the big cursor waits for "AKP"
    const codeCursor = document.createElement('span');
    codeCursor.className = 'loader-cursor';
    wordLine.querySelector('.loader-cursor').style.visibility = 'hidden';

    async function typeScript() {
      for (const line of LOADER_SCRIPT) {
        if (!line.typed) await wait(380); // the "network" round trip
        for (const [cls, text] of line.parts) {
          const span = document.createElement('span');
          if (cls) span.className = cls;
          codeEl.append(span, codeCursor);
          if (!line.typed) {
            span.textContent = text;
            continue;
          }
          for (const ch of text) {
            span.textContent += ch;
            await wait(cls === 'tok-prompt' ? 0 : 30 + Math.random() * 30);
          }
        }
        codeEl.insertBefore(document.createTextNode('\n'), codeCursor);
        await wait(260);
      }
      codeCursor.remove();
      const bigCursor = wordLine.querySelector('.loader-cursor');
      bigCursor.style.visibility = '';
      await wait(200);

      const letters = [];
      for (const letter of LOADER_WORD) {
        const span = document.createElement('span');
        span.className = 'loader-letter';
        span.textContent = letter;
        wordEl.append(span);
        letters.push(span);
        await wait(130);
      }
      await wait(300);
      bigCursor.style.visibility = 'hidden';
      await chomp(letters);
    }

    // The chomper crosses the word and eats each letter as it passes
    async function chomp(letters) {
      const chomper = wordLine.querySelector('.chomper');
      const size = chomper.offsetWidth;
      const from = -size * 1.3;
      const to = wordLine.offsetWidth + size * 0.5;
      chomper.style.visibility = 'visible';

      const run = chomper.animate(
        [{ transform: `translate(${from}px, -50%)` }, { transform: `translate(${to}px, -50%)` }],
        { duration: 1700, easing: 'linear', fill: 'forwards' }
      );

      const lineLeft = wordLine.getBoundingClientRect().left;
      const centres = letters.map((l) => {
        const r = l.getBoundingClientRect();
        return r.left - lineLeft + r.width * 0.45;
      });

      await new Promise((resolve) => {
        (function frame() {
          const mouth = chomper.getBoundingClientRect().right - lineLeft - size * 0.2;
          centres.forEach((c, i) => {
            if (mouth >= c) letters[i].classList.add('is-eaten');
          });
          if (run.playState === 'finished') resolve();
          else requestAnimationFrame(frame);
        })();
      });
      await wait(150);
    }

    const timeout = wait(MAX_MS - (performance.now() - start));

    return Promise.race([Promise.all([typeScript(), pageLoaded]), timeout]).then(() => {
      // Centre the closing "bite" on the chomper (or the screen centre if it never appeared)
      const chomper = loader.querySelector('.chomper');
      const box = chomper && getComputedStyle(chomper).visibility === 'visible'
        ? chomper.getBoundingClientRect()
        : null;
      if (box) {
        loader.style.setProperty('--bx', `${box.left + box.width / 2}px`);
        loader.style.setProperty('--by', `${box.top + box.height / 2}px`);
      }
      loader.classList.add('is-done');
      document.documentElement.style.overflow = '';
      loader.addEventListener('animationend', (e) => {
        if (e.animationName === 'loader-bite') loader.remove();
      });
      setTimeout(() => loader.remove(), 1600); // in case animationend never fires
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     1. NAVBAR — scroll class + hamburger
  ═══════════════════════════════════════════════════════════════ */
  function initNavbar() {
    const navbar      = document.querySelector('.navbar-custom');
    const hamburger   = document.querySelector('.hamburger');
    const mobileNav   = document.querySelector('.nav-mobile');
    const mobileLinks = document.querySelectorAll('.nav-mobile a');

    if (!navbar) return;

    // Scrolled class
    const scrollHandler = () => {
      navbar.classList.toggle('scrolled', window.scrollY > 40);
    };
    window.addEventListener('scroll', scrollHandler, { passive: true });
    scrollHandler(); // initial check

    // Hamburger toggle
    if (hamburger && mobileNav) {
      const setMenu = (isOpen) => {
        hamburger.classList.toggle('open', isOpen);
        hamburger.setAttribute('aria-expanded', String(isOpen));
        mobileNav.classList.toggle('open', isOpen);
        mobileNav.inert = !isOpen;
        document.body.style.overflow = isOpen ? 'hidden' : '';
        if (window.__lenis) { if (isOpen) window.__lenis.stop(); else window.__lenis.start(); }
      };

      hamburger.addEventListener('click', () => {
        setMenu(!hamburger.classList.contains('open'));
      });

      // Close when a mobile link is clicked
      mobileLinks.forEach((link) => {
        link.addEventListener('click', () => setMenu(false));
      });

      // Close on Escape
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && hamburger.classList.contains('open')) {
          setMenu(false);
          hamburger.focus();
        }
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     2. HERO ENTRANCE ANIMATION (GSAP Timeline)
  ═══════════════════════════════════════════════════════════════ */
  function initHeroAnimation(pageRevealed) {
    gsap.set(['.hero-label', '.hero-tagline', '.hero-ctas'], { opacity: 0, y: 30 });
    gsap.set('.player-card', { opacity: 0, y: 40 });
    gsap.set(['.sysbar', '.tpanel'], { opacity: 0, y: 20 });
    gsap.set('.hero-name', { opacity: 1 }); // parent visible
    gsap.set('.hero-name .name-line span', { yPercent: 110 });

    // Hold the entrance until the loader has started sliding away
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' }, paused: true });
    pageRevealed.then(() => gsap.delayedCall(0.25, () => tl.play()));

    tl.to('.hero-label', { opacity: 1, y: 0, duration: 0.8 })
      .to('.hero-name .name-line span', {
        yPercent: 0,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.12,
      }, '-=0.5')
      .to('.hero-tagline', { opacity: 1, y: 0, duration: 0.8 }, '-=0.6')
      .to('.hero-ctas',    { opacity: 1, y: 0, duration: 0.7 }, '-=0.5')
      .to('.player-card', { opacity: 1, y: 0, duration: 1, ease: 'expo.out' }, 0.5)
      .to('.sysbar', { opacity: 1, y: 0, duration: 0.8 }, 0.2)
      .to('.tpanel', { opacity: 1, y: 0, duration: 0.9, ease: 'expo.out', stagger: 0.08 }, 0.9)
      .add(() => document.querySelector('.player-card').classList.add('is-glint'), 1.2);
  }

  /* ═══════════════════════════════════════════════════════════════
     2b. PORTRAIT CARD — "weighted" 3D tilt
     The part of the card under the cursor sinks away, as if the
     cursor were pressing on it.
  ═══════════════════════════════════════════════════════════════ */
  function initCardTilt() {
    const card = document.querySelector('.player-card');
    if (!card || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const MAX_TILT = 12; // degrees at the very edge
    gsap.set(card, { transformPerspective: 900 });

    const tiltX = gsap.quickTo(card, 'rotationX', { duration: 0.5, ease: 'power3.out' });
    const tiltY = gsap.quickTo(card, 'rotationY', { duration: 0.5, ease: 'power3.out' });
    const press = gsap.quickTo(card, 'scale',     { duration: 0.4, ease: 'power3.out' });

    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;   // 0 → 1
      const py = (e.clientY - r.top) / r.height;   // 0 → 1
      // Side under the cursor goes back into the screen
      tiltY((px - 0.5) * 2 * MAX_TILT);
      tiltX(-(py - 0.5) * 2 * MAX_TILT);
      press(0.985);
    });

    card.addEventListener('pointerleave', () => {
      tiltX(0);
      tiltY(0);
      press(1);
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     2c. HOLO CARD — the foil follows the cursor; click, tap or the
     Flip button turns the card over to its stats (live from GitHub)
     and "Press start", which unlocks the hidden game (js/game.js).
     Works without GSAP and with reduced motion (it flips instantly).
  ═══════════════════════════════════════════════════════════════ */
  function initPlayerCard() {
    const card = document.querySelector('.player-card');
    if (!card) return;
    const front = card.querySelector('.card-front');
    const back = card.querySelector('.card-back');
    const flipBtn = front.querySelector('.card-flip');
    const backButtons = back.querySelectorAll('button');

    function setFlipped(flipped) {
      card.classList.toggle('is-flipped', flipped);
      flipBtn.setAttribute('aria-pressed', String(flipped));
      front.setAttribute('aria-hidden', String(flipped));
      back.setAttribute('aria-hidden', String(!flipped));
      flipBtn.tabIndex = flipped ? -1 : 0;
      backButtons.forEach((b) => { b.tabIndex = flipped ? 0 : -1; });
    }

    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-unlock-game]')) return; // game.js handles it
      const wasFlipped = card.classList.contains('is-flipped');
      setFlipped(!wasFlipped);
      // Keep keyboard focus on the side you can see
      if (e.target.closest('.card-flip')) (wasFlipped ? flipBtn : back.querySelector('.card-flip')).focus();
    });

    // Foil position, as percentages of the card
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${((e.clientX - r.left) / r.width) * 100}%`);
      card.style.setProperty('--my', `${((e.clientY - r.top) / r.height) * 100}%`);
    });

    // Live numbers from js/live-stats.js
    const fill = (d) => {
      if (!d) return;
      card.querySelectorAll('[data-card]').forEach((el) => {
        const v = d[el.dataset.card];
        if (v !== undefined && v !== null) el.textContent = v;
      });
    };
    fill(window.__liveStats);
    document.addEventListener('livestats', (e) => fill(e.detail));
  }

  /* ═══════════════════════════════════════════════════════════════
     3. SCROLL-TRIGGERED REVEALS
  ═══════════════════════════════════════════════════════════════ */
  function initScrollAnimations() {
    // Generic fade-up for every .reveal element, batched so siblings stagger
    ScrollTrigger.batch('.reveal', {
      start: 'top 88%',
      once: true,
      onEnter: (batch) => gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
        overwrite: true,
      }),
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     3b. PROJECT SHOWCASE — pin the section and scroll sideways.
     Only when the window is wide enough AND tall enough for every
     project to fit; otherwise the panels stack and scroll normally,
     so nothing is ever cut off.
  ═══════════════════════════════════════════════════════════════ */
  function initProjectShowcase() {
    const section  = document.querySelector('.showcase');
    const track    = section && section.querySelector('.showcase-track');
    const progress = section && section.querySelector('.showcase-progress span');
    if (!track) return;

    const root = document.documentElement;
    let tween = null;

    // Does each project's text fit between the header and the progress bar?
    // (has-hscroll must be on while measuring)
    const everyPanelFits = () =>
      gsap.utils.toArray('.project-panel', track).every((panel) => {
        const cs = getComputedStyle(panel);
        const room = window.innerHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
        return panel.querySelector('.project-body').offsetHeight <= room;
      });

    function build() {
      const distance = () => track.scrollWidth - window.innerWidth;
      const panels = gsap.utils.toArray(track.children);

      // Snap points: each panel lined up with the left edge (as a 0–1 progress)
      const snapPoints = () => panels.map((p) => Math.min(1, p.offsetLeft / distance()));

      tween = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          trigger: section,
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: true,
          scrub: 0.8,
          refreshPriority: 1, // may be built after the triggers further down the page
          // Snapping fights smooth scrolling, so panels only snap without it
          snap: window.__lenis ? false : {
            snapTo: (value) => gsap.utils.snap(snapPoints(), value),
            duration: { min: 0.25, max: 0.7 },
            delay: 0.12,
            ease: 'power2.inOut',
          },
          invalidateOnRefresh: true,
          onUpdate: (self) => { if (progress) progress.style.transform = `scaleX(${self.progress})`; },
        },
      });
    }

    function teardown() {
      tween.scrollTrigger && tween.scrollTrigger.kill(true);
      tween.kill();
      tween = null;
      gsap.set(track, { clearProps: 'transform' });
    }

    function sync() {
      const wide = window.matchMedia('(min-width: 961px)').matches;
      root.classList.toggle('has-hscroll', wide);
      const pin = wide && everyPanelFits();
      root.classList.toggle('has-hscroll', pin);

      if (pin === Boolean(tween)) return;
      if (pin) build(); else teardown();
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    }

    sync();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(sync);
    window.addEventListener('load', sync);

    let timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(sync, 200);
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     5. ACTIVE NAV LINK HIGHLIGHTING
  ═══════════════════════════════════════════════════════════════ */
  function initActiveNav() {
    const sections = document.querySelectorAll('section[id]');
    const navLinks = document.querySelectorAll('.nav-links a[href^="#"]');
    if (!sections.length || !navLinks.length || !('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          navLinks.forEach((link) => {
            link.classList.toggle('is-active', link.getAttribute('href') === `#${entry.target.id}`);
          });
        });
      },
      { rootMargin: '-40% 0px -55% 0px' }
    );

    sections.forEach((s) => observer.observe(s));
  }

  /* ═══════════════════════════════════════════════════════════════
     6. FOOTER CLOCK — live local time in Bengaluru
  ═══════════════════════════════════════════════════════════════ */
  function initLocalTime() {
    const els = document.querySelectorAll('.local-time');
    if (!els.length || !window.Intl) return;

    const fmt = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });

    const tick = () => {
      const now = new Date();
      els.forEach((el) => {
        el.textContent = fmt.format(now).toUpperCase();
        el.dateTime = now.toISOString();
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  /* ═══════════════════════════════════════════════════════════════
     7. SMOOTH SCROLLING (Lenis) — wheel and trackpad glide to a stop;
     touch screens keep their own native scrolling
  ═══════════════════════════════════════════════════════════════ */
  function initSmoothScroll(pageRevealed) {
    if (typeof Lenis === 'undefined') return null;

    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    window.__lenis = lenis;

    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);

    // Hold still while the loader is up
    lenis.stop();
    pageRevealed.then(() => lenis.start());

    // In-page links glide too, landing just below the fixed header
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute('href');
      const target = id === '#' ? null : document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      const offset = id === '#hero' ? 0 : -(document.querySelector('.navbar-custom')?.offsetHeight || 0);
      lenis.scrollTo(target, { offset, duration: 1.2 });
      history.replaceState(null, '', id);
    });

    return lenis;
  }

  /* ═══════════════════════════════════════════════════════════════
     8. HERO — the name drifts up line by line as you scroll away,
     while the card hangs back and the signature behind it drifts
  ═══════════════════════════════════════════════════════════════ */
  function initHeroParallax() {
    const hero = document.querySelector('#hero');
    if (!hero) return;
    const scrub = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };

    gsap.to('.hero-name .name-line', {
      y: (i) => -(i + 1) * 45,
      ease: 'none',
      scrollTrigger: scrub,
    });
    gsap.to(['.hero-tagline', '.hero-ctas'], { y: -40, ease: 'none', scrollTrigger: { ...scrub } });
    gsap.to('.hero-right', { y: 90, ease: 'none', scrollTrigger: { ...scrub } });
    // GSAP owns the signature's transform from here: centre it with percentages
    // (the CSS translate is only for when GSAP isn't running)
    gsap.set('.hero-sig', { translate: 'none', x: 0, y: 0, xPercent: -50, yPercent: -50 });
    gsap.to('.hero-sig', { y: -70, rotation: -3, ease: 'none', scrollTrigger: { ...scrub } });
  }

  /* ═══════════════════════════════════════════════════════════════
     9. BIG TITLES — each word slides up into view the first time the
     title comes on screen
  ═══════════════════════════════════════════════════════════════ */
  function splitWords(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.append(part); return; }
        const outer = document.createElement('span');
        outer.className = 'split-word';
        const inner = document.createElement('span');
        inner.textContent = part;
        outer.append(inner);
        frag.append(outer);
      });
      node.replaceWith(frag);
    });
    return el.querySelectorAll('.split-word > span');
  }

  function initTitleReveals() {
    document.querySelectorAll('.section-title').forEach((title) => {
      const words = splitWords(title);
      const inPinnedTrack = title.closest('.showcase');
      // Take over from the CSS starting offset (GSAP would otherwise read
      // it as a fixed pixel offset and leave the words pushed down)
      gsap.set(words, { y: 0, yPercent: 110 });
      gsap.to(words, {
        yPercent: 0,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.08,
        scrollTrigger: {
          trigger: inPinnedTrack ? inPinnedTrack : title,
          start: inPinnedTrack ? 'top 75%' : 'top 88%',
          once: true,
        },
      });
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     10. MARQUEE — a band of live numbers that drifts sideways, speeds
     up with your scrolling and follows its direction
  ═══════════════════════════════════════════════════════════════ */
  function initMarquee() {
    const band = document.querySelector('.marquee');
    const track = band && band.querySelector('.marquee-track');
    if (!track) return;

    // Live numbers from js/live-stats.js, whenever they arrive
    const fill = (d) => {
      if (!d) return;
      band.querySelectorAll('[data-mq]').forEach((el) => {
        const v = d[el.dataset.mq];
        if (v !== undefined && v !== null) el.textContent = v;
      });
    };
    fill(window.__liveStats);
    document.addEventListener('livestats', (e) => fill(e.detail));

    // Two copies side by side, so the loop is seamless
    const group = track.querySelector('.marquee-group');
    track.append(group.cloneNode(true));

    let x = 0;
    let dir = -1;
    let lastY = window.scrollY;
    gsap.ticker.add((time, deltaMs) => {
      const dt = Math.min(deltaMs, 50) / 1000;
      const dy = window.scrollY - lastY;
      lastY = window.scrollY;
      const velocity = dt ? dy / dt : 0; // px per second
      if (Math.abs(velocity) > 20) dir = velocity > 0 ? -1 : 1;
      const speed = 70 + Math.min(Math.abs(velocity) * 0.5, 1400);
      const width = group.offsetWidth;
      if (!width) return;
      x += dir * speed * dt;
      if (x <= -width) x += width;
      if (x > 0) x -= width;
      track.style.transform = `translate3d(${x}px, 0, 0)`;
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     11. SIGNATURE — written in behind the portrait as the page opens.
     The ink is a traced outline,
     revealed through a mask of pen lines (its centre lines, in writing
     order) that are drawn in one after another, like a pen moving
  ═══════════════════════════════════════════════════════════════ */
  function initSignature(pageRevealed) {
    const svg = document.querySelector('.hero-sig');
    if (!svg || !svg.querySelector('.sig-pen path')) return;

    const pens = [...svg.querySelectorAll('.sig-pen path')];
    const width = parseFloat(svg.dataset.pen) || 14;
    const lengths = pens.map((p) => p.getTotalLength());
    const total = lengths.reduce((a, b) => a + b, 0);
    const speed = total / 2.4; // units per second: about 2.4s of writing

    const pen = gsap.timeline({ paused: true });
    pens.forEach((p, i) => {
      const len = lengths[i] + 1;
      // Dash the line so all of it starts hidden, caps included
      gsap.set(p, { strokeDasharray: `${len} ${len + width * 2}`, strokeDashoffset: len + width });
      // Underline flourishes are quick flicks, not careful letters
      const fast = p.classList.contains('fl') ? 2.6 : 1;
      pen.to(p, {
        strokeDashoffset: 0,
        duration: Math.max(0.05, lengths[i] / speed / fast),
        ease: 'none',
      }, i ? '>0.025' : 0);
    });

    // Once the loader is gone and the card has landed, sign. Ease the whole
    // signature so the pen starts and finishes gently.
    pageRevealed.then(() => gsap.delayedCall(1.1, () =>
      gsap.to(pen, { progress: 1, duration: pen.duration(), ease: 'power1.inOut' })));
  }

  /* ═══════════════════════════════════════════════════════════════
     BOOT
  ═══════════════════════════════════════════════════════════════ */
  function boot() {
    const pageRevealed = initLoader();

    // A little something for whoever opens the console
    console.log(
      '%cA-A-ron!%c  You found the console. Try hovering my first name, or flip my card over. A game is hiding somewhere.',
      'font: 700 20px sans-serif; color: #FF8F3F;',
      'font: 13px sans-serif; color: #8C95A8;'
    );

    // These don't depend on GSAP
    initNavbar();
    initActiveNav();
    initLocalTime();
    initPlayerCard();

    if (reducedMotion) {
      revealStatic();
      return;
    }

    waitForGSAP(() => {
      gsap.registerPlugin(ScrollTrigger);

      initSmoothScroll(pageRevealed);
      initHeroAnimation(pageRevealed);
      initHeroParallax();
      initTitleReveals();
      initMarquee();
      initProjectShowcase();
      initCardTilt();
      initScrollAnimations();
      initSignature(pageRevealed);

      // Refresh ScrollTrigger after fonts/images load
      window.addEventListener('load', () => {
        ScrollTrigger.refresh();
      });
    }, revealStatic);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
