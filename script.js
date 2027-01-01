const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const xrayToggle = document.getElementById("xray-toggle");
const xrayPanel = document.getElementById("xray-panel");
const xrayState = document.getElementById("xray-state");
const xrayMeta = document.getElementById("xray-meta");
const docsTech = document.getElementById("docs-tech");
const xrayInspect = document.getElementById("xray-inspect");
const xrayLog = document.getElementById("xray-log");
const xrayHtml = document.getElementById("xray-html");
const xrayCss = document.getElementById("xray-css");
const xrayJs = document.getElementById("xray-js");
const xraySw = document.getElementById("xray-sw");
const xrayJson = document.getElementById("xray-json");
const xrayCopyJson = document.getElementById("xray-copy-json");
const xrayReplay = document.getElementById("xray-replay");
const shareBtn = document.getElementById("share-btn");
const helpBtn = document.getElementById("help-btn");
const helpDialog = document.getElementById("help-dialog");
const reposRefresh = document.getElementById("repos-refresh");
const reposStatus = document.getElementById("repos-status");
const reposList = document.getElementById("repos-list");
const repoChart = document.getElementById("repo-chart");

const trace = [];
let sourcesLoaded = false;
let pinnedElement = null;
let lastFetchPayload = null;
let swStatus = "not checked";
let idbStatus = "indexedDB" in window ? "checking…" : "unsupported";
let hashSummary = "crypto" in window && crypto.subtle ? "computing…" : "requires https";
const visibleSections = new Set();
let syncChannel = null;
try {
  if (typeof BroadcastChannel === "function") {
    syncChannel = new BroadcastChannel("site-sync");
  }
} catch {
  syncChannel = null;
}

function broadcastSync(type, value) {
  if (!syncChannel) return;
  try {
    syncChannel.postMessage({ type, value });
  } catch {
    // Ignore channel errors
  }
}

const numberFormatter = new Intl.NumberFormat();
const relativeTimeFormatter =
  typeof Intl.RelativeTimeFormat === "function"
    ? new Intl.RelativeTimeFormat(undefined, { numeric: "auto" })
    : null;

function formatRelativeTime(isoDate) {
  if (!isoDate) return "";
  const time = Date.parse(isoDate);
  if (Number.isNaN(time)) return "";
  if (!relativeTimeFormatter) return new Date(time).toLocaleDateString();
  const diffSec = Math.round((time - Date.now()) / 1000);
  const units = [
    ["year", 31536000],
    ["month", 2592000],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
    ["second", 1]
  ];
  for (const [unit, secs] of units) {
    if (Math.abs(diffSec) >= secs || unit === "second") {
      return relativeTimeFormatter.format(Math.round(diffSec / secs), unit);
    }
  }
  return "";
}

