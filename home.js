// Forgebase homepage enhancement (first-party, no dependencies, no network, no storage, no eval, no HTML injection: text only).
// Without it the page is complete: the phone stands in the hero, chapters show their screens inline, the header is static.
(() => {
  const root = document.documentElement;
  root.classList.replace('no-js', 'js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (v) => Math.min(1, Math.max(0, v));
  const ease = (t) => t * t * (3 - 2 * t);
  const mix = (a, b, t) => a + (b - a) * t;
  const $ = (s) => document.querySelector(s);

  // Pause decorative animations while the tab is hidden.
  document.addEventListener('visibilitychange', () => root.classList.toggle('paused', document.hidden));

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

  // ONE phone: it leaves the hero slot for a fixed 3D layer and is placed every frame between three empty slots
  // (hero → story stage → download). When a transition is complete it sits exactly on its slot, so it scrolls natively.
  const layer = document.createElement('div');
  layer.className = 'phone-layer';
  const glow = document.createElement('i'), shadow = document.createElement('i');
  glow.className = 'p-glow'; shadow.className = 'p-shadow';
  layer.append(glow, shadow, device);
  document.body.append(layer);

  // Screens: the story step nearest the viewport centre picks the screen (before the story: home, after it: the emblem).
  const screen = device.querySelector('.screen');
  const shots = new Map([...screen.querySelectorAll('.shot')].map((img) => [img.getAttribute('src').replace(/^.*\/|\.webp$/g, ''), img]));
  const final = screen.querySelector('.final');
  const cap = document.createElement('p');
  cap.className = 'stage-cap';
  stage.append(cap);
  const steps = [...story.querySelectorAll('.step')];
  let current = null;
  const show = (step) => {
    if (step === current) return;
    current = step;
    const id = step.dataset.screen;
    shots.forEach((img, key) => img.classList.toggle('on', key === id));
    final.classList.toggle('on', id === 'final');
    cap.textContent = step.querySelector('figcaption')?.textContent ?? '';
    const chapter = step.closest('.chapter');
    story.querySelectorAll('.chapter').forEach((c) => c.classList.toggle('active', c === chapter));
    root.style.setProperty('--heat', chapter.dataset.heat);
  };
  const pick = (vh) => {
    let best = steps[0], dist = Infinity;
    for (const s of steps) { const r = s.getBoundingClientRect(); const d = Math.abs(r.top + r.height / 2 - vh / 2); if (d < dist) { dist = d; best = s; } }
    show(best);
  };

  // Poses [rotateX, rotateY, rotateZ] in degrees: three-quarter hero, near-frontal for reading, opposite angle at the end.
  const POSES = {
    desktop: { hero: [7, -24, 3], story: [2, -7, 0], final: [9, 20, -3] },
    mobile: { hero: [8, -16, 2], story: [0, 0, 0], final: [9, 14, -2] },
  };
  const ASPECT = 1000 / 470; // device height / width (see .device in home.css)
  let base = 0, fill = 1, mobile = false;
  const measure = () => {
    // Full-screen only for portrait phones; in landscape the screen would be cropped to a strip.
    mobile = innerWidth < 960 && innerHeight > innerWidth;
    const sw = slots.story.getBoundingClientRect().width;
    // Mobile immersive: the screen (93.2 % of the width, 205.9 % of it in height) has to cover the viewport.
    fill = mobile && sw ? Math.max(innerWidth / (sw * 0.932), innerHeight / (sw * 2.059)) : 1;
    // Render the device at its largest on-screen size so it is only ever scaled down (stays sharp).
    base = Math.ceil(Math.max(slots.hero.getBoundingClientRect().width, sw * fill, slots.final.getBoundingClientRect().width));
    device.style.setProperty('--base', `${base}px`);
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
    const target = {
      a: clamp(y / Math.max(1, stickY)),
      c: clamp((y - releaseY) / Math.max(1, landY - releaseY)),
      imm: mobile ? Math.min(clamp((y - stickY) / (vh * 0.5)), clamp((releaseY - y) / (vh * 0.6))) : 0,
    };
    if (still) { target.a = Math.round(target.a); target.c = Math.round(target.c); target.imm = 0; }
    // Light smoothing (time constant 70 ms) so fast flicks and jumps glide without trailing the visitor.
    if (!cur || still) cur = { ...target };
    else {
      const k = 1 - Math.exp(-Math.min(64, now - last) / 70);
      for (const key in cur) cur[key] += (target[key] - cur[key]) * k;
    }
    last = now;
    const a = ease(cur.a), c = ease(cur.c), imm = ease(cur.imm);

    // Position follows the linear progress (the slots move with the page, so the phone holds steady on screen);
    // size and angle follow the eased progress (soft start and landing).
    const box = between(between(center(rh), center(rs), cur.a), center(rf), cur.c);
    const w = mix(mix(rh.width, rs.width, a), rf.width, c) * (1 + (fill - 1) * imm);
    const P = POSES[mobile ? 'mobile' : 'desktop'];
    let [rx, ry, rz] = [0, 1, 2].map((i) => mix(mix(P.hero[i], P.story[i], a), P.final[i], c));
    // Alive but calm while reading: a slow sway of a few degrees, none at full screen.
    const sway = a * (1 - c) * (1 - imm);
    ry += Math.sin(y / vh * 1.1) * 3 * sway;
    rx += Math.cos(y / vh * 0.8) * 1.2 * sway;
    if (still) rx = ry = rz = 0;
    device.style.transform = `translate3d(${(box.x - base / 2).toFixed(2)}px, ${(box.y - base * ASPECT / 2).toFixed(2)}px, 0) scale(${(w / base).toFixed(4)}) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
    device.style.setProperty('--gl', `${(ry * 1.6).toFixed(1)}deg`);

    // Contact shadow under the phone and the warm light behind it; both give way when the screen fills the view.
    const h = w * ASPECT, frameVis = 1 - imm;
    shadow.style.transform = `translate3d(${(box.x - 50).toFixed(1)}px, ${(box.y + h * 0.5 + w * 0.06 - 10).toFixed(1)}px, 0) scale(${(w * 1.05 / 100).toFixed(3)}, ${(w * 0.22 / 20).toFixed(3)})`;
    shadow.style.opacity = (0.65 * frameVis).toFixed(3);
    glow.style.transform = `translate3d(${(box.x - 50).toFixed(1)}px, ${(box.y - 50).toFixed(1)}px, 0) scale(${(w * 2.4 / 100).toFixed(3)})`;
    glow.style.opacity = frameVis.toFixed(3);

    // Hero copy steps back as it leaves; the steel drifts slightly behind everything (depth).
    if (heroCopy) {
      const r = heroCopy.getBoundingClientRect();
      const k = still ? 0 : clamp(-r.top / (r.height * 0.9));
      heroCopy.style.opacity = (1 - k).toFixed(3);
      heroCopy.style.transform = k ? `translate3d(0, ${(-k * 40).toFixed(1)}px, 0) scale(${(1 - k * 0.04).toFixed(3)})` : '';
    }
    if (forge) forge.style.transform = still ? '' : `translate3d(0, ${(-Math.min(y * 0.04, 90)).toFixed(1)}px, 0)`;
    root.classList.toggle('immersive', imm > 0.5);
    root.classList.toggle('scrolled', y > 24);
    pick(vh);

    const moving = Math.abs(target.a - cur.a) + Math.abs(target.c - cur.c) + Math.abs(target.imm - cur.imm) > 0.0005;
    if (moving) request();
  };
  const request = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const relayout = () => { measure(); cur = null; request(); };

  measure();
  frame(performance.now());
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', relayout, { passive: true });
  addEventListener('load', relayout);
  new ResizeObserver(() => { measure(); request(); }).observe(document.body);
  reduce.addEventListener('change', relayout);
})();
