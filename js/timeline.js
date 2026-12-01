let state = load();
const $ = id => document.getElementById(id);
function P() { return current(state); }
function commit() { save(state); render(); }

let lastPlan = null;

function addMinutesToTime(hhmm, add) {
  const [h, m] = hhmm.split(":").map(Number);
  const t = h * 60 + m + add;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
function fmtTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function render() {
  const p = P();
  const s = p.settings;
  $("projectSel").innerHTML = projectOptions(state);
  $("sStart").value = s.start;
  $("sHours").value = s.hoursPerDay;
  $("sMax").value = s.maxChunk;
  $("sBuffer").value = s.bufferDays;
  $("sTime").value = s.startTime;
  $("sWeekends").checked = !!s.weekends;

  const plan = buildSchedule(p);
  lastPlan = plan;
  const today = todayISO();
  const total = p.tasks.reduce((a, t) => a + t.minutes, 0);
  const done = p.tasks.reduce((a, t) => a + Math.min(t.minutes, t.progress || 0), 0);
  const daysToDue = Math.round((fromISO(p.due) - fromISO(today)) / 86400000);
  const finishDay = [...plan.days].reverse().find(d => d.blocks.length);
  const todayPlan = plan.days.find(d => d.date === today);
  const todayLeft = todayPlan ? todayPlan.blocks.filter(b => !b.logged).reduce((a, b) => a + b.minutes, 0) : 0;

  $("stats").innerHTML = `
    <div class="stat ${daysToDue < 3 ? "bad" : ""}"><div class="n">${daysToDue < 0 ? "Past due" : daysToDue + " days"}</div><div class="l">Until due (${niceDate(p.due)}, ${fmtTime(p.dueTime)})</div></div>
    <div class="stat"><div class="n">${fmtMin(plan.totalLeft)}</div><div class="l">Work left</div></div>
    <div class="stat"><div class="n">${fmtMin(plan.target)}</div><div class="l">Daily goal over ${plan.workDays} work days</div></div>
    <div class="stat good"><div class="n">${total ? Math.round(done / total * 100) : 0}%</div><div class="l">Done</div></div>
    <div class="stat"><div class="n">${finishDay ? niceDate(finishDay.date) : "-"}</div><div class="l">Projected finish</div></div>`;

  let notes = "";
  if (!p.tasks.length) notes += `<div class="notice warn">No chunks yet. <a href="chunker.html">Add some in the Chunker</a>.</div>`;
  else if (plan.totalLeft === 0) notes += `<div class="notice good">Everything is done. Nice work.</div>`;
  if (plan.overflow > 0) {
    const need = Math.ceil(plan.totalLeft / Math.max(1, plan.workDays) / 15) * 15;
    notes += `<div class="notice bad">${fmtMin(plan.overflow)} of work doesn't fit before the deadline at ${s.hoursPerDay} hr/day.
      You'd need about ${fmtMin(need)} a day. Raise your hours, turn on weekends, finish fewer days early, or cut chunks.</div>`;
  } else if (todayPlan && plan.totalLeft > 0) {
    notes += todayLeft > 0
      ? `<div class="notice warn"><strong>Today:</strong> ${fmtMin(todayLeft)} left. Start the first chunk below. It's only ${fmtMin(todayPlan.blocks.find(b => !b.logged).minutes)}.</div>`
      : `<div class="notice good"><strong>Today's goal is done.</strong> Anything extra you do now makes the rest of the days lighter.</div>`;
  }
  if (s.start > today) notes += `<div class="notice warn">Plan starts ${niceDate(s.start)}. Starting today would make each day lighter.</div>`;
  $("notices").innerHTML = notes;

  $("planTitle").textContent = `${p.name}: day-by-day plan`;
  $("days").innerHTML = plan.days.filter(d => d.blocks.length).map(d => {
    let clock = s.startTime;
    return `<div class="day ${d.date === today ? "today" : ""}">
      <h3>${niceDate(d.date)}${d.date === today ? '<span class="tag">Today</span>' : ""}
        <span class="lead" style="font-weight:400;font-size:.9rem">· ${fmtMin(d.blocks.reduce((a, b) => a + b.minutes, 0))}</span></h3>
      ${d.blocks.map(b => {
        const startAt = clock;
        clock = addMinutesToTime(clock, b.minutes);
        const canStart = d.date === today && !b.logged;
        return `<div class="block ${b.logged ? "logged" : ""}">
          <div>
            <div>${b.logged ? "✓ " : ""}${esc(b.task.title)}</div>
            <div class="when">${esc(b.task.phase)} · ${fmtTime(startAt)}${b.task.who ? " · " + esc(b.task.who) : ""}</div>
          </div>
          <div class="row">
            <span class="min">${fmtMin(b.minutes)}</span>
            ${b.logged ? `<button class="ghost small no-print" data-undo="${b.logId}">Undo</button>` : ""}
            ${canStart ? `<button class="small no-print" data-start="${b.task.id}" data-min="${b.minutes}">Start</button>
                          <button class="ghost small no-print" data-log="${b.task.id}" data-min="${b.minutes}">Done</button>` : ""}
          </div>
        </div>`;
      }).join("")}
    </div>`;
  }).join("") || `<p class="lead">Nothing scheduled.</p>`;
}

/* ---------- settings ---------- */
$("projectSel").addEventListener("change", e => { state.currentId = e.target.value; commit(); });
const num = (v, lo, hi, d) => { const n = Number(v); return isFinite(n) && v !== "" ? Math.min(hi, Math.max(lo, n)) : d; };
$("sStart").addEventListener("change", e => { if (e.target.value) { P().settings.start = e.target.value; commit(); } });
$("sHours").addEventListener("change", e => { P().settings.hoursPerDay = num(e.target.value, 0.25, 12, 1.5); commit(); });
$("sMax").addEventListener("change", e => { P().settings.maxChunk = num(e.target.value, 10, 120, 45); commit(); });
$("sBuffer").addEventListener("change", e => { P().settings.bufferDays = Math.round(num(e.target.value, 0, 14, 1)); commit(); });
$("sTime").addEventListener("change", e => { P().settings.startTime = e.target.value || "19:00"; commit(); });
$("sWeekends").addEventListener("change", e => { P().settings.weekends = e.target.checked; commit(); });

/* ---------- blocks ---------- */
$("days").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.log) { logWork(P(), b.dataset.log, Number(b.dataset.min)); commit(); }
  else if (b.dataset.undo) { unlogWork(P(), b.dataset.undo); commit(); }
  else if (b.dataset.start) openTimer(b.dataset.start, Number(b.dataset.min));
});

