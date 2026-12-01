/* Shared data + logic for the Assignment Chunker and Timeline Planner.
   Everything is saved in this browser's localStorage, so both tools see the same projects. */

const STORE_KEY = "chunker.v1";

/* ---------- date helpers (all dates are local "YYYY-MM-DD" strings) ---------- */
function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function fromISO(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function todayISO() { return toISO(new Date()); }
function addDays(iso, n) { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
function niceDate(iso) {
  return fromISO(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
function fmtMin(m) {
  m = Math.round(m);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function uid() { return Math.random().toString(36).slice(2, 10); }

/* ---------- templates ---------- */
/* MKTG310 template follows the "Marketing Plan Layout" and "Project Report Grading Rubric"
   in the MKTG310 Project Report Instructions. pts = rubric points for that part. */
const TEMPLATES = {
  mktg310: {
    label: "MKTG310 Marketing Plan (Gonzaga sustainability)",
    name: "MKTG310 Marketing Plan",
    due: "2026-12-14",
    dueTime: "23:59",
    tasks: [
      ["Get started", "Read the instructions + rubric; highlight the 12 graded sections", 20, 0],
      ["Get started", "Group meeting: pick the sustainability initiative and split up sections", 30, 0],
      ["Get started", "Set up shared doc: cover page (topic, names, submission date, MKTG310), Times New Roman 12 pt, 1\" margins, chapter headings", 20, 0],
      ["Get started", "Pick ONE citation style (APA or MLA) and start the reference page", 10, 0],

      ["Ch. I · Company", "Research GU's sustainability initiative: what it is and when it was adopted", 40, 0],
      ["Ch. I · Company", "Growth strategy analysis: place the initiative on the Ansoff matrix", 40, 0.5],
      ["Ch. I · Company", "SWOT analysis: research strengths/weaknesses/opportunities/threats", 40, 0.5],
      ["Ch. I · Company", "SWOT analysis: build the table and write the paragraph", 30, 0],

      ["Ch. I · Collaborators", "Identify the partners critical to the initiative and explain why", 40, 0.5],

      ["Ch. I · Context", "PESTEL-D research (Political, Economic, Social, Technological, Environmental, Legal, Demographic)", 45, 0.5],
      ["Ch. I · Context", "PESTEL-D: write it up as a table + short analysis", 40, 0],

      ["Ch. I · Customers (STP)", "Segmentation: which Gen-Z segments could be drawn to GU by this initiative?", 40, 0.5],
      ["Ch. I · Customers (STP)", "Targeting: choose the segment to target and the targeting strategy", 30, 0.5],
      ["Ch. I · Customers (STP)", "Write the positioning statement for the targeted segment", 20, 0.5],

      ["Ch. I · Competitors", "Find other colleges pursuing a similar sustainability initiative", 40, 0],
      ["Ch. I · Competitors", "Make the positioning map (from the targeted segment's point of view)", 40, 0.5],

      ["Ch. II · Product", "Three layers of the product: core, actual, augmented", 30, 0.5],
      ["Ch. II · Price", "Cost concerns: how GU offsets costs; tuition increase or not?", 40, 0.5],
      ["Ch. II · Place", "GU-Florence: should it implement the initiative (budget, staff, culture, regulations)?", 40, 0.5],
      ["Ch. II · Promotion", "Design the static SNS ad that conveys the positioning to the target segment", 45, 0.5],
      ["Ch. II · Promotion", "Write the paragraph explaining how the ad fits the positioning", 20, 0],

      ["Professionalism", "Incorporate feedback from the presentation", 45, 1.0],
      ["Professionalism", "Rewrite into flowing paragraphs (NOT a fragmented Q&A format)", 45, 0.5],
      ["Professionalism", "Check that every claim is backed by research, not speculation", 30, 0.5],
      ["Professionalism", "Citations: every outside point cited; one consistent style on the reference page", 30, 0.5],
      ["Professionalism", "Clean up graphs so they look professionally edited", 30, 0.5],
      ["Professionalism", "Copyedit for spelling and grammar", 30, 0.5],
      ["Professionalism", "Read start to finish for consistent argument and flow", 30, 0.5],
      ["Professionalism", "Final format check (cover, TNR 12, 1\" margins, references) and submit by 11:59 PM PST", 15, 0]
    ]
  },
  paper: {
    label: "Research paper (generic)",
    name: "Research paper",
    tasks: [
      ["Plan", "Re-read the prompt and rubric; list what is graded", 20, 0],
      ["Plan", "Pick a topic and write a one-sentence thesis", 30, 0],
      ["Research", "Find 3 sources", 45, 0],
      ["Research", "Find 3 more sources", 45, 0],
      ["Research", "Take notes on sources + save citations", 45, 0],
      ["Draft", "Outline the paper", 30, 0],
      ["Draft", "Write the introduction", 30, 0],
      ["Draft", "Write body section 1", 45, 0],
      ["Draft", "Write body section 2", 45, 0],
      ["Draft", "Write body section 3", 45, 0],
      ["Draft", "Write the conclusion", 30, 0],
      ["Finish", "Revise for flow and argument", 45, 0],
      ["Finish", "Citations + reference page", 30, 0],
      ["Finish", "Proofread and submit", 30, 0]
    ]
  },
  presentation: {
    label: "Presentation (generic)",
    name: "Presentation",
    tasks: [
      ["Plan", "Read the requirements; note time limit and graded parts", 15, 0],
      ["Plan", "Split slides among group members", 20, 0],
      ["Build", "Research content for my slides", 45, 0],
      ["Build", "Build my slides", 45, 0],
      ["Build", "Add visuals/graphs", 30, 0],
      ["Build", "Write speaker notes", 30, 0],
      ["Practice", "Practice run alone (time it)", 20, 0],
      ["Practice", "Group run-through", 45, 0],
      ["Practice", "Final fixes", 20, 0]
    ]
  },
  blank: { label: "Blank (build my own)", name: "New assignment", tasks: [] }
};

/* ---------- state ---------- */
function defaultSettings() {
  return {
    start: todayISO(),
    hoursPerDay: 1.5,   // most I am willing to work on this per day
    maxChunk: 45,       // no single sitting longer than this (minutes)
    weekends: true,
    bufferDays: 1,      // finish this many days before the due date
    startTime: "19:00"  // when work sessions start (for calendar export)
  };
}

function newProject(templateKey) {
  const t = TEMPLATES[templateKey] || TEMPLATES.blank;
  const due = t.due || addDays(todayISO(), 14);
  return {
    id: uid(),
    name: t.name,
    due,
    dueTime: t.dueTime || "23:59",
    settings: defaultSettings(),
    tasks: t.tasks.map(([phase, title, minutes, pts]) => ({
      id: uid(), phase, title, minutes, pts, who: "", progress: 0
    })),
    log: [] // {id, date, taskId, minutes}
  };
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY));
    if (s && Array.isArray(s.projects) && s.projects.length) return s;
  } catch (e) { /* ignore */ }
  const p = newProject("mktg310");
  return { projects: [p], currentId: p.id };
}
function save(state) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ }
}
function current(state) {
  return state.projects.find(p => p.id === state.currentId) || state.projects[0];
}

