/* Reads assignment instructions (PDF, Word .docx, .txt, or pasted text) and builds a chunk plan.
   Everything happens in the browser. The file is never uploaded anywhere.

   How it reads the instructions:
   - Due date + time: the date on a line that says "due" (or the first date it finds).
   - Structure: "Chapter/Part/Section/Unit ..." headings > numbered items "1." > bullets "•".
     Each bullet (or numbered item with no bullets) becomes chunks.
   - Rubric: after a line mentioning "rubric", lines ending in a number ("SWOT analysis 0.5")
     are rubric items. Each one is matched to the chunk it's about; anything unmatched becomes
     a "Final checks" chunk so nothing graded gets forgotten.
   - Requirements: cover page, format/font/margins, citations/references, group work.
*/

/* ---------- text extraction (browser only) ---------- */
async function extractText(file) {
  const name = file.name.toLowerCase();
  if (name.endsWith(".pdf")) return pdfToText(await file.arrayBuffer());
  if (name.endsWith(".docx")) {
    await loadScript("vendor/mammoth.browser.min.js");
    const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return r.value;
  }
  return file.text();
}

function loadScript(src) {
  return new Promise((ok, fail) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error("Couldn't load " + src));
    document.head.appendChild(s);
  });
}

async function pdfToText(buf) {
  await loadScript("vendor/pdf.min.js");
  const pdfjs = window.pdfjsLib;
  pdfjs.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { items } = await page.getTextContent();
    // group text pieces into lines by their vertical position
    const rows = [];
    items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const y = it.transform[5], x = it.transform[4];
      let row = rows.find(r => Math.abs(r.y - y) < 3);
      if (!row) rows.push(row = { y, parts: [] });
      row.parts.push({ x, s: it.str });
    });
    rows.sort((a, b) => b.y - a.y);
    rows.forEach(r => out.push(r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(" ").replace(/\s+/g, " ").trim()));
  }
  return out.join("\n");
}

/* ---------- parsing (pure, works anywhere) ---------- */
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const STOP = new Set(("the and for with from your you are what which how this that into its will would should could " +
  "does have has been their they them other also more most such each than then there these those about after before " +
  "provide conduct describe explain discuss include please using based make sure not need being rather very just can may " +
  "must all any one two our out who why when where while well yes").split(" ")).add("gonzaga");

function stem(w) {
  w = w.toLowerCase();
  for (const suf of ["ations", "ation", "ings", "ing", "ers", "ed", "es", "s"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) {
      w = w.slice(0, -suf.length);
      if (/(.)\1$/.test(w)) w = w.slice(0, -1); // formatt -> format
      return w;
    }
  }
  return w;
}
function tokens(s) {
  return [...new Set(String(s).toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !STOP.has(w)).map(stem))];
}

