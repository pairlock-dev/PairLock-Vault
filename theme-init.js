// Applied before first paint so the page never flashes the wrong theme. External file: CSP blocks inline scripts.
try { const t = localStorage.getItem("theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
