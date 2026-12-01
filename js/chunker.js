let state = load();
const $ = id => document.getElementById(id);

function P() { return current(state); }
function commit() { save(state); render(); }

function renderHeader() {
  $("projectSel").innerHTML = projectOptions(state);
  $("templateSel").innerHTML = Object.entries(TEMPLATES)
    .map(([k, t]) => `<option value="${k}">${esc(t.label)}</option>`).join("");
  const p = P();
  $("pName").value = p.name;
  $("pDue").value = p.due;
  $("pDueTime").value = p.dueTime;
  $("pMax").value = p.settings.maxChunk;
}

function renderStats() {
  const p = P();
  const max = p.settings.maxChunk;
  const total = p.tasks.reduce((a, t) => a + t.minutes, 0);
  const done = p.tasks.reduce((a, t) => a + Math.min(t.minutes, t.progress || 0), 0);
  const biggest = p.tasks.reduce((a, t) => Math.max(a, t.minutes), 0);
  const tooBig = p.tasks.filter(t => t.minutes > max).length;
  const pts = p.tasks.reduce((a, t) => a + (Number(t.pts) || 0), 0);
  const pct = total ? Math.round(done / total * 100) : 0;

  $("stats").innerHTML = `
    <div class="stat"><div class="n">${fmtMin(total)}</div><div class="l">Whole assignment</div></div>
    <div class="stat"><div class="n">${p.tasks.length}</div><div class="l">Chunks</div></div>
    <div class="stat ${biggest > max ? "bad" : "good"}"><div class="n">${fmtMin(biggest)}</div><div class="l">Biggest chunk (limit ${max} min)</div></div>
    <div class="stat good"><div class="n">${pct}%</div><div class="l">Done (${fmtMin(done)})</div></div>
    ${pts ? `<div class="stat"><div class="n">${pts.toFixed(1)}</div><div class="l">Rubric points covered</div></div>` : ""}`;
  $("progressBar").style.width = pct + "%";
  $("bigNotice").innerHTML = tooBig
    ? `<div class="notice bad">${tooBig} chunk${tooBig > 1 ? "s are" : " is"} bigger than ${max} minutes. Big chunks are the ones that get put off. Split them.</div>`
    : (total ? `<div class="notice good">Every chunk is ${max} minutes or less. None of these is a "4-hour" task anymore.</div>` : "");
}

function renderTasks() {
  const p = P();
  const max = p.settings.maxChunk;
  if (!p.tasks.length) {
    $("tasks").innerHTML = `<p class="lead" style="margin-top:12px">No chunks yet. Use "Break down a big task" above or "+ Add one chunk".</p>`;
    return;
  }
  // group by phase, keeping order of first appearance
  const groups = [];
  p.tasks.forEach((t, i) => {
    let g = groups.find(g => g.phase === t.phase);
    if (!g) groups.push(g = { phase: t.phase, items: [] });
    g.items.push({ t, i });
  });
  $("tasks").innerHTML = groups.map(g => {
    const mins = g.items.reduce((a, x) => a + x.t.minutes, 0);
    return `<div class="phase"><h3>${esc(g.phase || "Other")} <span class="meta" style="font-weight:400">· ${fmtMin(mins)}</span></h3>
      ${g.items.map(({ t, i }) => `
        <div class="task ${isDone(t) ? "done" : ""} ${t.minutes > max ? "too-big" : ""}" data-id="${t.id}">
          <input type="checkbox" data-act="done" ${isDone(t) ? "checked" : ""} aria-label="Done">
          <div>
            <input class="t-title" data-field="title" value="${esc(t.title)}" aria-label="Chunk">
            <div class="meta">
              ${t.pts ? `<span class="pts">${Number(t.pts).toFixed(1)} pts</span> ` : ""}
              ${t.minutes > max ? `<span class="flag">Too big. Split it.</span> ` : ""}
              ${t.progress && !isDone(t) ? `${fmtMin(t.progress)} done so far` : ""}
            </div>
          </div>
          <div><input type="number" min="5" step="5" data-field="minutes" value="${t.minutes}" aria-label="Minutes" title="Minutes"><div class="meta">minutes</div></div>
          <div><input data-field="who" value="${esc(t.who)}" placeholder="Who?" aria-label="Who"><div class="meta">who</div></div>
          <div class="actions no-print">
            <button class="ghost small" data-act="up" ${i === 0 ? "disabled" : ""} title="Move up">↑</button>
            <button class="ghost small" data-act="down" ${i === p.tasks.length - 1 ? "disabled" : ""} title="Move down">↓</button>
            <button class="ghost small" data-act="split" title="Split into smaller chunks">Split</button>
            <button class="danger small" data-act="del" title="Delete">✕</button>
          </div>
        </div>`).join("")}
    </div>`;
  }).join("");
}

function render() { renderHeader(); renderStats(); renderTasks(); }

