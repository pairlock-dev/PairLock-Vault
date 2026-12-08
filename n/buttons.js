// Draws each .btn's (and status .tag's) edge and engraved line as a 1px SVG stroke on whole device pixels, so the cut corners stay as crisp as the
// straight runs at any zoom. Without this script, buttons.css draws the same shape with clip-paths.
(() => {
  const NS = "http://www.w3.org/2000/svg", R = Math.SQRT2 - 1; // insetting by d moves each corner point R*d further along its edge
  // an octagon whose stroke centre sits d px inside the button's edge
  const oct = (w, h, c, d) => {
    const k = c + R * d, a = d, b = w - d, t = d, u = h - d;
    return [[k, t], [w - k, t], [b, k], [b, h - k], [w - k, u], [k, u], [a, h - k], [a, k]].map((p) => p.join(",")).join(" ");
  };
  function draw(b) {
    const r = b.getBoundingClientRect();
    if (!r.width) return;
    let s = b.firstElementChild;
    if (!s || s.getAttribute("class") !== "ln") {
      s = document.createElementNS(NS, "svg");
      s.setAttribute("class", "ln"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
      s.innerHTML = '<polygon class="e"/><polygon class="k"/>';
      b.prepend(s); b.classList.add("lined");
    }
    const px = devicePixelRatio || 1, snap = (v) => Math.round(v * px) / px; // the drawing is moved onto the device pixel grid
    const x = snap(r.left), y = snap(r.top), w = snap(r.right) - x, h = snap(r.bottom) - y;
    const c = parseFloat(getComputedStyle(b).getPropertyValue("--c")) || 9;
    s.style.left = x - r.left + "px"; s.style.top = y - r.top + "px";
    s.setAttribute("width", w); s.setAttribute("height", h); s.setAttribute("viewBox", `0 0 ${w} ${h}`);
    s.children[0].setAttribute("points", oct(w, h, c, 0.5));
    s.children[1].setAttribute("points", oct(w, h, c, 4.5));
  }
  const ro = new ResizeObserver((es) => es.forEach((e) => draw(e.target)));
  const seen = new WeakSet();
  const scan = () => document.querySelectorAll(".btn,.tag").forEach((b) => { if (!seen.has(b)) { seen.add(b); ro.observe(b); } draw(b); });
  let queued = 0;
  const all = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); }); };
  scan();
  addEventListener("resize", all);
  addEventListener("load", all);
  if (document.fonts) document.fonts.ready.then(all);
  // buttons added later (the coin's copy button, for one) get drawn too
  const isBtn = (n) => n.nodeType === 1 && n.getAttribute("class") !== "ln" && (n.matches(".btn,.tag") || n.querySelector(".btn,.tag"));
  new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some(isBtn))) all(); }).observe(document.body, { childList: true, subtree: true });
})();
