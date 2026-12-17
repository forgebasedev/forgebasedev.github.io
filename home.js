// Forgebase homepage enhancement (first-party, no dependencies, no network, no storage, no eval, no HTML injection: text only).
// Without it the page is complete: the phone stands in the hero, chapters show their screens inline, the header is static.
(() => {
  const root = document.documentElement;
  root.classList.replace('no-js', 'js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // Below 960 px the phone is one flat plane (no stacked 3D slabs, small angles); portrait = phone above the text.
  const small = matchMedia('(max-width: 959px)'), stack = matchMedia('(max-width: 959px) and (orientation: portrait)');
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const $ = (s) => document.querySelector(s);

  // Pause decorative animations while the tab is hidden; redraw on return (the scroll position may have changed).
  document.addEventListener('visibilitychange', () => { root.classList.toggle('paused', document.hidden); if (!document.hidden) request(); });

  // Menus: close on link choice, Escape and outside click (details/summary works without this).
  const menus = [...document.querySelectorAll('details.menu, details.langs')];
  const closeAll = (except) => menus.forEach((d) => { if (d !== except) d.open = false; });
  menus.forEach((d) => {
    d.addEventListener('toggle', () => { if (d.open) closeAll(d); });
    d.addEventListener('click', (e) => { if (e.target.closest('a')) d.open = false; });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = menus.find((d) => d.open);
    if (open) { open.open = false; open.querySelector('summary').focus(); }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('details')) closeAll(); });

  const story = $('.story'), device = $('.device');
  const slots = { hero: $('.slot-hero'), story: $('.slot-story'), final: $('.slot-final') };
  if (!story || !device || !slots.story || !slots.final) return;
  const heroCopy = $('.hero-copy'), forge = $('.forge'), stage = story.querySelector('.stage');

  // ONE phone: it leaves the hero slot for a fixed layer and is placed every frame between three empty slots
  // (hero → story stage → download). When a transition is complete it sits exactly on its slot, so it scrolls natively.
  const layer = document.createElement('div');
  layer.className = 'phone-layer';
  const glow = document.createElement('i'), shadow = document.createElement('i');
  glow.className = 'p-glow'; shadow.className = 'p-shadow'; shadow.style.opacity = '0.65';
  layer.append(glow, shadow, device);
  document.body.append(layer);

  // Screens, in story order (the emblem panel last). A screen is shown only once its image is decoded; until then (or if it
  // fails) the previous one stays, so the display is never empty. Mobile CSS slides the new screen over the old one
  // (.prev stays underneath, .left = before the current one), so two screens are never blended.
  const screen = device.querySelector('.screen');
  const panes = [...screen.querySelectorAll('.shot'), screen.querySelector('.final')];
  const paneOf = (id) => (id === 'final' ? panes.at(-1) : panes.find((p) => (p.dataset.screen ?? p.getAttribute('src')?.replace(/^.*\/|\.webp$/g, '')) === id));
  const imgsOf = (p) => (p.tagName === 'IMG' ? [p] : [...p.querySelectorAll('img')]);
  const ready = (p) => imgsOf(p).every((i) => i.complete && i.naturalWidth > 0);
  panes.forEach((p) => imgsOf(p).forEach((i) => { i.loading = 'eager'; i.decode().catch(() => {}); }));
  // The settings pane unfolds with the scroll position inside its own (tall) step: first "Your data", then "Legal & privacy".
  const unfold = screen.querySelector('.unfold');
  const unfoldStep = unfold && story.querySelector(`.step[data-screen="${unfold.dataset.screen}"]`);
  const cap = document.createElement('p');
  cap.className = 'stage-cap';
  stage.append(cap);
  const steps = [...story.querySelectorAll('.step')];
  const firsts = new Set([...story.querySelectorAll('.chapter')].map((c) => c.querySelector('.step')));
  let current = null, wanted = null, onPane = panes[0];
  const apply = (step) => {
    const pane = paneOf(step.dataset.screen);
    if (!pane) return;
    if (!ready(pane)) { Promise.all(imgsOf(pane).map((i) => i.decode())).then(() => { if (wanted === step) apply(step); }, () => {}); return; }
    current = step;
    if (pane !== onPane) {
      const at = panes.indexOf(pane), prev = onPane;
      panes.forEach((p, i) => { p.classList.toggle('on', p === pane); p.classList.toggle('prev', p === prev); p.classList.toggle('left', i < at && p !== prev); });
      onPane = pane;
    }
    cap.textContent = step.querySelector('figcaption')?.textContent ?? '';
    const chapter = step.closest('.chapter');
    story.querySelectorAll('.chapter').forEach((c) => c.classList.toggle('active', c === chapter));
    root.style.setProperty('--heat', chapter.dataset.heat);
  };
  const show = (step) => { if (step !== wanted) { wanted = step; if (step !== current) apply(step); } };
  // Desktop: the step nearest the viewport centre. Portrait mobile: the last step whose caption crossed the reading line
  // in the text area below the phone.
  const pick = (vh, line) => {
    let best = steps[0], dist = Infinity;
    for (const s of steps) {
      const r = s.getBoundingClientRect();
      // A chapter's first screen already appears when its heading reaches the line.
      if (line !== undefined) { if ((firsts.has(s) ? s.closest('.chapter').getBoundingClientRect().top : r.top) <= line) best = s; continue; }
      const d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < dist) { dist = d; best = s; }
    }
    show(best);
  };
  // Portrait mobile: text that scrolls up to the phone fades out before it reaches it (never on top of the screen).
  const texts = [...story.querySelectorAll('.chapter-head > *, .step figcaption')];
  const fadeTexts = (limit) => texts.forEach((e) => {
    const o = limit === null ? '' : clamp((e.getBoundingClientRect().top - limit) / 56).toFixed(2);
    if (e.style.opacity !== o) e.style.opacity = o;
  });

  // Poses [rotateX, rotateY, rotateZ] in degrees: three-quarter hero, frontal for reading, opposite angle at the end.
  const POSES = {
    desktop: { hero: [7, -24, 3], story: [2, -7, 0], final: [9, 20, -3] },
    mobile: { hero: [5, -12, 1.5], story: [0, 0, 0], final: [5, 10, -1.5] },
  };
  const ASPECT = 1000 / 470; // device height / width (see .device in home.css)
  let base = 0, mobile = false, width = 0;
  const measure = () => {
    mobile = small.matches;
    // Render the device at its largest on-screen size so it is only ever scaled down (stays sharp). Only a real change
    // re-renders it: mobile toolbars resize the viewport while scrolling, the svh-based slots do not.
    const b = Math.ceil(Math.max(slots.hero.getBoundingClientRect().width, slots.story.getBoundingClientRect().width, slots.final.getBoundingClientRect().width));
    if (b !== base) { base = b; device.style.setProperty('--base', `${base}px`); }
  };

  const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width });
  const between = (p, q, t) => ({ x: mix(p.x, q.x, t), y: mix(p.y, q.y, t), w: mix(p.w, q.w, t) });
  let cur = null, last = 0, raf = 0;

  const frame = (now) => {
    raf = 0;
    const vh = innerHeight, y = scrollY, still = reduce.matches;
    const rh = slots.hero.getBoundingClientRect(), rs = slots.story.getBoundingClientRect(), rf = slots.final.getBoundingClientRect();
    const st = story.getBoundingClientRect();
    // One progress model in document coordinates: a = hero → story (until the stage sticks), c = story → download.
    const stickY = st.top + y, releaseY = st.bottom + y - vh, landY = rf.top + rf.height / 2 + y - vh / 2;
    const target = { a: clamp(y / Math.max(1, stickY)), c: clamp((y - releaseY) / Math.max(1, landY - releaseY)) };
    if (still) { target.a = Math.round(target.a); target.c = Math.round(target.c); }
    // u: 0 = settings closed when the step arrives, 1 = both sections open well before it leaves. Reduced motion: open.
    // Portrait mobile reads below the phone, so the step arrives lower in the view there. Desktop: the pane arrives at a
    // step top of 0.54–0.66 vh depending on the language's chapter text (zh shortest), so it starts closed below that.
    if (unfoldStep) {
      const r = unfoldStep.getBoundingClientRect(), [from, span] = stack.matches ? [0.92, 0.75] : [0.45, 0.6];
      target.u = still ? 1 : clamp((vh * from - r.top) / (r.height * span));
    }
    // Light smoothing (time constant 70 ms) so fast flicks and jumps glide without trailing the visitor.
    if (!cur || still) cur = { ...target };
    else {
      const k = 1 - Math.exp(-Math.min(64, now - last) / 70);
      for (const key in cur) cur[key] += (target[key] - cur[key]) * k;
    }
    last = now;
    const a = ease(cur.a), c = ease(cur.c);
    if (unfold) { // "Your data" opens first, a short pause, then "Legal & privacy"; each chevron flips early in its opening
      const k1 = ease(clamp(cur.u / 0.45)), k2 = ease(clamp((cur.u - 0.55) / 0.45));
      for (const [name, v] of Object.entries({ '--k1': k1, '--k2': k2, '--h1': clamp(k1 * 4), '--h2': clamp(k2 * 4) })) {
        const s = v.toFixed(4);
        if (unfold.style.getPropertyValue(name) !== s) unfold.style.setProperty(name, s);
      }
    }

    // Position follows the linear progress (the slots move with the page, so the phone holds steady on screen);
    // size and angle follow the eased progress (soft start and landing).
    const box = between(between(center(rh), center(rs), cur.a), center(rf), cur.c);
    const w = mix(mix(rh.width, rs.width, a), rf.width, c);
    const P = POSES[mobile ? 'mobile' : 'desktop'];
    let [rx, ry, rz] = [0, 1, 2].map((i) => mix(mix(P.hero[i], P.story[i], a), P.final[i], c));
    // Desktop: alive but calm while reading, a slow sway of a few degrees. Mobile: steady.
    const sway = mobile ? 0 : a * (1 - c);
    ry += Math.sin(y / vh * 1.1) * 3 * sway;
    rx += Math.cos(y / vh * 0.8) * 1.2 * sway;
    if (still) rx = ry = rz = 0;
    device.style.transform = `translate3d(${(box.x - base / 2).toFixed(2)}px, ${(box.y - base * ASPECT / 2).toFixed(2)}px, 0) scale(${(w / base).toFixed(4)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    device.style.setProperty('--gl', `${(ry * 1.6).toFixed(1)}deg`);
    // Flat mobile phone: the back plate shifts towards the side that turns away, which reads as the body's thickness.
    if (mobile) {
      const t = base * 0.036, rad = Math.PI / 180;
      device.style.setProperty('--ex', `${(-t * Math.sin(ry * rad)).toFixed(2)}px`);
      device.style.setProperty('--ey', `${(t * Math.sin(rx * rad)).toFixed(2)}px`);
    }

    // Contact shadow under the phone and the warm light behind it.
    const h = w * ASPECT;
    shadow.style.transform = `translate3d(${(box.x - 50).toFixed(1)}px, ${(box.y + h * 0.5 + w * 0.06 - 10).toFixed(1)}px, 0) scale(${(w * 1.05 / 100).toFixed(3)}, ${(w * 0.22 / 20).toFixed(3)})`;
    glow.style.transform = `translate3d(${(box.x - 50).toFixed(1)}px, ${(box.y - 50).toFixed(1)}px, 0) scale(${(w * 2.4 / 100).toFixed(3)})`;

    // Hero copy steps back as it leaves; the steel drifts slightly behind everything (depth).
    if (heroCopy) {
      const r = heroCopy.getBoundingClientRect();
      const k = still ? 0 : clamp(-r.top / (r.height * 0.9));
      heroCopy.style.opacity = (1 - k).toFixed(3);
      heroCopy.style.transform = k ? `translate3d(0, ${(-k * 40).toFixed(1)}px, 0) scale(${(1 - k * 0.04).toFixed(3)})` : '';
    }
    if (forge) forge.style.transform = still ? '' : `translate3d(0, ${(-Math.min(y * 0.04, 90)).toFixed(1)}px, 0)`;
    root.classList.toggle('scrolled', y > 24);
    if (stack.matches) {
      const limit = Math.max(rs.bottom, box.y + h / 2) + 8; // text fades out above this line (just below the phone)
      fadeTexts(limit);
      pick(vh, limit + (vh - limit) * 0.35);
    } else { fadeTexts(null); pick(vh, mobile ? vh * 0.6 : undefined); } // landscape phones: caption crosses 60 % of the view

    const moving = Math.abs(target.a - cur.a) + Math.abs(target.c - cur.c) + Math.abs((target.u ?? 0) - (cur.u ?? 0)) > 0.0005;
    if (moving) request();
  };
  const request = () => { if (!raf) raf = requestAnimationFrame(frame); };
  // A width change (rotation, window resize) re-plans everything; a height-only change (mobile toolbar) just redraws.
  const relayout = () => { measure(); if (innerWidth !== width) { width = innerWidth; cur = null; } request(); };

  width = innerWidth;
  measure();
  frame(performance.now());
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', relayout, { passive: true });
  addEventListener('load', relayout);
  addEventListener('pageshow', relayout);
  new ResizeObserver(() => { measure(); request(); }).observe(document.body);
  reduce.addEventListener('change', () => { cur = null; relayout(); });
  stack.addEventListener('change', () => { cur = null; relayout(); });
})();
