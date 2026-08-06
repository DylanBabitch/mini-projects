async function getMeta() {
  return chrome.runtime.sendMessage({ type: "atlasplus:getMeta" });
}

function fmt(n) {
  return n == null ? "–" : n.toLocaleString();
}

async function render() {
  const meta = await getMeta();

  const warnEl = document.getElementById("warn");
  warnEl.innerHTML = "";
  if (meta.loggedOut) {
    warnEl.innerHTML = `<div class="warn">Looks like you're logged out of Atlas. Log in, then click "Run a batch now" or unpause.</div>`;
  } else if (meta.lastError) {
    warnEl.innerHTML = `<div class="warn">Last error: ${meta.lastError}</div>`;
  }

  document.getElementById("indexed").textContent = meta.indexComplete
    ? `${fmt(meta.indexedCount)} (complete)`
    : `${fmt(meta.indexedCount)}${meta.totalCourses ? " / " + fmt(meta.totalCourses) : ""}…`;

  document.getElementById("enriched").textContent = `${fmt(meta.enrichedCount)}${
    meta.totalCourses ? " / " + fmt(meta.totalCourses) : ""
  }`;

  const total = meta.totalCourses || 1;
  const pct = meta.indexComplete ? Math.min(100, (meta.enrichedCount / total) * 100) : 0;
  document.getElementById("bar").style.width = `${pct}%`;

  document.getElementById("toggle").textContent = meta.paused ? "Resume" : "Pause";
}

document.getElementById("toggle").addEventListener("click", async () => {
  const meta = await getMeta();
  await chrome.runtime.sendMessage({ type: "atlasplus:setPaused", paused: !meta.paused });
  render();
});

document.getElementById("tickNow").addEventListener("click", async () => {
  document.getElementById("tickNow").textContent = "Running…";
  await chrome.runtime.sendMessage({ type: "atlasplus:tickNow" });
  document.getElementById("tickNow").textContent = "Run a batch now";
  render();
});

document.getElementById("export").addEventListener("click", async () => {
  const btn = document.getElementById("export");
  btn.textContent = "Exporting…";
  const courses = await chrome.runtime.sendMessage({ type: "atlasplus:exportData" });
  const blob = new Blob([JSON.stringify(courses)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "courses.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  btn.textContent = "Export dataset (.json)";
});

document.getElementById("refresh").addEventListener("click", async () => {
  if (!confirm("This clears all locally stored course data and rebuilds it from scratch. Continue?")) {
    return;
  }
  document.getElementById("refresh").textContent = "Rebuilding…";
  await chrome.runtime.sendMessage({ type: "atlasplus:refresh" });
  document.getElementById("refresh").textContent = "Refresh dataset (new semester)";
  render();
});

render();