/* ---------- events ---------- */
$("projectSel").addEventListener("change", e => { state.currentId = e.target.value; commit(); });
$("newBtn").addEventListener("click", () => {
  const p = newProject($("templateSel").value);
  state.projects.push(p);
  state.currentId = p.id;
  commit();
});
$("delBtn").addEventListener("click", () => {
  const p = P();
  if (!confirm(`Delete "${p.name}"? This can't be undone.`)) return;
  state.projects = state.projects.filter(x => x.id !== p.id);
  if (!state.projects.length) state.projects.push(newProject("blank"));
  state.currentId = state.projects[0].id;
  commit();
});
$("pName").addEventListener("change", e => { P().name = e.target.value || "Untitled"; commit(); });
$("pDue").addEventListener("change", e => { if (e.target.value) { P().due = e.target.value; commit(); } });
$("pDueTime").addEventListener("change", e => { P().dueTime = e.target.value || "23:59"; commit(); });
$("pMax").addEventListener("change", e => {
  P().settings.maxChunk = Math.min(120, Math.max(10, Number(e.target.value) || 45));
  commit();
});

$("bigForm").addEventListener("submit", e => {
  e.preventDefault();
  const p = P();
  const minutes = Math.round(Number($("bHours").value) * 60);
  const base = { id: uid(), phase: $("bPhase").value.trim() || "My tasks", title: $("bTitle").value.trim(), minutes, pts: 0, who: "", progress: 0 };
  const chunks = minutes > p.settings.maxChunk ? splitTask(base, p.settings.maxChunk) : [base];
  // put new chunks after the last task in the same phase, or at the end
  let at = p.tasks.length;
  for (let i = p.tasks.length - 1; i >= 0; i--) if (p.tasks[i].phase === base.phase) { at = i + 1; break; }
  p.tasks.splice(at, 0, ...chunks);
  $("bTitle").value = "";
  commit();
});

$("addBtn").addEventListener("click", () => {
  const p = P();
  const phase = p.tasks.length ? p.tasks[p.tasks.length - 1].phase : "My tasks";
  p.tasks.push({ id: uid(), phase, title: "New chunk", minutes: 30, pts: 0, who: "", progress: 0 });
  commit();
});

$("splitAllBtn").addEventListener("click", () => {
  const p = P();
  const max = p.settings.maxChunk;
  p.tasks = p.tasks.flatMap(t => t.minutes > max && !isDone(t) ? splitTask(t, max) : [t]);
  commit();
});

$("tasks").addEventListener("change", e => {
  const row = e.target.closest(".task"); if (!row) return;
  const p = P();
  const t = p.tasks.find(x => x.id === row.dataset.id);
  const f = e.target.dataset.field;
  if (e.target.dataset.act === "done") {
    if (e.target.checked) t.progress = t.minutes;
    else { t.progress = 0; p.log = p.log.filter(l => l.taskId !== t.id); }
  } else if (f === "minutes") {
    t.minutes = Math.max(5, Math.round(Number(e.target.value) || 5));
    t.progress = Math.min(t.progress || 0, t.minutes);
  } else if (f) {
    t[f] = e.target.value;
  }
  commit();
});

$("tasks").addEventListener("click", e => {
  const btn = e.target.closest("button"); if (!btn) return;
  const row = btn.closest(".task");
  const p = P();
  const i = p.tasks.findIndex(x => x.id === row.dataset.id);
  const t = p.tasks[i];
  switch (btn.dataset.act) {
    case "up": [p.tasks[i - 1], p.tasks[i]] = [p.tasks[i], p.tasks[i - 1]]; break;
    case "down": [p.tasks[i + 1], p.tasks[i]] = [p.tasks[i], p.tasks[i + 1]]; break;
    case "split": p.tasks.splice(i, 1, ...splitTask(t, Math.min(p.settings.maxChunk, Math.ceil(t.minutes / 2)))); break;
    case "del":
      p.tasks.splice(i, 1);
      p.log = p.log.filter(l => l.taskId !== t.id);
      break;
    default: return;
  }
  commit();
});

$("exportBtn").addEventListener("click", () => {
  const p = P();
  const blob = new Blob([JSON.stringify(p, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (p.name || "assignment").replace(/[^\w-]+/g, "_") + ".json";
  a.click();
  URL.revokeObjectURL(a.href);
});
$("importFile").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const p = JSON.parse(await f.text());
    if (!Array.isArray(p.tasks)) throw new Error("bad file");
    p.id = uid();
    p.settings = { ...defaultSettings(), ...(p.settings || {}) };
    p.log = Array.isArray(p.log) ? p.log : [];
    state.projects.push(p);
    state.currentId = p.id;
    commit();
  } catch (err) {
    alert("That file doesn't look like a Chunker assignment.");
  }
  e.target.value = "";
});

render();