const TECH_STACK = [
  {
    name: "HTML5 & Semantic Landmarks",
    role: "Document structure (<main>, <header>, <section>, <aside>, <details>)",
    decision: "Keeps markup accessible and readable without extra wrapper divs.",
    how: "index.html defines landmarks, aria-live regions, and native <details> disclosures."
  },
  {
    name: "CSS Custom Properties, @keyframes & @container",
    role: "Light/dark theming (--bg, --fg), staggered motion, and container-based layout",
    decision: "Variables pierce Shadow DOM, motion respects prefers-reduced-motion, and @container adapts <repo-card> to its width.",
    how: "styles.css tokens on :root plus scoped @container rules inside RepoCard."
  },
  {
    name: "Web Components (<repo-card> + Shadow DOM)",
    role: "Encapsulated repo cards with scoped <style> in attachShadow({ mode: 'open' })",
    decision: "Isolates card styles natively in the browser without a component framework.",
    how: "customElements.define('repo-card', RepoCard) builds DOM safely with textContent."
  },
  {
    name: "HTML5 Canvas (2D Context)",
    role: "HiDPI-scaled bar chart visualizing live GitHub repo sizes (KB) & languages",
    decision: "Draws data-driven graphics directly from fetch() JSON with hover hit-testing and zero SVG DOM overhead.",
    how: "drawRepoChart() scales <canvas id='repo-chart'> by devicePixelRatio and handles pointermove."
  },
  {
    name: "View Transitions API (startViewTransition)",
    role: "Smooth cross-fades for theme changes, X-Ray panel, and repo refreshes",
    decision: "Progressively enhances DOM updates and falls back cleanly when unsupported or reduced motion is preferred.",
    how: "withViewTransition() wraps DOM mutations when startViewTransition is available."
  },
  {
    name: "Browser APIs (Clipboard, Web Share & URLSearchParams)",
    role: "Copies JSON/links, invokes native share sheets, and syncs ?xray=on in the URL",
    decision: "Uses native browser capabilities with clipboard fallback and history.replaceState for shareable state.",
    how: "navigator.share() with navigator.clipboard.writeText() fallback and URLSearchParams."
  },
  {
    name: "Fetch API (async/await)",
    role: "Live data from api.github.com/users/nunopassos/repos",
    decision: "Keeps content fresh at runtime with explicit status, timing, and error handling.",
    how: "fetchRepos() requests the 3 most recently updated repos and records timing."
  },
  {
    name: "Web Storage (localStorage)",
    role: "Persists explicit light/dark theme choice across visits",
    decision: "Simple synchronous key-value storage; falls back to OS preference when unset.",
    how: "Reads and writes localStorage.theme on load and #theme-toggle clicks."
  },
  {
    name: "IndexedDB (Client-Side Database)",
    role: "Caches structured GitHub repo JSON in site-db / kv for instant & offline rendering",
    decision: "Asynchronous structured storage complements localStorage and lets cards + Canvas render before fetch() completes.",
    how: "openSiteDb(), readCachedRepos(), and writeCachedRepos() implement stale-while-revalidate."
  },
  {
    name: "Service Worker (sw.js) & Web App Manifest",
    role: "Caches app shell (site-v1) and enables installable standalone metadata",
    decision: "Network-first for same-origin GETs so updates appear immediately online while still working offline.",
    how: "sw.js caches ok responses on GET; manifest.webmanifest declares standalone metadata."
  },
  {
    name: "Performance & Resource Timing API",
    role: "Measures real navigation timing (TTFB, DOM ready) and same-origin transfer size",
    decision: "Proves the site's zero-build, lightweight footprint directly in X-Ray with zero external analytics.",
    how: "getPerformanceSummary() reads performance.getEntriesByType('navigation' | 'resource')."
  },
  {
    name: "Observers (ResizeObserver & IntersectionObserver)",
    role: "Redraws the Canvas chart on container resize and tracks visible landmark sections",
    decision: "Avoids layout-thrashing scroll/resize polling by reacting only when geometry or visibility changes.",
    how: "ResizeObserver watches #repo-chart; IntersectionObserver tracks <section> landmarks for X-Ray."
  },
  {
    name: "Native <dialog> (Top-Layer Modal)",
    role: "Keyboard shortcuts & quick-help modal triggered by ? or the ? button",
    decision: "Provides native top-layer rendering, ::backdrop, Escape dismissal, and focus trapping with zero modal libraries.",
    how: "helpDialog.showModal() opens <dialog id='help-dialog'>; <form method='dialog'> and backdrop clicks close it."
  },
  {
    name: "Intl API (RelativeTimeFormat & NumberFormat)",
    role: "Locale-aware relative timestamps on <repo-card> and formatted numbers on the chart",
    decision: "Formats dates and numbers in the visitor's own locale natively without shipping date libraries.",
    how: "formatRelativeTime() uses Intl.RelativeTimeFormat; Intl.NumberFormat formats counts and KB sizes."
  },
  {
    name: "Web Crypto API (crypto.subtle)",
    role: "Computes live SHA-256 fingerprints of loaded assets in X-Ray Metadata",
    decision: "Provides native cryptographic hashing via SubtleCrypto + TextEncoder with zero crypto libraries.",
    how: "sha256Short() digests fetched styles.css, script.js, and sw.js (or live DOM on file://)."
  },
  {
    name: "BroadcastChannel API",
    role: "Syncs light/dark theme and X-Ray state live across open tabs of this origin",
    decision: "Enables instant cross-tab state synchronization natively with zero polling or backend.",
    how: "new BroadcastChannel('site-sync') posts and listens for theme and xray state messages."
  },
  {
    name: "GitHub Pages",
    role: "Static HTTPS hosting directly from the main branch",
    decision: "Zero-build deployment: every push updates the live site with no bundler or server.",
    how: "Serves index.html and static assets directly from main."
  }
];

class RepoCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  connectedCallback() {
    const name = this.getAttribute("name") || "";
    const url = this.getAttribute("url") || "#";
    const desc = this.getAttribute("description") || "";
    const stars = Number(this.getAttribute("stars") || 0);
    const updated = this.getAttribute("updated") || "";

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          container-type: inline-size;
          container-name: repo-card;
        }
        .card {
          padding: 0.65rem 0.85rem;
          border: 1px solid var(--border);
          border-radius: 6px;
        }
        .top {
          display: flex;
          flex-direction: column;
          gap: 0.15rem;
          font-weight: 600;
        }
        @container repo-card (min-width: 360px) {
          .top {
            flex-direction: row;
            justify-content: space-between;
            align-items: baseline;
            gap: 0.5rem;
          }
        }
        a { color: inherit; }
        .stars { color: var(--muted); font-weight: 400; font-size: 0.85em; }
        p { margin: 0.25rem 0 0; color: var(--muted); font-size: 0.9em; }
        time { display: block; margin-top: 0.25rem; color: var(--muted); font-size: 0.8em; }
      </style>
    `;

    const card = document.createElement("article");
    card.className = "card";
    const top = document.createElement("div");
    top.className = "top";
    const link = document.createElement("a");
    link.href = url.startsWith("https://") ? url : "#";
    link.textContent = name;
    const starsEl = document.createElement("span");
    starsEl.className = "stars";
    starsEl.textContent = `★ ${numberFormatter.format(stars)}`;
    top.append(link, starsEl);
    card.appendChild(top);
    if (desc) {
      const p = document.createElement("p");
      p.textContent = desc;
      card.appendChild(p);
    }
    const rel = formatRelativeTime(updated);
    if (rel) {
      const timeEl = document.createElement("time");
      timeEl.dateTime = updated;
      timeEl.textContent = `Updated ${rel}`;
      card.appendChild(timeEl);
    }
    this.shadowRoot.appendChild(card);
  }
}

customElements.define("repo-card", RepoCard);

function recordTrace(entry) {
  trace.unshift(entry);
  if (trace.length > 5) {
    trace.pop();
  }
  renderXray();
}

function withViewTransition(label, updateFn) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof document.startViewTransition === "function" && !reducedMotion) {
    recordTrace(`viewTransition: ${label}`);
    document.startViewTransition(() => updateFn());
    return;
  }
  updateFn();
}

function getCurrentTheme() {
  if (root.dataset.theme) {
    return root.dataset.theme;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyTheme(theme) {
  root.dataset.theme = theme;
  if (themeToggle) {
    const next = theme === "dark" ? "light" : "dark";
    themeToggle.textContent = `Theme: ${theme}`;
    themeToggle.setAttribute("aria-label", `Switch to ${next} mode`);
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  }
  drawRepoChart();
  renderXray();
}

function setXray(enabled) {
  root.dataset.xray = enabled ? "on" : "off";
  if (xrayToggle) {
    xrayToggle.textContent = `X-Ray: ${enabled ? "on" : "off"}`;
    xrayToggle.setAttribute("aria-pressed", String(enabled));
  }
  if (xrayInspect) {
    xrayInspect.hidden = !enabled;
  }
  if (xrayPanel) {
    xrayPanel.hidden = !enabled;
  }
  const params = new URLSearchParams(location.search);
  if (enabled) params.set("xray", "on");
  else params.delete("xray");
  const query = params.toString();
  const nextUrl = `${location.pathname}${query ? `?${query}` : ""}${location.hash}`;
  if (`${location.pathname}${location.search}${location.hash}` !== nextUrl) {
    try {
      history.replaceState(null, "", nextUrl);
    } catch {
      // Ignore history restrictions on non-HTTP origins
    }
  }
  if (enabled && !sourcesLoaded) {
    loadSources();
  }
  renderXray();
}

async function sha256Short(text) {
  if (!("crypto" in window) || !crypto.subtle) return null;
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .slice(0, 4)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function loadSources() {
  sourcesLoaded = true;
  const hashes = [];
  const loadText = async (path, target, fallback) => {
    if (!target) return;
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(res.statusText);
      const text = await res.text();
      target.textContent = text.trim();
      const hash = await sha256Short(text);
      if (hash) hashes.push(`${path}:${hash}`);
    } catch {
      target.textContent = fallback;
    }
  };
  await Promise.all([
    loadText("styles.css", xrayCss, "/* Open over http(s) to load styles.css */"),
    loadText("script.js", xrayJs, "// Open over http(s) to load script.js"),
    loadText("sw.js", xraySw, "// Open over http(s) to load sw.js")
  ]);
  if (hashes.length) {
    hashSummary = hashes.join(" · ");
  } else {
    const domHash = await sha256Short(document.documentElement.outerHTML);
    hashSummary = domHash ? `dom:${domHash}` : "requires https";
  }
  renderXray();
}

const XRAY_INSPECT_SELECTOR =
  "main repo-card, main canvas, main section, main header, main h1, main h2, main h3, main p, main ul, main li, main dl, main details, main summary, main a, main button, main";

function inspectElement(el, force = false) {
  if (root.dataset.xray !== "on" || !xrayInspect || !el) return;
  if (pinnedElement && !force) return;
  if ((xrayPanel && xrayPanel.contains(el)) || (xrayInspect && xrayInspect.contains(el))) return;
  const target = el.closest(XRAY_INSPECT_SELECTOR);
  if (!target) return;
  const tag = target.tagName.toLowerCase();
  const id = target.id ? `#${target.id}` : "";
  const rect = target.getBoundingClientRect();
  const cs = getComputedStyle(target);
  const anim = cs.animationName !== "none" ? cs.animationName : "none";
  const trans = cs.transitionProperty !== "all" && cs.transitionProperty !== "none"
    ? cs.transitionProperty
    : "none";
  const shadow = target.shadowRoot ? " | shadowRoot: open" : "";
  const container = cs.containerType && cs.containerType !== "normal" ? ` | container: ${cs.containerType}` : "";
  const canvasInfo = tag === "canvas" ? ` | context: 2d (${target.width}x${target.height})` : "";
  const pinLabel = target === pinnedElement ? " [pinned]" : "";
  xrayInspect.textContent =
    `<${tag}${id}>${pinLabel} | ${Math.round(rect.width)}x${Math.round(rect.height)}px | font: ${cs.fontSize} | anim: ${anim} | transition: ${trans}${shadow}${container}${canvasInfo}`;
}

