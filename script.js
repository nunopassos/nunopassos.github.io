const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const xrayToggle = document.getElementById("xray-toggle");
const xrayPanel = document.getElementById("xray-panel");
const xrayState = document.getElementById("xray-state");
const xrayInspect = document.getElementById("xray-inspect");
const xrayLog = document.getElementById("xray-log");
const xrayHtml = document.getElementById("xray-html");
const xrayCss = document.getElementById("xray-css");
const xrayJs = document.getElementById("xray-js");
const reposRefresh = document.getElementById("repos-refresh");
const reposStatus = document.getElementById("repos-status");
const reposList = document.getElementById("repos-list");

const trace = [];
let sourcesLoaded = false;

function recordTrace(entry) {
  trace.unshift(entry);
  if (trace.length > 5) {
    trace.pop();
  }
  renderXray();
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
    themeToggle.textContent = `Switch to ${next} mode`;
    themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
  }
  renderXray();
}

function setXray(enabled) {
  root.dataset.xray = enabled ? "on" : "off";
  if (xrayToggle) {
    xrayToggle.textContent = `X-Ray: ${enabled ? "on" : "off"}`;
    xrayToggle.setAttribute("aria-pressed", String(enabled));
  }
  if (xrayPanel) {
    xrayPanel.hidden = !enabled;
  }
  if (enabled && !sourcesLoaded) {
    loadSources();
  }
  renderXray();
}

async function loadSources() {
  sourcesLoaded = true;
  const loadText = async (path, target, fallback) => {
    if (!target) return;
    try {
      const res = await fetch(path);
      if (!res.ok) throw new Error(res.statusText);
      target.textContent = (await res.text()).trim();
    } catch {
      target.textContent = fallback;
    }
  };
  await Promise.all([
    loadText("styles.css", xrayCss, "/* Open over http(s) to load styles.css */"),
    loadText("script.js", xrayJs, "// Open over http(s) to load script.js")
  ]);
}

function inspectElement(el) {
  if (root.dataset.xray !== "on" || !xrayInspect || !el) return;
  if (xrayPanel && xrayPanel.contains(el)) return;
  const target = el.closest("main section, main header, main h1, main h2, main p, main ul, main li, main a, main button, main");
  if (!target) return;
  const tag = target.tagName.toLowerCase();
  const id = target.id ? `#${target.id}` : "";
  const rect = target.getBoundingClientRect();
  const cs = getComputedStyle(target);
  xrayInspect.textContent =
    `<${tag}${id}> | ${Math.round(rect.width)}x${Math.round(rect.height)}px | font: ${cs.fontSize} | color: ${cs.color}`;
}

async function fetchRepos() {
  if (!reposStatus || !reposList) return;
  const url = "https://api.github.com/users/nunopassos/repos?sort=updated&per_page=3";
  reposStatus.textContent = "Fetching from GitHub API…";
  const started = performance.now();
  try {
    const res = await fetch(url);
    const ms = Math.round(performance.now() - started);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const repos = await res.json();
    reposList.innerHTML = "";
    for (const repo of repos) {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = repo.html_url;
      link.textContent = repo.name;
      li.appendChild(link);
      if (repo.description) {
        li.append(` — ${repo.description}`);
      }
      reposList.appendChild(li);
    }
    reposStatus.textContent = `Loaded ${repos.length} repos (${ms}ms)`;
    recordTrace(`fetch(${res.status}) -> ${repos.length} repos in ${ms}ms`);
  } catch (err) {
    reposStatus.textContent = `Could not load repos (${err.message})`;
    recordTrace(`fetch failed: ${err.message}`);
  }
}

function renderXray() {
  if (root.dataset.xray !== "on") {
    return;
  }
  if (xrayState) {
    const styles = getComputedStyle(root);
    const entries = [
      ["data-theme", root.dataset.theme || "unset"],
      ["localStorage.theme", localStorage.getItem("theme") || "none"],
      ["--bg", styles.getPropertyValue("--bg").trim()],
      ["--fg", styles.getPropertyValue("--fg").trim()]
    ];
    xrayState.innerHTML = entries
      .map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`)
      .join("");
  }
  if (xrayLog) {
    xrayLog.innerHTML = trace.map((item) => `<li>${item}</li>`).join("");
  }
  if (xrayHtml) {
    const main = document.querySelector("main");
    if (main) {
      const clone = main.cloneNode(true);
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
    applyTheme(nextTheme);
    recordTrace(`click #theme-toggle -> set "${nextTheme}" & saved`);
  });
}

if (xrayToggle) {
  xrayToggle.addEventListener("click", () => {
    const nextXray = root.dataset.xray !== "on";
    setXray(nextXray);
    recordTrace(`click #xray-toggle -> X-Ray ${nextXray ? "on" : "off"}`);
  });
}

if (reposRefresh) {
  reposRefresh.addEventListener("click", () => fetchRepos());
}

fetchRepos();

document.addEventListener("mouseover", (e) => inspectElement(e.target));
document.addEventListener("focusin", (e) => inspectElement(e.target));