function remaining(task) { return Math.max(0, task.minutes - (task.progress || 0)); }
function isDone(task) { return remaining(task) === 0 && task.minutes > 0; }

/* Split one task into equal parts no bigger than maxChunk. */
function splitTask(task, maxChunk) {
  const parts = Math.max(2, Math.ceil(task.minutes / maxChunk));
  const each = Math.ceil(task.minutes / parts / 5) * 5;
  const out = [];
  for (let i = 0; i < parts; i++) {
    out.push({ ...task, id: uid(), title: `${task.title} (part ${i + 1} of ${parts})`, minutes: each, progress: 0 });
  }
  return out;
}

/* ---------- the scheduler ----------
   Spreads the remaining work evenly over the work days left, so no day is a marathon.
   - Work days: from max(start, today) to (due date - bufferDays), optionally skipping weekends.
   - Daily goal = remaining minutes / days left (rounded up to 15 min), capped at hoursPerDay.
   - Each block is at most maxChunk minutes.
   Returns { days: [{date, blocks:[{task, minutes, logged, logId}]}], target, overflow, workDays }. */
function buildSchedule(p) {
  const s = p.settings;
  const today = todayISO();
  const first = s.start > today ? s.start : today;
  const last = addDays(p.due, -Math.max(0, Number(s.bufferDays) || 0));
  const cap = Math.max(15, Math.round((Number(s.hoursPerDay) || 1) * 60));
  const maxChunk = Math.max(10, Number(s.maxChunk) || 45);

  const workDays = [];
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const wd = fromISO(d).getDay();
    if (!s.weekends && (wd === 0 || wd === 6)) continue;
    workDays.push(d);
  }
  if (!workDays.length && first <= p.due) workDays.push(first); // due very soon: at least today

  const queue = p.tasks.filter(t => remaining(t) > 0).map(t => ({ task: t, left: remaining(t) }));
  const totalLeft = queue.reduce((a, q) => a + q.left, 0);
  const loggedToday = p.log.filter(l => l.date === today).reduce((a, l) => a + l.minutes, 0);

  let target = workDays.length ? Math.ceil((totalLeft + loggedToday) / workDays.length / 15) * 15 : 0;
  target = Math.min(cap, Math.max(target, totalLeft > 0 ? 15 : 0));

  const taskById = Object.fromEntries(p.tasks.map(t => [t.id, t]));
  const days = workDays.map(date => {
    const blocks = [];
    let budget = target;
    if (date === today) {
      p.log.filter(l => l.date === today).forEach(l => {
        if (taskById[l.taskId]) blocks.push({ task: taskById[l.taskId], minutes: l.minutes, logged: true, logId: l.id });
      });
      budget = Math.max(0, target - loggedToday);
    }
    while (budget > 0 && queue.length) {
      const q = queue[0];
      let chunk = Math.min(q.left, budget, maxChunk);
      // don't leave a tiny crumb of a task for later; finish it if it's within 10 min
      if (q.left - chunk > 0 && q.left - chunk < 10 && q.left <= maxChunk) chunk = q.left;
      // don't start a meaningful task with a tiny leftover sliver of the day
      if (chunk < 10 && q.left > chunk) break;
      blocks.push({ task: q.task, minutes: chunk, logged: false });
      q.left -= chunk;
      budget -= chunk;
      if (q.left <= 0) queue.shift();
    }
    return { date, blocks };
  });

  const overflow = queue.reduce((a, q) => a + q.left, 0);
  return { days, target, overflow, workDays: workDays.length, totalLeft, cap };
}

/* Log that a block of work was finished today. */
function logWork(p, taskId, minutes) {
  const t = p.tasks.find(x => x.id === taskId);
  if (!t) return;
  const m = Math.min(minutes, remaining(t));
  if (m <= 0) return;
  t.progress = (t.progress || 0) + m;
  p.log.push({ id: uid(), date: todayISO(), taskId, minutes: m });
}
function unlogWork(p, logId) {
  const i = p.log.findIndex(l => l.id === logId);
  if (i < 0) return;
  const l = p.log[i];
  const t = p.tasks.find(x => x.id === l.taskId);
  if (t) t.progress = Math.max(0, (t.progress || 0) - l.minutes);
  p.log.splice(i, 1);
}

/* Shared header project picker */
function projectOptions(state) {
  return state.projects.map(p =>
    `<option value="${p.id}" ${p.id === state.currentId ? "selected" : ""}>${esc(p.name)}</option>`).join("");
}

if (typeof module !== "undefined") {
  module.exports = { TEMPLATES, newProject, buildSchedule, splitTask, logWork, unlogWork, remaining, addDays, todayISO, fmtMin };
}