let dbPromise = null;

function openSiteDb() {
  if (!("indexedDB" in window)) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open("site-db", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("kv")) {
          req.result.createObjectStore("kv");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function readCachedRepos() {
  const db = await openSiteDb();
  if (!db) {
    idbStatus = "unavailable";
    return null;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("kv", "readonly");
      const req = tx.objectStore("kv").get("recent-repos");
      req.onsuccess = () => {
        const val = req.result;
        if (val && Array.isArray(val.repos)) {
          const ageSec = Math.max(0, Math.round((Date.now() - val.savedAt) / 1000));
          idbStatus = `site-db/kv (${val.repos.length} repos, ${ageSec}s ago)`;
          resolve({ ...val, ageSec });
        } else {
          idbStatus = "site-db/kv (empty)";
          resolve(null);
        }
      };
      req.onerror = () => {
        idbStatus = "read error";
        resolve(null);
      };
    } catch {
      idbStatus = "unavailable";
      resolve(null);
    }
  });
}

async function writeCachedRepos(repos) {
  const db = await openSiteDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put({ repos, savedAt: Date.now() }, "recent-repos");
      tx.oncomplete = () => {
        idbStatus = `site-db/kv (${repos.length} repos, just now)`;
        renderXray();
        resolve();
      };
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function renderReposList(repos) {
  reposList.innerHTML = "";
  repos.forEach((repo, index) => {
    const li = document.createElement("li");
    li.style.animationDelay = `${index * 60}ms`;
    const card = document.createElement("repo-card");
    card.setAttribute("name", repo.name);
    card.setAttribute("url", repo.html_url);
    card.setAttribute("stars", String(repo.stargazers_count ?? 0));
    card.setAttribute("data-xray-role", "shadow-dom");
    if (repo.description) {
      card.setAttribute("description", repo.description);
    }
    if (repo.updated_at) {
      card.setAttribute("updated", repo.updated_at);
    }
    li.appendChild(card);
    reposList.appendChild(li);
  });
  drawRepoChart();
}

async function fetchRepos(useCacheFirst = false) {
  if (!reposStatus || !reposList) return;
  let hasCached = false;
  if (useCacheFirst) {
    const cached = await readCachedRepos();
    if (cached && cached.repos.length) {
      hasCached = true;
      lastFetchPayload = cached.repos;
      renderReposList(cached.repos);
      reposStatus.textContent = `Loaded ${cached.repos.length} cached repos (${cached.ageSec}s old) · refreshing…`;
      recordTrace(`idb: loaded ${cached.repos.length} cached repos`);
    }
  }
  const url = "https://api.github.com/users/nunopassos/repos?sort=updated&per_page=3";
  if (!hasCached) {
    reposStatus.textContent = "Fetching from GitHub API…";
  }
  reposStatus.classList.add("is-loading");
  const started = performance.now();
  try {
    const res = await fetch(url);
    const ms = Math.round(performance.now() - started);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const repos = await res.json();
    lastFetchPayload = repos.map(({ name, description, html_url, stargazers_count, size, language, updated_at }) => ({
      name,
      description,
      html_url,
      stargazers_count,
      size,
      language,
      updated_at
    }));
    withViewTransition("repos", () => {
      renderReposList(repos);
      reposStatus.textContent = `Loaded ${repos.length} repos (${ms}ms)`;
    });
    await writeCachedRepos(lastFetchPayload);
    recordTrace(`fetch(${res.status}) -> ${repos.length} repos in ${ms}ms`);
  } catch (err) {
    if (hasCached) {
      reposStatus.textContent = `Showing cached repos (offline / ${err.message})`;
    } else {
      lastFetchPayload = { error: err.message };
      reposStatus.textContent = `Could not load repos (${err.message})`;
    }
    recordTrace(`fetch failed: ${err.message}`);
  } finally {
    reposStatus.classList.remove("is-loading");
  }
}

function getPerformanceSummary() {
  if (typeof performance === "undefined" || typeof performance.getEntriesByType !== "function") {
    return "unsupported";
  }
  const nav = performance.getEntriesByType("navigation")[0];
  const resources = performance
    .getEntriesByType("resource")
    .filter((entry) => entry.name.startsWith(location.origin));
  const parts = [];
  if (nav) {
    const ttfb = Math.max(0, Math.round(nav.responseStart - nav.requestStart));
    const domReady = Math.max(0, Math.round(nav.domContentLoadedEventEnd || nav.domInteractive));
    parts.push(`TTFB ${ttfb}ms`, `DOM ${domReady}ms`);
  }
  const entries = nav ? [nav, ...resources] : resources;
  const bytes = entries.reduce((sum, e) => sum + (e.transferSize || e.decodedBodySize || 0), 0);
  if (entries.length) {
    const kb = bytes ? ` (${(bytes / 1024).toFixed(1)} KB)` : "";
    const label = entries.length === 1 ? "req" : "reqs";
    parts.push(`${entries.length} local ${label}${kb}`);
  }
  return parts.length ? parts.join(" · ") : "unavailable";
}

function renderDefinitionList(container, entries) {
  container.textContent = "";
  entries.forEach(([k, v, attr]) => {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = v;
    if (attr) dd.dataset.meta = attr;
    container.append(dt, dd);
  });
}

function renderXray() {
  if (root.dataset.xray !== "on") {
    return;
  }
  if (xrayState) {
    const styles = getComputedStyle(root);
    renderDefinitionList(xrayState, [
      ["data-theme", root.dataset.theme || "unset"],
      ["localStorage.theme", localStorage.getItem("theme") || "none"],
      ["serviceWorker", swStatus],
      ["--bg", styles.getPropertyValue("--bg").trim()],
      ["--fg", styles.getPropertyValue("--fg").trim()]
    ]);
  }
  if (xrayMeta) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cardCount = document.querySelectorAll("repo-card").length;
    renderDefinitionList(xrayMeta, [
      ["origin", location.origin === "null" ? "file://" : location.origin],
      ["locale", Intl.DateTimeFormat().resolvedOptions().locale],
      ["viewport", `${window.innerWidth}x${window.innerHeight}px`],
      ["online / motion", `${navigator.onLine ? "online" : "offline"} / ${reducedMotion ? "reduced" : "full"}`],
      ["viewTransitions", typeof document.startViewTransition === "function" ? "supported" : "unsupported"],
      ["clipboard / share", `${navigator.clipboard ? "yes" : "no"} / ${typeof navigator.share === "function" ? "yes" : "no"}`],
      ["broadcast", syncChannel ? "site-sync" : "unsupported"],
      ["indexedDB", idbStatus],
      ["sha256", hashSummary],
      ["performance", getPerformanceSummary()],
      ["in view", visibleSections.size ? Array.from(visibleSections).join(", ") : "none"],
      ["DOM / Shadow", `${document.querySelectorAll("*").length} nodes / ${cardCount} <repo-card>`],
      ["cache storage", "checking…", "cache"]
    ]);
    const cacheDd = xrayMeta.querySelector('[data-meta="cache"]');
    if ("caches" in window) {
      caches.keys().then(async (keys) => {
        const details = await Promise.all(
          keys.map(async (key) => {
            const cache = await caches.open(key);
            const reqs = await cache.keys();
            return `${key} (${reqs.length} assets)`;
          })
        );
        if (cacheDd && cacheDd.isConnected) {
          cacheDd.textContent = details.length ? details.join(", ") : "empty";
        }
      }).catch(() => {
        if (cacheDd && cacheDd.isConnected) cacheDd.textContent = "unavailable";
      });
    } else if (cacheDd) {
      cacheDd.textContent = "unsupported";
    }
  }
  if (xrayLog) {
    xrayLog.textContent = "";
    trace.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      xrayLog.appendChild(li);
    });
  }
  if (xrayJson && lastFetchPayload) {
    xrayJson.textContent = JSON.stringify(lastFetchPayload, null, 2);
  }
  if (xrayHtml) {
    const main = document.querySelector("main");
    if (main) {
      const clone = main.cloneNode(true);
      clone.querySelector("#xray-inspect")?.remove();
      clone.querySelector("#xray-panel")?.remove();
      xrayHtml.textContent = clone.outerHTML.trim();
    }
  }
}

