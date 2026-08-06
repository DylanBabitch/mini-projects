// Injects an "Atlas Plus" catalog search panel on the Browse Courses page.
// It queries the locally-built IndexedDB catalog (see background.js), so it
// can filter/sort by workload and median grade across the *entire* catalog,
// not just whatever page of results Atlas's own filters currently show.
//
// This deliberately does not try to hijack Atlas's own Vue-rendered results
// grid — that DOM is actively managed by their framework and would fight
// any in-place edits. Instead it adds a clearly separate section with its
// own results list, built from data your session already legitimately
// fetched from Atlas.

(async function main() {
  if (location.pathname.replace(/\/+$/, "") !== "/courses") return;

  const dbUrl = chrome.runtime.getURL("db.js");
  const gradesUrl = chrome.runtime.getURL("grades.js");
  const { getAllCourses } = await import(dbUrl);
  const { GRADE_ORDER } = await import(gradesUrl);

  const PAGE_SIZE = 24;

  const state = {
    query: "",
    subject: "",
    workloadMin: 0,
    workloadMax: 100,
    gradeMin: 0,
    gradeMax: GRADE_ORDER.length - 1,
    onlyEnriched: false,
    sortField: "code",
    sortDir: "asc",
    page: 1,
  };

  function waitForAnchor() {
    return new Promise((resolve) => {
      const existing = document.querySelector(".browse-filters-wrapper");
      if (existing) return resolve(existing);
      const obs = new MutationObserver(() => {
        const el = document.querySelector(".browse-filters-wrapper");
        if (el) {
          obs.disconnect();
          resolve(el);
        }
      });
      obs.observe(document.body, { childList: true, subtree: true });
    });
  }

  const anchor = await waitForAnchor();

  const root = document.createElement("div");
  root.id = "atlasplus-root";
  root.innerHTML = `
    <div class="atlasplus-header">
      <h3>Atlas Plus — Search by Workload &amp; Median Grade</h3>
      <span class="atlasplus-status" id="atlasplus-status">loading local catalog…</span>
    </div>
    <div class="atlasplus-controls">
      <input type="text" id="atlasplus-query" placeholder="Search subject, code, or title (e.g. EECS 281)" />
      <div class="atlasplus-field">
        <label>Workload % (0 = light, 100 = heavy)</label>
        <div class="atlasplus-range-row">
          <input type="number" id="atlasplus-workload-min" min="0" max="100" value="0" />
          <span>to</span>
          <input type="number" id="atlasplus-workload-max" min="0" max="100" value="100" />
        </div>
      </div>
      <div class="atlasplus-field">
        <label>Median grade</label>
        <div class="atlasplus-range-row">
          <select id="atlasplus-grade-min"></select>
          <span>to</span>
          <select id="atlasplus-grade-max"></select>
        </div>
      </div>
      <div class="atlasplus-field">
        <label>Sort by</label>
        <div class="atlasplus-range-row">
          <select id="atlasplus-sort-field">
            <option value="code">Course code</option>
            <option value="workload">Workload</option>
            <option value="medianGradeRank">Median grade</option>
          </select>
          <select id="atlasplus-sort-dir">
            <option value="asc">Ascending</option>
            <option value="desc">Descending</option>
          </select>
        </div>
      </div>
      <label class="atlasplus-checkbox">
        <input type="checkbox" id="atlasplus-only-enriched" />
        Only show courses with data loaded
      </label>
    </div>
    <div class="atlasplus-results" id="atlasplus-results"></div>
    <div class="atlasplus-pagination" id="atlasplus-pagination"></div>
  `;
  anchor.insertAdjacentElement("afterend", root);

  const gradeMinSel = root.querySelector("#atlasplus-grade-min");
  const gradeMaxSel = root.querySelector("#atlasplus-grade-max");
  GRADE_ORDER.forEach((g, i) => {
    gradeMinSel.add(new Option(g, i));
    gradeMaxSel.add(new Option(g, i));
  });
  gradeMinSel.value = "0";
  gradeMaxSel.value = String(GRADE_ORDER.length - 1);

  let allCourses = [];

  async function loadData() {
    allCourses = await getAllCourses();
    render();
  }

  function statusText() {
    const enriched = allCourses.filter((c) => c.enrichedAt).length;
    return `${allCourses.length.toLocaleString()} courses indexed · ${enriched.toLocaleString()} enriched with workload/grade data`;
  }

  function matches(course) {
    if (state.onlyEnriched && !course.enrichedAt) return false;

    if (state.query) {
      const q = state.query.toLowerCase();
      const hay = `${course.subject || ""} ${course.catalogNumber || ""} ${course.code || ""} ${course.title || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (course.workload != null) {
      if (course.workload < state.workloadMin || course.workload > state.workloadMax) {
        return false;
      }
    } else if (state.workloadMin > 0 || state.workloadMax < 100) {
      return false; // filter active but no data yet -> exclude
    }

    if (course.medianGradeRank != null) {
      if (course.medianGradeRank < state.gradeMin || course.medianGradeRank > state.gradeMax) {
        return false;
      }
    } else if (state.gradeMin > 0 || state.gradeMax < GRADE_ORDER.length - 1) {
      return false;
    }

    return true;
  }

  function sortCourses(list) {
    const dir = state.sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      let av = a[state.sortField];
      let bv = b[state.sortField];
      if (state.sortField === "code") {
        av = a.code || "";
        bv = b.code || "";
        return av.localeCompare(bv) * dir;
      }
      // Nulls (no data yet) always sort last, regardless of direction.
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      return (av - bv) * dir;
    });
  }

  function render() {
    root.querySelector("#atlasplus-status").textContent = statusText();

    const filtered = sortCourses(allCourses.filter(matches));
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * PAGE_SIZE;
    const pageItems = filtered.slice(start, start + PAGE_SIZE);

    const resultsEl = root.querySelector("#atlasplus-results");
    if (pageItems.length === 0) {
      resultsEl.innerHTML = `<p class="atlasplus-empty">No courses match these filters yet. If the catalog is still indexing/enriching in the background, try again in a bit.</p>`;
    } else {
      resultsEl.innerHTML = pageItems.map(cardHtml).join("");
    }

    const pag = root.querySelector("#atlasplus-pagination");
    pag.innerHTML = "";
    if (totalPages > 1) {
      const prev = document.createElement("button");
      prev.textContent = "‹ Prev";
      prev.disabled = state.page <= 1;
      prev.onclick = () => {
        state.page -= 1;
        render();
      };
      const label = document.createElement("span");
      label.textContent = ` Page ${state.page} of ${totalPages} (${filtered.length.toLocaleString()} results) `;
      const next = document.createElement("button");
      next.textContent = "Next ›";
      next.disabled = state.page >= totalPages;
      next.onclick = () => {
        state.page += 1;
        render();
      };
      pag.append(prev, label, next);
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function cardHtml(c) {
    const workload = c.workload != null ? `${c.workload}%` : "—";
    const grade = c.medianGrade || "—";
    return `
      <a class="atlasplus-card" href="${escapeHtml(c.href)}">
        <div class="atlasplus-card-top">
          <span class="atlasplus-code">${escapeHtml(c.subject || "")} ${escapeHtml(c.catalogNumber || "")}</span>
          <span class="atlasplus-stat" title="Workload">🏋 ${escapeHtml(workload)}</span>
          <span class="atlasplus-stat" title="Median grade">🎓 ${escapeHtml(grade)}</span>
        </div>
        <div class="atlasplus-title">${escapeHtml(c.title || "")}</div>
      </a>
    `;
  }

  // --- wire up controls ---
  root.querySelector("#atlasplus-query").addEventListener("input", (e) => {
    state.query = e.target.value.trim();
    state.page = 1;
    render();
  });
  root.querySelector("#atlasplus-workload-min").addEventListener("input", (e) => {
    state.workloadMin = Number(e.target.value) || 0;
    state.page = 1;
    render();
  });
  root.querySelector("#atlasplus-workload-max").addEventListener("input", (e) => {
    state.workloadMax = Number(e.target.value) || 100;
    state.page = 1;
    render();
  });
  gradeMinSel.addEventListener("change", (e) => {
    state.gradeMin = Number(e.target.value);
    state.page = 1;
    render();
  });
  gradeMaxSel.addEventListener("change", (e) => {
    state.gradeMax = Number(e.target.value);
    state.page = 1;
    render();
  });
  root.querySelector("#atlasplus-sort-field").addEventListener("change", (e) => {
    state.sortField = e.target.value;
    render();
  });
  root.querySelector("#atlasplus-sort-dir").addEventListener("change", (e) => {
    state.sortDir = e.target.value;
    render();
  });
  root.querySelector("#atlasplus-only-enriched").addEventListener("change", (e) => {
    state.onlyEnriched = e.target.checked;
    state.page = 1;
    render();
  });

  await loadData();

  // Refresh periodically while the tab is open so results fill in as the
  // background job indexes/enriches more of the catalog.
  setInterval(loadData, 15000);
})();