/* ---------- focus timer ---------- */
const timer = { taskId: null, minutes: 0, left: 0, handle: null };
function showClock() {
  const m = Math.floor(timer.left / 60), s = timer.left % 60;
  $("tClock").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function stopTick() { clearInterval(timer.handle); timer.handle = null; $("tStart").textContent = "Start"; }
function openTimer(taskId, minutes) {
  const t = P().tasks.find(x => x.id === taskId);
  Object.assign(timer, { taskId, minutes, left: minutes * 60 });
  $("tTitle").textContent = t.title;
  $("tTip").textContent = "Don't think about the whole project. Just this chunk.";
  stopTick(); showClock();
  $("timer").showModal();
}
$("tStart").addEventListener("click", () => {
  if (timer.handle) { stopTick(); $("tStart").textContent = "Resume"; return; }
  $("tStart").textContent = "Pause";
  timer.handle = setInterval(() => {
    timer.left = Math.max(0, timer.left - 1);
    showClock();
    if (timer.left === 0) {
      stopTick();
      $("tTip").textContent = "Time's up! If you finished, log it. If not, take a 5-minute break and keep going.";
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = 880; g.gain.value = 0.15;
        o.connect(g); g.connect(ctx.destination);
        o.start(); o.stop(ctx.currentTime + 0.6);
      } catch (e) { /* no sound available */ }
    }
  }, 1000);
});
$("tDone").addEventListener("click", () => {
  logWork(P(), timer.taskId, timer.minutes);
  stopTick(); $("timer").close(); commit();
});
$("tClose").addEventListener("click", () => { stopTick(); $("timer").close(); });
$("timer").addEventListener("close", stopTick);

/* ---------- calendar export ---------- */
$("icsBtn").addEventListener("click", () => {
  const p = P();
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const icsEsc = s => String(s).replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Chunk It//Timeline//EN", "CALSCALE:GREGORIAN"];
  lastPlan.days.forEach(d => {
    let clock = p.settings.startTime;
    d.blocks.forEach(b => {
      const start = clock, end = addMinutesToTime(clock, b.minutes);
      clock = end;
      if (b.logged) return;
      const dt = d.date.replace(/-/g, "");
      lines.push("BEGIN:VEVENT", `UID:${uid()}@chunkit`, `DTSTAMP:${stamp}`,
        `DTSTART:${dt}T${start.replace(":", "")}00`, `DTEND:${dt}T${end.replace(":", "")}00`,
        `SUMMARY:${icsEsc(p.name + ": " + b.task.title)}`,
        `DESCRIPTION:${icsEsc(b.task.phase + " · " + b.minutes + " min chunk")}`, "END:VEVENT");
    });
  });
  const dueDt = p.due.replace(/-/g, "") + "T" + p.dueTime.replace(":", "") + "00";
  lines.push("BEGIN:VEVENT", `UID:${uid()}@chunkit`, `DTSTAMP:${stamp}`, `DTSTART:${dueDt}`, `DTEND:${dueDt}`,
    `SUMMARY:${icsEsc("DUE: " + p.name)}`, "END:VEVENT", "END:VCALENDAR");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  a.download = (p.name || "plan").replace(/[^\w-]+/g, "_") + ".ics";
  a.click();
  URL.revokeObjectURL(a.href);
});

render();