const savedTheme = localStorage.getItem("theme");
if (savedTheme === "light" || savedTheme === "dark") {
  applyTheme(savedTheme);
  recordTrace(`init: loaded "${savedTheme}" from localStorage`);
} else {
  const initialTheme = getCurrentTheme();
  applyTheme(initialTheme);
  recordTrace(`init: using system preference "${initialTheme}"`);
}

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const nextTheme = getCurrentTheme() === "dark" ? "light" : "dark";
    localStorage.setItem("theme", nextTheme);
    withViewTransition("theme", () => applyTheme(nextTheme));
    broadcastSync("theme", nextTheme);
    recordTrace(`click #theme-toggle -> set "${nextTheme}" & saved`);
  });
}

if (xrayToggle) {
  xrayToggle.addEventListener("click", () => {
    const nextXray = root.dataset.xray !== "on";
    withViewTransition("xray", () => setXray(nextXray));
    broadcastSync("xray", nextXray);
    recordTrace(`click #xray-toggle -> X-Ray ${nextXray ? "on" : "off"}`);
  });
}

if (syncChannel) {
  syncChannel.addEventListener("message", ({ data }) => {
    if (!data || typeof data !== "object") return;
    if (data.type === "theme" && (data.value === "light" || data.value === "dark")) {
      withViewTransition("theme-sync", () => applyTheme(data.value));
      recordTrace(`broadcast: theme -> "${data.value}"`);
    } else if (data.type === "xray" && typeof data.value === "boolean") {
      withViewTransition("xray-sync", () => setXray(data.value));
      recordTrace(`broadcast: xray -> ${data.value ? "on" : "off"}`);
    }
  });
}

