/* Upload instructions → preview → build a project. Uses state/commit/$ from chunker.js. */
let parsed = null;

function showStatus(html, kind = "warn") {
  $("parseStatus").innerHTML = html ? `<div class="notice ${kind}">${html}</div>` : "";
}

function showPreview(result) {
  parsed = result;
  $("fName").value = result.name;
  $("fDue").value = result.due ? result.due.date : addDays(todayISO(), 14);
  $("fTime").value = result.due ? result.due.time : "23:59";

  const total = result.tasks.reduce((a, t) => a + t.minutes, 0);
  const notes = [];
  notes.push(`<div class="notice good">${result.tasks.length} chunks · ${fmtMin(total)} total` +
    (result.structured ? ` · ${result.sections} sections found` : "") +
    (result.isGroup ? " · group project" : "") + `</div>`);
  if (!result.due) notes.push(`<div class="notice warn">I couldn't find a due date. Please set it above.</div>`);
  else notes.push(`<p class="lead" style="margin:4px 0">Due date found in: "${esc(shortTitle(result.due.line, 120))}"</p>`);
  if (!result.structured) notes.push(`<div class="notice warn">I couldn't find a list of parts (bullets or numbered sections), so this is a general plan. Edit the chunks after you build it.</div>`);
  if (result.rubricCount) {
    const ok = Math.abs(result.rubricPts - result.tasks.reduce((a, t) => a + t.pts, 0)) < 0.01;
    notes.push(`<div class="notice ${ok ? "good" : "warn"}">Rubric: ${result.rubricCount} graded items worth ${+result.rubricPts.toFixed(2)} points.
      ${ok ? "Every point is attached to a chunk." : "Some points weren't matched. Check them after you build."}</div>`);
  }
  $("foundNotes").innerHTML = notes.join("");

  let lastPhase = null;
  $("foundList").innerHTML = result.tasks.map(t => {
    const head = t.phase !== lastPhase ? `<div class="f ph"><span>${esc(t.phase)}</span><span></span></div>` : "";
    lastPhase = t.phase;
    return head + `<div class="f"><span>${esc(t.title)}</span><span>${t.pts ? t.pts + " pts · " : ""}${t.minutes} min</span></div>`;
  }).join("");
  $("preview").hidden = false;
  $("preview").scrollIntoView({ behavior: "smooth", block: "start" });
}

function readText(text) {
  if (!text || text.trim().length < 40) {
    showStatus("There isn't enough text to read. If this is a scanned PDF (a picture of a page), paste the text instead.", "bad");
    return;
  }
  let r = parseInstructions(text);
  if (!r.structured) r = genericPlan(r);
  showStatus("");
  showPreview(r);
}

async function readFile(file) {
  if (!file) return;
  showStatus(`Reading <strong>${esc(file.name)}</strong>…`);
  try {
    readText(await extractText(file));
  } catch (err) {
    console.error(err);
    showStatus("I couldn't read that file. Try a PDF, a .docx, or paste the text instead.", "bad");
  }
}

$("instrFile").addEventListener("change", e => { readFile(e.target.files[0]); e.target.value = ""; });
$("readPasted").addEventListener("click", () => readText($("instrText").value));

const drop = $("drop");
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => readFile(e.dataTransfer.files[0]));

$("cancelBtn").addEventListener("click", () => { $("preview").hidden = true; parsed = null; });
$("buildBtn").addEventListener("click", () => {
  if (!parsed) return;
  const p = newProject("blank");
  p.name = $("fName").value.trim() || parsed.name;
  p.due = $("fDue").value || addDays(todayISO(), 14);
  p.dueTime = $("fTime").value || "23:59";
  p.tasks = parsed.tasks.map(t => ({ id: uid(), phase: t.phase, title: t.title, minutes: t.minutes, pts: t.pts, who: "", progress: 0 }));
  state.projects.push(p);
  state.currentId = p.id;
  commit();
  $("preview").hidden = true;
  parsed = null;
  showStatus(`Built "<strong>${esc(p.name)}</strong>". Check the chunks below, then <a href="timeline.html">see your timeline →</a>`, "good");
});