function findDue(lines, now) {
  const monthRe = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*\([^)]*\))?,?\s*(\d{4})?/i;
  const numRe = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/;
  const timeRe = /\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?/i;
  const ordered = [...lines.filter(l => /\bdue\b/i.test(l)), ...lines];
  for (const line of ordered) {
    let m = line.match(monthRe), y, mo, d;
    if (m) { mo = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); d = +m[2]; y = m[3] ? +m[3] : null; }
    else if ((m = line.match(numRe)) && +m[1] <= 12 && +m[2] <= 31) { mo = +m[1] - 1; d = +m[2]; y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null; }
    else continue;
    if (!y) { y = now.getFullYear(); if (new Date(y, mo, d) < new Date(now.getFullYear(), now.getMonth(), now.getDate())) y++; }
    let time = "23:59";
    const t = line.match(timeRe);
    if (t) {
      let h = +t[1] % 12; if (t[3].toLowerCase() === "p") h += 12;
      time = `${String(h).padStart(2, "0")}:${t[2] || "00"}`;
    } else if (/\bnoon\b/i.test(line)) time = "12:00";
    const iso = `${y}-${String(mo + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    return { date: iso, time, line };
  }
  return null;
}

function findName(text, lines) {
  const code = text.match(/\b([A-Z]{2,5})\s?(\d{3}[A-Z]?)\b/);
  const deliv = text.match(/deliverable is (?:your|a|an|the)\s+([A-Za-z][A-Za-z ]{2,40}?)(?:[,.;]| which| that| due)/i);
  let what = deliv ? deliv[1].trim() : "";
  if (!what) {
    const t = lines.slice(0, 12).find(l => l.length < 70 && /(assignment|project|paper|report|essay|plan|presentation|lab|proposal)/i.test(l));
    if (t) what = t.replace(/\b(instructions?|guidelines|overview|prompt)\b/ig, "").replace(/\s+/g, " ").trim();
  }
  const c = code ? code[1] + code[2] : "";
  if (what && c && what.replace(/\s/g, "").includes(c)) return what.replace(/\s+[–—-]\s+/, " · ");
  return [c, what].filter(Boolean).join(" ") || "My assignment";
}

function shortTitle(s, max = 130) {
  s = s.replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1).replace(/\s\S*$/, "") + "…" : s;
}

/* How long a part should take, and whether it needs a separate research chunk. */
function chunksFor(text) {
  const t = text.toLowerCase();
  const bigThink = /(analy|research|swot|pestel|matrix|compare|evaluat|investigat|competit|segment|literature|sources|data)/.test(t);
  const make = /(design|create|\bbuild|\bdraw\b|\bmaps?\b|chart|graph|poster|slides?\b|\bad\b|video|diagram|prototype|mock-?up)/.test(t);
  const tiny = /(statement|define|\blist\b|\bname\b|\btitle\b|thesis)/.test(t) && text.length < 90;
  const extra = text.length > 220 ? 10 : 0;
  const title = shortTitle(text);
  const pre = (word, re) => (re.test(title) ? "" : word + ": ") + title;
  if (tiny) return [{ title, minutes: 20, main: true }];
  if (make) return [{ title: pre("Create", /^(create|design|make|build|draw)\b/i), minutes: 45, main: true }];
  if (bigThink) return [{ title: pre("Research", /^research\b/i), minutes: 40 }, { title: "Write up: " + title, minutes: 30 + extra, main: true }];
  return [{ title, minutes: 30 + extra, main: true }];
}

function parseInstructions(text, now = new Date()) {
  const raw = String(text).split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim());

  const chapRe = /^(chapter|part|unit|section|module|phase|step|week)\s+([ivxlc]+|\d+|[a-z])\b[.:)\-–]?\s*(.*)$/i;
  const numRe = /^(\d{1,2}|[a-h])[.)]\s+(.+)$/;
  const bulRe = /^(?:[•●▪◦■□➢►\-\*–·]|o(?=\s+[A-Z]))\s*(.+)$/;
  const rubricLineRe = /^(.*[a-z].*?)\s+(\d{1,3}(?:\.\d{1,2})?)\s*(?:pts?\.?|points?|%)?$/i;

  // pass 1: classify lines, join wrapped lines onto the item they belong to
  const items = []; // {kind, text}
  let inRubric = false, gap = false;
  raw.forEach(line => {
    if (!line) { gap = true; return; }
    const afterGap = gap; gap = false;
    if (/\brubric\b/i.test(line) && line.length < 80) { inRubric = true; items.push({ kind: "rubricHead", text: line }); return; }
    let m;
    if (inRubric) {
      if ((m = line.match(rubricLineRe)) && !/^(total|possible|earned)\b/i.test(m[1]) && +m[2] > 0 && +m[2] <= 100) {
        items.push({ kind: "rubric", text: m[1].trim(), pts: +m[2] });
      }
      return;
    }
    if ((m = line.match(chapRe)) && line.length < 90) items.push({ kind: "chapter", word: m[1], num: m[2], text: m[3] || "" });
    else if ((m = line.match(bulRe))) items.push({ kind: "bullet", text: m[1] });
    else if ((m = line.match(numRe)) && line.length < 200) items.push({ kind: "num", text: m[2] });
    else {
      const prev = items[items.length - 1];
      const newLabel = /^[A-Z][A-Za-z ]{1,25}:/.test(line); // e.g. "Formatting: ..."
      const continues = prev && !afterGap && !newLabel && ["bullet", "num", "para"].includes(prev.kind) &&
        (/^[a-z(]/.test(line) || !/[.?!:]$/.test(prev.text));
      if (continues) prev.text += " " + line;
      else items.push({ kind: "para", text: line });
    }
  });

  // pass 2: build the structure
  const parts = []; // {phase, text, pts}
  let chapter = "", chapterFull = "", section = null;
  const sectionHasBullets = new Map();
  items.forEach(it => {
    if (it.kind === "chapter") {
      const w = it.word.toLowerCase();
      const short = (w === "chapter" ? "Ch." : it.word[0].toUpperCase() + it.word.slice(1).toLowerCase()) + " " + it.num.toUpperCase();
      chapter = short; section = null;
      chapterFull = it.text ? short + " · " + it.text.replace(/\s*\(.*?\)\s*$/, "").slice(0, 40) : short;
    } else if (it.kind === "num") {
      section = { name: it.text.replace(/\s*\(.*?\)\s*$/, "").slice(0, 50), full: it.text, chapter: chapterFull };
      sectionHasBullets.set(section, false);
    } else if (it.kind === "bullet" && (section || chapter)) {
      const phase = [chapter, section && section.name].filter(Boolean).join(" · ") || "Main work";
      parts.push({ phase, text: it.text });
      if (section) sectionHasBullets.set(section, true);
    }
  });
  // numbered items that had no bullets of their own are tasks themselves
  sectionHasBullets.forEach((has, s) => {
    if (!has) parts.push({ phase: s.chapter || "Main work", text: s.full, order: true });
  });
  // keep numbered-only tasks in document order
  if (parts.some(p => p.order)) {
    const ordered = [];
    items.forEach(it => {
      if (it.kind === "num") { const p = parts.find(x => x.order && x.text === it.text && !x.used); if (p) { p.used = true; ordered.push(p); } }
      if (it.kind === "bullet") { const p = parts.find(x => !x.order && x.text === it.text && !x.used); if (p) { p.used = true; ordered.push(p); } }
    });
    parts.splice(0, parts.length, ...ordered);
  }

  const paras = items.filter(i => i.kind === "para").map(i => i.text);
  const allText = raw.join("\n");
  const has = re => paras.find(p => re.test(p));
  const isGroup = /\bgroup\b|\bteam\b/i.test(allText);

  // build the task list
  const tasks = [];
  const add = (phase, title, minutes, extra = {}) => tasks.push({ phase, title, minutes, pts: 0, ...extra });

  add("Get started", "Read the instructions + rubric; highlight every graded part", 20);
  if (isGroup) add("Get started", "Group meeting: agree on the topic and split up the sections", 30);
  const cover = has(/^cover page\b/i), format = has(/^(format|formatting|font)\b|\bmargins?\b|\bfont\b/i);
  const cite = has(/\bcit(e|es|ed|ing|ations?)\b|bibliograph|works cited|reference page|\breferences\b/i);
  if (cover || format) {
    const bits = [];
    if (cover) { const m = cover.match(/should (?:state|include|have|list) ([^]*?)\.(?:\s|$)/i); bits.push("cover page" + (m ? " with " + m[1] : "")); }
    if (format) bits.push(format.replace(/^(format(ting)?|font)\s*:?\s*/i, "").replace(/\.$/, ""));
    add("Get started", "Set up the doc: " + shortTitle(bits.join("; "), 170), 20);
  }
  if (cite) add("Get started", "Pick one citation style and start the reference page", 10);

  const ptsRe = /\s*\((\d+(?:\.\d+)?)\s*(?:pts?\.?|points?)\)/i;
  parts.forEach(p => {
    const m = p.text.match(ptsRe);
    const clean = p.text.replace(ptsRe, "").trim();
    chunksFor(clean).forEach(c => add(p.phase, c.title, c.minutes, { main: !!c.main, src: p, inlinePts: c.main && m ? +m[1] : 0 }));
  });

  // match rubric items to tasks
  const rubric = items.filter(i => i.kind === "rubric");
  const unmatched = [];
  if (!rubric.length) tasks.forEach(t => { t.pts = t.inlinePts || 0; }); // no rubric table: use "(10 points)" notes
  rubric.forEach(r => {
    const rt = tokens(r.text);
    let best = null, bestScore = 0;
    tasks.filter(t => t.main).forEach(t => {
      const tt = tokens(t.src.text), pt = tokens(t.phase);
      const score = rt.filter(w => tt.includes(w)).length * 2 + rt.filter(w => pt.includes(w)).length * 2;
      if (score > bestScore) { bestScore = score; best = t; }
    });
    if (best && bestScore >= 2) best.pts += r.pts;
    else unmatched.push(r);
  });

  const finals = [];
  unmatched.forEach(r => finals.push(["Check: " + shortTitle(r.text.replace(/\b(\w+) \1\b/i, "$1"), 100), /feedback|revis/i.test(r.text) ? 45 : 30, r.pts]));
  const rubricText = unmatched.map(r => r.text).join(" ").toLowerCase();
  if (cite && !/citation|reference|source/.test(rubricText)) finals.push(["Check that every outside point is cited and the reference page matches", 30, 0]);
  if (!/spell|grammar|copyedit|proofread/.test(rubricText)) finals.push(["Proofread for spelling and grammar", 30, 0]);
  if (!/flow|cohes|organiz/.test(rubricText)) finals.push(["Read it start to finish for flow", 30, 0]);
  finals.push(["Final format check and submit" + (format ? " (" + shortTitle(format.replace(/^(format(ting)?|font)\s*:?\s*/i, ""), 60) + ")" : ""), 15, 0]);
  finals.forEach(([title, minutes, pts]) => add("Final checks", title, minutes, { pts }));

  const due = findDue(raw, now);
  return {
    name: findName(allText, raw),
    due,
    isGroup,
    structured: parts.length > 0,
    sections: new Set(parts.map(p => p.phase)).size,
    rubricCount: rubric.length,
    rubricPts: rubric.reduce((a, r) => a + r.pts, 0),
    matchedPts: tasks.filter(t => t.main).reduce((a, t) => a + t.pts, 0),
    tasks: tasks.map(t => ({ phase: t.phase, title: t.title, minutes: t.minutes, pts: Math.round(t.pts * 100) / 100 }))
  };
}

/* When nothing structured was found, fall back to a generic plan named after the assignment. */
function genericPlan(result) {
  const t = TEMPLATES.paper.tasks;
  result.tasks = t.map(([phase, title, minutes]) => ({ phase, title, minutes, pts: 0 }));
  return result;
}

if (typeof module !== "undefined") module.exports = { parseInstructions };