if (reposRefresh) {
  reposRefresh.addEventListener("click", () => fetchRepos());
}

if (xrayReplay) {
  xrayReplay.addEventListener("click", () => {
    if (!reposList) return;
    const items = reposList.querySelectorAll("li");
    items.forEach((li) => {
      li.style.animation = "none";
      void li.offsetWidth;
      li.style.animation = "";
    });
    recordTrace("replay -> restarted list animations");
  });
}

async function copyText(text, button, label) {
  if (!navigator.clipboard) {
    recordTrace(`${label}: clipboard unavailable`);
    return false;
  }
  try {
    await navigator.clipboard.writeText(text);
    if (button) {
      if (!button.dataset.label) {
        button.dataset.label = button.textContent;
      }
      clearTimeout(button._copyTimer);
      button.textContent = "Copied!";
      button._copyTimer = setTimeout(() => {
        button.textContent = button.dataset.label;
      }, 1500);
    }
    recordTrace(`clipboard.writeText -> copied ${label}`);
    return true;
  } catch (err) {
    recordTrace(`clipboard failed: ${err.message}`);
    return false;
  }
}

if (shareBtn) {
  shareBtn.addEventListener("click", async () => {
    const shareUrl = location.href;
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: document.title, url: shareUrl });
        recordTrace("navigator.share -> shared URL");
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }
    await copyText(shareUrl, shareBtn, "URL");
  });
}

