// Noise over the page, the cursor, and the way things arrive as you scroll.
(() => {
  const root = document.documentElement;

  // Noise: a small sheet of fine grain, shifted a few times a second
  const sheet = document.createElement("canvas"), g = sheet.getContext("2d");
  sheet.width = sheet.height = 160;
  const grainy = g.createImageData(160, 160);
  for (let k = 0; k < 160 * 160; k++) {
    const r = Math.random();
    grainy.data.set([84, 70, 140, r > 0.5 ? (r - 0.5) * 2 * 17 : 0], k * 4); // 17 of 255 is the strongest grain
  }
  g.putImageData(grainy, 0, 0);
  const noise = document.createElement("div");
  noise.className = "noise"; noise.setAttribute("aria-hidden", "true");
  noise.style.backgroundImage = `url(${sheet.toDataURL()})`;
  document.body.append(noise);

  if (still) return;

  // Arrivals, once each: titles are engraved, everything else just appears.
  // Nothing is hidden until the browser has said it's still below the screen, so a stalled script never hides words
  const PARTS = "main h1, main h2, main h3, main p, main .stones ol, main li, main dl, main table, main summary, main output, main .btn, main .etch, .pouch, .yard, .motto";
  const parts = [...document.querySelectorAll(PARTS)].filter((e) => !e.parentElement.closest(PARTS));
  const late = window.isOpen; // a slow connection: the first words can already be read, so leave them be
  Promise.resolve(window.opened).then(() => {
    let first = !!window.landed; // the first words arrive with the loader, so they are quicker
    const seen = new IntersectionObserver((list) => {
      for (const v of list) {
        const e = v.target;
        if (!v.isIntersecting) { if (v.boundingClientRect.top > 0 && !live.paused) e.classList.add("wait"); continue; }
        seen.unobserve(e);
        e.classList.remove("wait");
        if (live.paused || (first && late)) continue;
        if (first) e.style.animationDuration = ".5s";
        e.classList.add(e.matches("h1, h2, .etch, .motto") ? "cut" : "come");
      }
      first = false;
    }, { rootMargin: "0px 0px -8% 0px" });
    parts.forEach((e) => seen.observe(e));
  });
  addEventListener("animationend", (e) => { if (e.animationName === "come" || e.animationName === "cut") { e.target.classList.remove("come", "cut"); e.target.style.animationDuration = ""; } });

  // Cursor: a short trail of dots that closes into a ring over anything you can click
  if (!matchMedia("(hover:hover) and (pointer:fine)").matches) return;
  const c = document.createElement("canvas"), x = c.getContext("2d"), D = 4;
  c.className = "trail"; c.setAttribute("aria-hidden", "true"); document.body.append(c);
  const COLOR = ["#D9D1F0", "#BEB2E8", "#8676C2"];
  let w, h, trail = [], at = null, hot = 0, busy = false;
  const fit = () => { w = c.width = Math.ceil(innerWidth / D); h = c.height = Math.ceil(innerHeight / D); };
  fit(); addEventListener("resize", fit);
  const frame = (now) => {
    x.clearRect(0, 0, w, h);
    trail = trail.filter((p) => now - p.t < 420);
    for (const p of trail) {
      const f = 1 - (now - p.t) / 420, r = 2.6 * f;
      for (let j = Math.floor(p.y - 3); j <= p.y + 3; j++) for (let i = Math.floor(p.x - 3); i <= p.x + 3; i++) {
        if (i < 0 || j < 0 || Math.hypot(i - p.x, j - p.y) > r || f * 0.8 < bayer[j % 8][i % 8] / 64) continue;
        x.fillStyle = COLOR[f > 0.75 ? 2 : f > 0.4 ? 1 : 0]; x.fillRect(i, j, 1, 1);
      }
    }
    const over = at && at.on ? 1 : 0;
    hot += (over - hot) * 0.25;
    if (at && hot > 0.05) {
      x.fillStyle = COLOR[2];
      const r = 4 + 3 * hot;
      for (let k = 0; k < 16; k++) { const a = (k / 16) * 6.283 + now / 900; if (k / 16 < hot) x.fillRect(Math.round(at.x + r * Math.cos(a)), Math.round(at.y + r * Math.sin(a)), 1, 1); }
    }
    busy = trail.length > 0 || hot > 0.05;
    if (busy) requestAnimationFrame(frame);
  };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || live.paused) return;
    const px = e.clientX / D, py = e.clientY / D, old = at || { x: px, y: py }, n = Math.min(12, Math.ceil(Math.hypot(px - old.x, py - old.y) / 2)), t = performance.now();
    for (let k = 1; k <= n; k++) trail.push({ x: old.x + ((px - old.x) * k) / n, y: old.y + ((py - old.y) * k) / n, t });
    at = { x: px, y: py, on: e.target instanceof Element && !!e.target.closest("a, button:not(:disabled), summary, .grab") };
    if (!busy) { busy = true; requestAnimationFrame(frame); }
  }, { passive: true });
  root.addEventListener("pointerleave", () => { if (at) at.on = false; });
})();
