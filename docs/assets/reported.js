// Items teammates reported as missing from a monitor (docs/data/missed.json, filled by the
// "Report a missing article, video or thread" GitHub form). Shared by the news, YouTube and
// Reddit pages, which provide DATA, state, $, esc and dot.
const REPORT_FORM = "https://github.com/SBS-DM/sbs-watch/issues/new?template=missed-item.yml";
const MONITOR_NAMES = { news: "Google News", youtube: "YouTube", reddit: "Reddit" };
let REPORTED = { kind: null, listKey: null };

function reportFormUrl(kind) {
  return `${REPORT_FORM}&monitor=${encodeURIComponent(MONITOR_NAMES[kind])}&title=${encodeURIComponent("[Missing item] ")}`;
}

const normTitle = t => (t || "").toLowerCase().replace(/[^a-z0-9à-ÿ]+/g, " ").trim();

// Did the crawler find the same item? Reddit and YouTube compare ids; news compares titles,
// because crawled news links are Google News redirects, not the publisher's URL.
function sameItem(kind, crawled, reported) {
  if (kind !== "news") return crawled.id === reported.key;
  const a = normTitle(crawled.title), b = normTitle(reported.title);
  return !!a && !!b && (a === b || (b.length > 25 && a.includes(b)) || (a.length > 25 && b.includes(a)));
}

function reportedAsItem(kind, m) {
  const base = {
    id: m.id, title: m.title, url: m.url, brands: m.brands, lang: m.lang || "en",
    published: m.published || m.reported_at, origin: "team", reported: m,
    countries: m.countries || [], regions: m.regions || [],
  };
  if (kind === "youtube") {
    return { ...base, channel: m.source || "Unknown channel", channel_id: "team:" + (m.source || m.id), views: 0, likes: 0, comments: 0,
             thumbnail: m.key ? `https://i.ytimg.com/vi/${m.key}/mqdefault.jpg` : "", official: false };
  }
  return { ...base, source: m.source || "Reported by team" };
}

// Add reported items to the page's list; an item the crawler also found is tagged, not added twice.
async function mergeReported(data, listKey, kind) {
  REPORTED = { kind, listKey };
  data[listKey].forEach(item => { item.origin = "crawler"; });
  let reported = [];
  try {
    const response = await fetch("data/missed.json", { cache: "no-store" });
    if (response.ok) reported = ((await response.json()).items || []).filter(m => m.monitor === kind);
  } catch (error) { /* no reports yet */ }
  reported.forEach(m => {
    const match = data[listKey].find(c => sameItem(kind, c, m));
    if (match) match.reported = m;
    else data[listKey].push(reportedAsItem(kind, m));
  });
  data[listKey].sort((a, b) => b.published.localeCompare(a.published));
  const button = $("report-missing");
  if (button) button.href = reportFormUrl(kind);
}

const originOk = (state, item) => state.origin === "all" || (state.origin === "team" ? !!item.reported : item.origin === "crawler");

function reportTag(item) {
  if (!item.reported) return "";
  const note = item.reported.note ? ` title="${esc(item.reported.note)}"` : "";
  return item.origin === "team"
    ? `<span class="lang team"${note}>Reported by team · missed by crawler</span>`
    : `<span class="lang team"${note}>Reported by team · crawler found it too</span>`;
}

// Per brand: how many reported items the crawler also had. A rough, ongoing check of its coverage.
function renderReportCard(noun) {
  const since = Date.now() - state.period * 86400000;
  const reported = DATA[REPORTED.listKey].filter(i => i.reported && Date.parse(i.published) >= since);
  const el = $("reported");
  if (!reported.length) {
    el.innerHTML = `<p class="empty">Nothing reported in this period. If you see a ${noun} about ${DATA.brands.join(", ")} that isn't on this page, use <a href="${reportFormUrl(REPORTED.kind)}" target="_blank" rel="noopener">Report a missing ${noun}</a>.</p>`;
    return;
  }
  const rows = DATA.brands.map(b => {
    const mine = reported.filter(i => i.brands.includes(b));
    const caught = mine.filter(i => i.origin === "crawler").length;
    return { b, n: mine.length, caught, missed: mine.length - caught };
  });
  // Count items, not brand rows, so an item about two brands isn't counted twice
  const total = { caught: reported.filter(i => i.origin === "crawler").length };
  const pct = (c, n) => n ? Math.round(c / n * 100) + "%" : "–";
  el.innerHTML = `<table><tr><th>Brand</th><th class="n">Reported</th><th class="n">Crawler had it</th><th class="n">Missed by crawler</th><th class="n">Crawler coverage</th></tr>` +
    rows.map(r => `<tr><td><span class="tag">${dot(r.b)}${esc(r.b)}</span></td><td class="n">${r.n}</td><td class="n">${r.caught}</td><td class="n">${r.missed}</td><td class="n">${pct(r.caught, r.n)}</td></tr>`).join("") +
    `<tr><td><b>All</b></td><td class="n"><b>${reported.length}</b></td><td class="n"><b>${total.caught}</b></td><td class="n"><b>${reported.length - total.caught}</b></td><td class="n"><b>${pct(total.caught, reported.length)}</b></td></tr></table>`;
}