if (xrayCopyJson) {
  xrayCopyJson.addEventListener("click", () => {
    const text = lastFetchPayload ? JSON.stringify(lastFetchPayload, null, 2) : "No fetch response yet.";
    copyText(text, xrayCopyJson, "JSON");
  });
}

if (docsTech && !docsTech.hasChildNodes()) {
  TECH_STACK.forEach((item) => {
    const li = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = item.name;
    const role = document.createElement("span");
    role.textContent = `What: ${item.role}`;
    const decision = document.createElement("span");
    decision.textContent = `Why: ${item.decision}`;
    const how = document.createElement("span");
    how.textContent = `How: ${item.how}`;
    li.append(title, role, decision, how);
    docsTech.appendChild(li);
  });
}

if (helpBtn && helpDialog) {
  helpBtn.addEventListener("click", () => {
    if (helpDialog.open) {
      helpDialog.close();
    } else {
      helpDialog.showModal();
      recordTrace("dialog: opened");
    }
  });
  helpDialog.addEventListener("click", (e) => {
    if (e.target === helpDialog) helpDialog.close();
  });
  helpDialog.addEventListener("close", () => recordTrace("dialog: closed"));
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
  if (e.key === "?" && helpBtn) {
    e.preventDefault();
    helpBtn.click();
    return;
  }
  if (helpDialog && helpDialog.open) return;
  const key = e.key.toLowerCase();
  if (key === "x" && xrayToggle) xrayToggle.click();
  if (key === "t" && themeToggle) themeToggle.click();
});

if (new URLSearchParams(location.search).get("xray") === "on") {
  setXray(true);
  recordTrace("init: opened X-Ray from ?xray=on");
}

fetchRepos(true);

