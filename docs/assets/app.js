// SBS Watch shell: draws the sidebar on every page and runs the Ctrl+K "Jump to" palette.
// A page opts in with <aside class="sidebar" id="sidebar" data-page="news"></aside>.
(function () {
  const BRANDS = ["SBS", "Temenos", "Backbase", "Finastra"];
  const PAGES = [
    { id: "home", href: "./", label: "Briefing", icon: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>' },
    { id: "news", href: "news.html", label: "Google News", monitor: true, data: "data/news.json", list: "articles", days: 30, icon: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Z"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>' },
    { id: "youtube", href: "youtube.html", label: "YouTube", monitor: true, data: "data/youtube.json", list: "videos", days: 30, icon: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>' },
    { id: "reddit", href: "reddit.html", label: "Reddit", monitor: true, data: "data/reddit.json", list: "articles", days: 365, icon: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>' },
    { id: "feasibility", href: "feasibility.html", label: "Feasibility map", resource: true, icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>' },
    { id: "report", href: "https://github.com/SBS-DM/sbs-watch/issues/new?template=missed-item.yml", label: "Report a missing item", resource: true, external: true, icon: '<path d="M12 5v14M5 12h14"/>' },
  ];
  const svg = paths => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function link(p, current) {
    const attrs = p.external ? ' target="_blank" rel="noopener"' : "";
    const cur = p.id === current ? ' aria-current="page"' : "";
    const count = p.monitor ? `<span class="count" data-count="${p.id}"></span>` : "";
    return `<a class="side-link" href="${p.href}"${attrs}${cur}>${svg(p.icon)}<span>${esc(p.label)}</span>${count}</a>`;
  }

  function drawSidebar() {
    const side = document.getElementById("sidebar");
    if (!side) return;
    const current = side.dataset.page;
    side.setAttribute("aria-label", "SBS Watch navigation");
    side.innerHTML = `
      <a class="brandmark" href="./"><span class="diamond" aria-hidden="true"></span>SBS Watch</a>
      <button class="jump" type="button" id="jump-open">${svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')}<span>Jump to…</span><span class="kbd">Ctrl K</span></button>
      <nav class="side-nav">
        ${link(PAGES[0], current)}
        <p class="side-label">Monitors</p>
        ${PAGES.filter(p => p.monitor).map(p => link(p, current)).join("")}
        <p class="side-label">Resources</p>
        ${PAGES.filter(p => p.resource).map(p => link(p, current)).join("")}
      </nav>
      <div class="side-status" id="side-status"><span class="row"><span class="led"></span><span>Checking collectors…</span></span><small></small></div>`;
    document.getElementById("jump-open").onclick = openPalette;
    fillCounts();
  }

  // Item counts per monitor (news and YouTube: 30 days, Reddit: 12 months) and collector health
  async function fillCounts() {
    const monitors = PAGES.filter(p => p.monitor);
    const results = await Promise.all(monitors.map(p =>
      fetch(p.data, { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null)));
    let stale = 0, latest = 0;
    results.forEach((data, i) => {
      const p = monitors[i], el = document.querySelector(`[data-count="${p.id}"]`);
      if (!data) { stale++; return; }
      const since = Date.now() - p.days * 86400000;
      const n = (data[p.list] || []).filter(x => Date.parse(x.published) >= since).length;
      if (el) el.textContent = n;
      const updated = Date.parse(data.updated);
      latest = Math.max(latest, updated);
      if (Date.now() - updated > 36 * 3600000) stale++;
    });
    const status = document.getElementById("side-status");
    if (!status) return;
    status.innerHTML = `<span class="row"><span class="led${stale ? " warn" : ""}"></span><span>${stale ? `${stale} collector${stale > 1 ? "s" : ""} not updated in 36 h` : "All collectors healthy"}</span></span>` +
      `<small>${latest ? "Last run " + new Date(latest).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}</small>`;
  }

  // ---------- Ctrl+K palette ----------
  const ITEMS = [
    ...PAGES.map(p => ({ label: p.label, href: p.href, hint: p.monitor ? "Monitor" : p.resource ? "Resource" : "Page", external: p.external })),
    ...BRANDS.flatMap(b => PAGES.filter(p => p.monitor).map(p => ({ label: `${b} on ${p.label}`, href: `${p.href}?brand=${encodeURIComponent(b)}#list`, hint: "Brand" }))),
  ];
  let palette = null, selected = 0, shown = ITEMS;

  function renderItems(list) {
    const ul = palette.querySelector("ul");
    ul.innerHTML = list.map((it, i) => `<li><a href="${it.href}"${it.external ? ' target="_blank" rel="noopener"' : ""} role="option" aria-selected="${i === selected}">${esc(it.label)}<small>${it.hint}</small></a></li>`).join("")
      || `<li class="empty" style="padding:10px 12px">No match</li>`;
  }

  function openPalette() {
    if (palette) return;
    const opener = document.activeElement;
    palette = document.createElement("div");
    palette.className = "palette-backdrop";
    palette.innerHTML = `<div class="palette" role="dialog" aria-modal="true" aria-label="Jump to">
      <input type="text" placeholder="Jump to a monitor, or a brand on a monitor…" aria-label="Search pages and brands" role="combobox" aria-expanded="true">
      <ul role="listbox"></ul><div class="hint">↑ ↓ to move · Enter to open · Esc to close</div></div>`;
    document.body.appendChild(palette);
    const input = palette.querySelector("input");
    selected = 0; shown = ITEMS; renderItems(shown);
    input.focus();
    const close = () => { palette.remove(); palette = null; if (opener) opener.focus(); };
    palette.addEventListener("click", e => { if (e.target === palette) close(); });
    input.addEventListener("input", () => {
      const q = input.value.trim().toLowerCase();
      shown = ITEMS.filter(it => q.split(/\s+/).every(w => it.label.toLowerCase().includes(w)));
      selected = 0; renderItems(shown);
    });
    input.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); selected = Math.min(shown.length - 1, selected + 1); renderItems(shown); }
      else if (e.key === "ArrowUp") { e.preventDefault(); selected = Math.max(0, selected - 1); renderItems(shown); }
      else if (e.key === "Enter" && shown[selected]) {
        e.preventDefault();
        const it = shown[selected];
        if (it.external) { window.open(it.href, "_blank", "noopener"); close(); } else location.href = it.href;
      }
    });
  }

  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
  });

  // Pages call this once their data is loaded: returns the brand named in ?brand=, if valid
  window.SBSWatch = {
    brandFromUrl(brands) {
      const b = new URLSearchParams(location.search).get("brand");
      return b && brands.includes(b) ? b : null;
    },
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", drawSidebar);
  else drawSidebar();
})();
