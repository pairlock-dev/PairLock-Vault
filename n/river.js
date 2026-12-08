// A faint band of dots crosses the gap between two sections and joins them, in the style of the logo.
// It never runs behind text or drawings, and the middle of every section stays plain white.
// <section data-river="0.8"> means the band passes 80% across. Dots stir around the pointer and ring outward on a click.
// Sections with data-river-ascii turn the dots into tiny characters, from a dot up to the N.
const DOT = 4, TILE = 256;
const GLYPHS = [
  ["", "", "", "0001", "", "", ""],
  ["", "", "0001", "", "0001", "", ""],
  ["", "", "0001", "00111", "0001", "", ""],
  ["", "010001", "00101", "0001", "00101", "010001", ""],
  ["", "011111", "010001", "010001", "010001", "011111", ""],
  ["1110001", "1010001", "1010001", "1011101", "1000101", "1000101", "1000111"],
].map((g) => g.map((r) => r.padEnd(7, "0").slice(0, 7)).join(""));
const TONE = ["#F6E0E1", "#F2D4D4", "#EEC4C6"].map(u32);
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const river = { tiles: [], keep: [], stops: [], rings: [], w: 0 };
const bed = document.createElement("div");
bed.className = "river"; bed.setAttribute("aria-hidden", "true"); document.body.prepend(bed);