const canUseSw =
  location.protocol === "https:" ||
  (location.protocol === "http:" &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1"));

if ("serviceWorker" in navigator && canUseSw) {
  navigator.serviceWorker.register("sw.js").then(
    (reg) => {
      swStatus = `registered (${reg.scope})`;
      recordTrace("sw: registered sw.js");
    },
    (err) => {
      swStatus = `failed (${err.message})`;
      recordTrace(`sw failed: ${err.message}`);
    }
  );
} else {
  swStatus = location.protocol === "file:" ? "inactive (needs http/https)" : "unsupported";
}

document.addEventListener("mouseover", (e) => inspectElement(e.target));
document.addEventListener("focusin", (e) => inspectElement(e.target));
document.addEventListener("click", (e) => {
  if (root.dataset.xray !== "on") return;
  if (
    e.target.closest("a, button, summary") ||
    (xrayPanel && xrayPanel.contains(e.target)) ||
    (xrayInspect && xrayInspect.contains(e.target))
  ) return;
  const target = e.target.closest(XRAY_INSPECT_SELECTOR);
  if (!target) return;
  if (pinnedElement) {
    pinnedElement.removeAttribute("data-xray-pinned");
  }
  pinnedElement = pinnedElement === target ? null : target;
  if (pinnedElement) {
    pinnedElement.setAttribute("data-xray-pinned", "true");
    inspectElement(pinnedElement, true);
  }
});

let hoveredBar = -1;

function drawRepoChart() {
  if (!repoChart) return;
  const ctx = repoChart.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  const rect = repoChart.getBoundingClientRect();
  const w = rect.width || 600;
  const h = rect.height || 150;
  if (rect.width && rect.height) {
    repoChart.width = Math.round(w * dpr);
    repoChart.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const cs = getComputedStyle(root);
  const fg = cs.getPropertyValue("--fg").trim() || "#222";
  const muted = cs.getPropertyValue("--muted").trim() || "#666";
  const border = cs.getPropertyValue("--border").trim() || "#ddd";
  const accent = cs.getPropertyValue("--xray").trim() || "#0969da";

  ctx.clearRect(0, 0, w, h);
  if (!Array.isArray(lastFetchPayload) || !lastFetchPayload.length) {
    ctx.fillStyle = muted;
    ctx.font = "12px system-ui, sans-serif";
    ctx.fillText("Waiting for repository data…", 14, h / 2);
    return;
  }

  const maxSize = Math.max(...lastFetchPayload.map((r) => r.size || 1), 1);
  const padX = 14;
  const padY = 14;
  const rowHeight = (h - padY * 2) / lastFetchPayload.length;

  lastFetchPayload.forEach((repo, i) => {
    const y = padY + i * rowHeight;
    const isHover = i === hoveredBar;
    const barY = y + 20;
    const barH = Math.max(8, rowHeight - 28);
    const barMaxW = w - padX * 2;
    const barW = Math.max(6, ((repo.size || 0) / maxSize) * barMaxW);

    ctx.fillStyle = isHover ? accent : fg;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";
    const meta = `${numberFormatter.format(repo.size ?? 0)} KB${repo.language ? ` · ${repo.language}` : ""}`;
    ctx.fillText(repo.name, padX, y + 14);
    ctx.fillStyle = muted;
    const metaW = ctx.measureText(meta).width;
    ctx.fillText(meta, w - padX - metaW, y + 14);

    ctx.fillStyle = border;
    ctx.fillRect(padX, barY, barMaxW, barH);
    ctx.fillStyle = isHover ? accent : muted;
    ctx.fillRect(padX, barY, barW, barH);
  });
}

if (repoChart) {
  repoChart.addEventListener("pointermove", (e) => {
    if (!Array.isArray(lastFetchPayload) || !lastFetchPayload.length) return;
    const rect = repoChart.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const padY = 14;
    const rowHeight = (rect.height - padY * 2) / lastFetchPayload.length;
    const next = Math.floor((y - padY) / rowHeight);
    const clamped = next >= 0 && next < lastFetchPayload.length ? next : -1;
    if (clamped !== hoveredBar) {
      hoveredBar = clamped;
      drawRepoChart();
    }
  });
  repoChart.addEventListener("pointerleave", () => {
    if (hoveredBar !== -1) {
      hoveredBar = -1;
      drawRepoChart();
    }
  });
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => drawRepoChart()).observe(repoChart);
  } else {
    window.addEventListener("resize", () => drawRepoChart());
  }
  drawRepoChart();
}

if (typeof IntersectionObserver === "function") {
  const sectionObserver = new IntersectionObserver((entries) => {
    let changed = false;
    entries.forEach((entry) => {
      const heading = entry.target.querySelector("h2")?.textContent?.trim();
      if (!heading) return;
      if (entry.isIntersecting && !visibleSections.has(heading)) {
        visibleSections.add(heading);
        changed = true;
      } else if (!entry.isIntersecting && visibleSections.has(heading)) {
        visibleSections.delete(heading);
        changed = true;
      }
    });
    if (changed) renderXray();
  }, { threshold: 0.1 });

  document.querySelectorAll("main > section[aria-labelledby]").forEach((section) => {
    sectionObserver.observe(section);
  });
}
