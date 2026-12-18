// Forgebase website enhancement (first-party, no dependencies, no network, no storage, no eval, no HTML injection: text only).
// Every page works without it. On all pages: menus, the header background, the heat of the steel and the settings sections. On the home pages also the moving phone;
// without it the phone stands in the hero and the chapters show their screens inline.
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
  const menus = [...document.querySelectorAll('details.menu, details.langs, details.drop')];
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
  document.addEventListener('click', (e) => { if (!menus.some((d) => d.contains(e.target))) closeAll(); });

  const header = () => root.classList.toggle('scrolled', scrollY > 24);
  addEventListener('scroll', header, { passive: true });
  header();

  // Settings sections: native details elements; this only animates them. The open state is the class, [open] follows the animation.
  document.querySelectorAll('.fold').forEach((d) => {
    const body = d.querySelector('.fold-body'), pane = d.closest('.settings');
    d.querySelector('summary').addEventListener('click', (e) => {
      e.preventDefault();
      const open = !d.classList.contains('shown');
      if (open) { d.open = true; body.getBoundingClientRect(); } // lay out the closed state first, so there is something to animate from
      d.classList.toggle('shown', open);
      Promise.allSettled(body.getAnimations().map((a) => a.finished)).then(() => {
        if (d.classList.contains('shown') !== open || body.getAnimations().length) return; // reversed meanwhile
        if (!open) { d.open = false; return; }
        // Bring the opened rows into the phone's view, never the page.
        const gap = d.previousElementSibling.offsetHeight, over = d.offsetTop + d.offsetHeight + gap - pane.scrollTop - pane.clientHeight;
        if (over > 0) pane.scrollTo({ top: pane.scrollTop + Math.min(over, d.offsetTop - pane.scrollTop - gap), behavior: reduce.matches ? 'auto' : 'smooth' });
      });
    });
  });

  // Living Steel: cold at the top, hotter with every chapter, and back again on the way up. The heat is a function of the scroll
  // position, so a reload in the middle of the page shows the same state. The glowing layers load on the first scroll.
  const forge = $('.forge'), hot = [forge, ...document.querySelectorAll('.device')], glow = document.createElement('i');
  const zones = [...forge.querySelectorAll('[data-src]')];
  const rows = [...forge.querySelectorAll('.zone')], LIT = [0, 0.1, 0.25, 0.42, 0.58]; // where each ramp in home.css starts
  let level = '', marks = [], temp = 0, lit = null, steelRaf = 0, steelLast = 0;
  const plan = () => {
    const end = Math.max(1, root.scrollHeight - innerHeight);
    marks = [[0, 0], ...[...document.querySelectorAll('[data-heat]')].map((c) => [c.getBoundingClientRect().top + scrollY - innerHeight / 2, +c.dataset.heat])];
    if (marks.length === 1) marks.push([end, 0.7]); // feature pages: one slow rise to the end
  };
  const heatAt = (y) => {
    const i = marks.findIndex(([at]) => at > y);
    if (i < 1) return marks.at(-1)[1];
    const [a, from] = marks[i - 1], [b, to] = marks[i];
    return mix(from, to, clamp((y - a) / (b - a)));
  };
  const steel = (now) => {
    steelRaf = 0;
    if (!lit) {
      if (scrollY <= 0) return;
      zones.forEach((z) => { z.src = z.dataset.src; });
      lit = Promise.allSettled(zones.map((z) => z.decode())).then(() => { lit = true; heat(); });
    }
    if (lit !== true) return;
    const goal = heatAt(scrollY), step = goal - temp;
    temp = Math.abs(step) < 0.002 ? goal : temp + step * (1 - Math.exp(-Math.min(64, now - steelLast) / 180));
    steelLast = now;
    // In steps of 1 %: not visible, but most scroll frames then repaint nothing.
    const shown = (Math.round(temp * 100) / 100).toFixed(2);
    if (shown !== level) {
      level = shown;
      hot.forEach((e) => e.style.setProperty('--heat', level));
      glow.style.opacity = level;
      // Seams that are still dark do not breathe (and cost nothing).
      rows.forEach((z, i) => z.classList.toggle('asleep', temp <= LIT[i]));
    }
    if (temp !== goal) heat();
  };
  const heat = () => { if (!steelRaf) steelRaf = requestAnimationFrame(steel); };
  plan();
  heat();
  // The seams hold their breath while the page moves: this keeps scrolling smooth on weak graphics hardware.
  let rest = 0;
  addEventListener('scroll', () => { forge.classList.add('still'); clearTimeout(rest); rest = setTimeout(() => forge.classList.remove('still'), 200); heat(); }, { passive: true });
  new ResizeObserver(() => { plan(); heat(); }).observe(document.body);

  const story = $('.story'), device = $('.device');
  const slots = { hero: $('.slot-hero'), story: $('.slot-story'), final: $('.slot-final') };
  if (!story || !device || !slots.story || !slots.final) return;
  const heroCopy = $('.hero-copy'), stage = story.querySelector('.stage');

  // ONE phone: it leaves the hero slot for a fixed layer and is placed every frame between three empty slots
  // (hero → story stage → download). When a transition is complete it sits exactly on its slot, so it scrolls natively.
  const layer = document.createElement('div');
  layer.className = 'phone-layer';
  const shadow = document.createElement('i');
  glow.className = 'p-glow'; shadow.className = 'p-shadow'; shadow.style.opacity = '0.65';
  layer.append(glow, shadow, device);
  story.after(layer); // right after the chapters, so Tab reaches the settings in the phone after the privacy text

  // Screens, in page order (hero first, emblem panel last), built from the chapters' own images and loaded once the visitor starts
  // to scroll. A screen is shown only when its image is decoded; until then (or if it fails) the previous one stays, so the
  // display is never empty. Mobile CSS slides the new screen over the old one (.prev stays underneath, .left = before the
  // current one), so two screens are never blended.
  const screen = device.querySelector('.screen'), heroShot = screen.querySelector('.shot');
  const image = (src) => { const i = document.createElement('img'); i.alt = ''; i.dataset.src = src; return i; };
  const final = document.createElement('div');
  final.className = 'final';
  final.append(image($('.download-mark').getAttribute('src')));
  const steps = [...document.querySelectorAll('[data-screen]')];
  const panes = steps.map((s) => {
    if (s.dataset.screen === 'final') return final;
    if (s.dataset.screen === 'home') return heroShot;
    const still = s.querySelector('.static-shot'), settings = still.classList.contains('settings');
    const pane = settings ? still : image(still.getAttribute('src'));
    pane.className = settings ? 'shot settings' : 'shot';
    pane.inert = settings;
    return pane;
  });
  screen.prepend(...panes);
  const imgOf = (p) => (p.tagName === 'IMG' ? p : p.querySelector('img'));
  let loaded = false;
  const load = () => { loaded = true; panes.forEach((p) => { const i = imgOf(p); if (!i) return; if (i.dataset.src) i.src = i.dataset.src; i.decode().catch(() => {}); }); };
  const cap = document.createElement('p');
  cap.className = 'stage-cap';
  stage.append(cap);
  const firsts = new Set([...story.querySelectorAll('.chapter')].map((c) => c.querySelector('.step')));
  let current = null, wanted = null, onPane = heroShot;
  const apply = (step) => {
    const pane = panes[steps.indexOf(step)], image = imgOf(pane);
    if (image && (!image.complete || !image.naturalWidth)) { image.decode().then(() => { if (wanted === step) apply(step); }, () => {}); return; }
    current = step;
    if (pane !== onPane) {
      const at = panes.indexOf(pane), prev = onPane;
      panes.forEach((p, i) => { p.classList.toggle('on', p === pane); p.classList.toggle('prev', p === prev); p.classList.toggle('left', i < at && p !== prev); if (!imgOf(p)) p.inert = p !== pane; });
      onPane = pane;
    }
    cap.textContent = step.querySelector('figcaption')?.textContent ?? '';
  };
  const show = (step) => { if (step !== wanted) { wanted = step; if (step !== current) apply(step); } };
  // Desktop: the step nearest the viewport centre. Portrait mobile: the last step whose caption crossed the reading line
  // in the text area below the phone.
  const pick = (vh, line) => {
    let best = steps[0], dist = Infinity;
    for (const s of steps) {
      // A chapter's first screen already appears when its heading reaches the line.
      if (line !== undefined) { if ((firsts.has(s) ? s.closest('.chapter') : s).getBoundingClientRect().top <= line) best = s; continue; }
      const r = s.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < dist) { dist = d; best = s; }
    }
    show(best);
  };
  // Portrait mobile: text that scrolls up to the phone fades out before it reaches it (never on top of the screen).
  const texts = [...story.querySelectorAll('.chapter-head > *, .step figcaption')];
  const fadeTexts = (limit) => texts.forEach((e) => {
    const o = limit === null ? '' : clamp((e.getBoundingClientRect().top - limit) / 56).toFixed(2);
    if (e.style.opacity !== o) { e.style.opacity = o; e.classList.toggle('gone', o === '0.00'); }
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
    if (!loaded && y > 0) load();
    // One progress model in document coordinates: a = hero → story (until the stage sticks). c = story → download is a switch
    // halfway, where both slots are off screen (faded near it for very tall windows), so the phone never crosses the text.
    const stickY = st.top + y, releaseY = st.bottom + y - vh, landY = rf.top + rf.height / 2 + y - vh / 2;
    const mid = (releaseY + landY) / 2, c = y > mid ? 1 : 0;
    const target = clamp(y / Math.max(1, stickY));
    // Light smoothing (time constant 70 ms) so fast flicks and jumps glide without trailing the visitor.
    if (still) cur = Math.round(target);
    else if (cur === null) cur = target;
    else cur += (target - cur) * (1 - Math.exp(-Math.min(64, now - last) / 70));
    last = now;
    const a = ease(cur);
    layer.style.opacity = clamp(Math.abs(y - mid) / (vh * 0.25)).toFixed(2);

    // Position follows the linear progress (the slots move with the page, so the phone holds steady on screen);
    // size and angle follow the eased progress (soft start and landing).
    const box = c ? center(rf) : between(center(rh), center(rs), cur);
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
    forge.style.transform = still ? '' : `translate3d(0, ${(-Math.min(y * 0.04, 90)).toFixed(1)}px, 0)`;
    if (stack.matches) {
      const limit = Math.max(rs.bottom, box.y + h / 2) + 8; // text fades out above this line (just below the phone)
      fadeTexts(limit);
      pick(vh, limit + (vh - limit) * 0.55);
    } else { fadeTexts(null); pick(vh, mobile ? vh * 0.6 : undefined); } // landscape phones: caption crosses 60 % of the view

    if (Math.abs(target - cur) > 0.0005) request();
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