function survey() {
  const top = scrollY, W = document.documentElement.clientWidth, H = Math.round(document.querySelector("footer").getBoundingClientRect().bottom + top);
  river.w = Math.ceil(W / DOT); bed.style.height = H + "px";
  river.keep = []; river.stops = [];
  const add = (l, t, r, b) => river.keep.push([l / DOT, (t + top) / DOT, r / DOT, (b + top) / DOT]);
  for (const part of document.querySelectorAll("main > section")) {
    const texts = document.createTreeWalker(part, NodeFilter.SHOW_TEXT), range = document.createRange();
    while (texts.nextNode()) if (texts.currentNode.data.trim()) { range.selectNodeContents(texts.currentNode); for (const q of range.getClientRects()) if (q.width) add(q.left, q.top, q.right, q.bottom); }
    for (const e of part.querySelectorAll(".btn, .rom li, .next .ic, .dates li, fieldset, input, .sides, .qs summary")) { const q = e.getBoundingClientRect(); if (q.width) add(q.left, q.top, q.right, q.bottom); }
    for (const e of part.querySelectorAll(".art")) { const q = e.getBoundingClientRect(), m = 0.04; if (q.width) add(q.left + q.width * m, q.top + q.height * m, q.right - q.width * m, q.bottom - q.height * m); }
    const q = part.getBoundingClientRect(), x = part.dataset.river;
    if (x && W > 820 && !part.hidden) river.stops.push({ y: (q.top + top) / DOT, b: (q.bottom + top) / DOT, x: +x * river.w, a: "riverAscii" in part.dataset ? 1 : 0 });
  }
  // Two sections meet halfway across the space between them
  river.stops.forEach((c, i) => { const next = river.stops[i + 1]; if (next) c.b = next.y = (c.b + next.y) / 2; });
  const n = Math.ceil(H / DOT / TILE);
  while (river.tiles.length > n) river.tiles.pop().c.remove();
  while (river.tiles.length < n) river.tiles.push(tile(river.tiles.length));
  for (const t of river.tiles) { t.ready = false; if (t.on) t.draw(live.t); }
}
// Where the river is at height y: it holds a section's side, then crosses in the space between two sections
function course(y) {
  const s = river.stops;
  if (!s.length) return [river.w * 2, 0, 0];
  let i = 0;
  while (i < s.length - 1 && y > s[i].b) i++;
  const c = s[i], next = s[i + 1], prev = s[i - 1], up = prev ? y - c.y : 999, down = next ? c.b - y : 999;
  const [p, n, d] = up < down ? [prev, c, up] : [c, next || c, -down];
  const room = Math.min(p.b - p.y, n.b - n.y) / 2, cross = Math.min(80, room), fade = Math.min(92, room); // short sections get a shorter crossing, so it never breaks halfway
  return [p.x + (n.x - p.x) * smooth(-cross, cross, d), p.a, 1 - smooth(fade * 0.37, fade, Math.abs(d))];
}
function tile(n) {
  const c = document.createElement("canvas"), x = c.getContext("2d"), me = { c, on: false, ready: false }, y0 = n * TILE;
  let w, out, px, dist, power, clear, ascii, grain;
  c.style.top = y0 * DOT + "px"; c.style.width = "100%"; c.style.height = TILE * DOT + "px"; bed.append(c);
  const fit = () => {
    w = river.w; c.width = w; c.height = TILE; c.style.width = w * DOT + "px";
    out = x.createImageData(w, TILE); px = new Uint32Array(out.data.buffer);
    dist = new Float32Array(w * TILE); power = new Float32Array(w * TILE); clear = new Float32Array(w * TILE).fill(1); grain = new Float32Array(w * TILE); ascii = new Float32Array(TILE);
    const near = 7, far = 30, wide = Math.max(14, Math.min(40, w * 0.11));
    for (const [l, t, r, b] of river.keep) {
      if (b + far < y0 || t - far > y0 + TILE) continue;
      for (let j = Math.max(0, Math.floor(t - far - y0)); j < Math.min(TILE, b + far - y0); j++) for (let i = Math.max(0, Math.floor(l - far)); i < Math.min(w, r + far); i++) {
        const d = Math.hypot(Math.max(l - i, 0, i - r), Math.max(t - j - y0, 0, j + y0 - b));
        if (d < far) clear[j * w + i] *= smooth(near, far, d);
      }
    }
    let seed = 41 + n * 977;
    for (let j = 0, k = 0; j < TILE; j++) {
      const y = y0 + j, [cx, a, f0] = course(y), slope = (course(y + 2)[0] - course(y - 2)[0]) / 4, f = 1 / Math.hypot(1, slope);
      ascii[j] = a;
      for (let i = 0; i < w; i++, k++) {
        grain[k] = (seed = (seed * 16807) % 2147483647) / 2147483647;
        const d = (i - cx) * f;
        dist[k] = d; power[k] = f0 * Math.exp(-((d / wide) ** 2));
      }
    }
    me.ready = true;
  };
  me.draw = (t) => {
    if (!me.ready) fit();
    px.fill(0);
    const p = live.pointer, mx = p ? (p.x + scrollX) / DOT : -999, my = p ? (p.y + scrollY) / DOT - y0 : -999;
    const stir = (i, j) => { const a = i - mx, b = j - my; if (a * a + b * b > 1600) return 0; return Math.max(0, 1 - Math.hypot(a, b) / 40); };
    const ring = (i, j) => { let g = 0; for (const r of river.rings) { const d = Math.abs(Math.hypot(i - r.x, j + y0 - r.y) - r.r); if (d < 5) g = Math.max(g, (1 - d / 5) * r.f); } return g; };
    const rings = river.rings.length > 0;
    for (let j = 0, k = 0; j < TILE; j++) {
      const y = y0 + j, warp = 5 * Math.sin(y * 0.045 - t * 0.6) + 2.5 * Math.sin(y * 0.11 - t * 0.9);
      for (let i = 0; i < w; i++, k++) {
        const m = clear[k];
        if (m < 0.02 || grain[((j >> 3) * w + (i >> 3)) % grain.length] < ascii[j]) continue;
        const s = stir(i, j);
        if (power[k] < 0.02 && !s && !rings) continue;
        const th = (bayer[j % 8][i % 8] + 0.5) / 64, e = Math.max(power[k], s * 0.6);
        let g = Math.cos((dist[k] + warp) / 2.7 - s * s * 5) > 0.1 ? e * (0.45 + 0.6 * grain[k]) * m : 0;
        if (rings) g = Math.max(g, ring(i, j) * m);
        if (g > th) px[k] = TONE[g > 0.58 ? 2 : g > 0.3 ? 1 : 0];
      }
    }
    for (let J = 0; J < TILE; J += 8) for (let I = 0; I + 8 <= w; I += 8) {
      if (grain[((J >> 3) * w + (I >> 3)) % grain.length] >= ascii[J]) continue;
      const k = (J + 3) * w + I + 3, m = clear[k], s = stir(I + 3, J + 3), e = Math.max(power[k], s * 0.8);
      const g = m * Math.max(e * (0.55 + 0.45 * Math.sin((dist[k] + 5 * Math.sin((y0 + J) * 0.05)) * 0.16 - t * 0.8)) + 0.2 * e * Math.sin(grain[k] * 60 + t * 1.3), rings ? ring(I + 3, J + 3) : 0);
      if (g < 0.06 || g < grain[k + 1] * 0.2) continue;
      const v = Math.min(5, Math.floor(g * 6)), glyph = GLYPHS[v];
      for (let q = 0; q < 49; q++) if (glyph[q] === "1") px[(J + ((q / 7) | 0)) * w + I + (q % 7)] = TONE[v > 4 ? 2 : v > 2 ? 1 : 0];
    }
    x.putImageData(out, 0, 0);
  };
  new IntersectionObserver(([v]) => { me.on = v.isIntersecting; if (me.on && !me.ready) me.draw(live.t); }, { rootMargin: "300px" }).observe(c);
  return me;
}
let due = 0;
const later = () => { clearTimeout(due); due = setTimeout(survey, 120); };
new ResizeObserver(later).observe(document.querySelector("main"));
addEventListener("resize", later);
document.fonts.ready.then(later);
survey();
addEventListener("pointerdown", (e) => { if (!live.paused) river.rings.push({ x: (e.clientX + scrollX) / DOT, y: (e.clientY + scrollY) / DOT, r: 0, f: 1 }); });
setInterval(() => {
  if (live.paused || document.hidden) return;
  for (const r of river.rings) { r.r += 5; r.f = 1 - r.r / 90; }
  river.rings = river.rings.filter((r) => r.f > 0);
  for (const t of river.tiles) if (t.on) t.draw(live.t);
}, 90);
