/* Reiseplaner (nur Reisen) — Offline, Business UI */

const STORAGE_KEY = "reiseplaner_trips_v1";

// ✅ deine 2 Standard-Orte:
const CITY_PRESETS = ["Feuchtwangen", "Neuruppin"];

// ✅ Standard-Titel:
const DEFAULT_TITLE = "Monatlicher Besuch";

// internes Select-Sonderfeld
const MANUAL_VALUE = "__manual__";

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function uid() {
  return "t_" + Math.random().toString(16).slice(2) + Date.now().toString(16);
}

function todayISO() {
  const d = new Date();
  return toISODate(d);
}

function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseISODate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

function formatRange(startISO, endISO) {
  const s = parseISODate(startISO);
  const e = parseISODate(endISO);
  const opts = { day: "2-digit", month: "2-digit", year: "numeric" };
  return `${s.toLocaleDateString("de-DE", opts)} – ${e.toLocaleDateString("de-DE", opts)}`;
}

function clampEndNotBeforeStart(startISO, endISO) {
  if (!startISO || !endISO) return endISO;
  if (parseISODate(endISO) < parseISODate(startISO)) return startISO;
  return endISO;
}

function inRange(dateISO, startISO, endISO) {
  const d = parseISODate(dateISO);
  const s = parseISODate(startISO);
  const e = parseISODate(endISO);
  return d >= s && d <= e;
}

function tripStatus(trip, refISO = todayISO()) {
  if (parseISODate(refISO) < parseISODate(trip.start)) return "upcoming";
  if (parseISODate(refISO) > parseISODate(trip.end)) return "past";
  return "current";
}

function loadTrips() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr;
  } catch {
    return [];
  }
}

function saveTrips(trips) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(trips));
}

let trips = loadTrips();

// UI state
let activeFilter = "upcoming";
let activeSearch = "";
let activeSort = "startAsc";

let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
let selectedDayISO = null;

// Elements
const tripListEl = $("#tripList");
const emptyStateEl = $("#emptyState");
const homeStatsEl = $("#homeStats");

const modalEl = $("#modal");
const formEl = $("#tripForm");

const fId = $("#tripId");
const fTitle = $("#fTitle");

const fCitySelect = $("#fCitySelect");
const manualWrap = $("#manualCityWrap");
const fCityManual = $("#fCityManual");

const fAddress = $("#fAddress");
const fStart = $("#fStart");
const fEnd = $("#fEnd");
const fNotes = $("#fNotes");
const fChecklist = $("#fChecklist");
const fExpensesSubmitted = $("#fExpensesSubmitted");
const fExpensesDate = $("#fExpensesDate");
const deleteBtn = $("#deleteBtn");

/* ---------- City select init + behavior ---------- */
function initCitySelect() {
  // placeholder + presets + manual
  const options = [
    { value: "", label: "Bitte wählen…" },
    ...CITY_PRESETS.map(c => ({ value: c, label: c })),
    { value: MANUAL_VALUE, label: "Manuell eingeben…" }
  ];

  fCitySelect.innerHTML = options
    .map(o => `<option value="${escapeHTML(o.value)}">${escapeHTML(o.label)}</option>`)
    .join("");

  setManualCityVisibility();
}

function setManualCityVisibility() {
  const isManual = fCitySelect.value === MANUAL_VALUE;
  manualWrap.classList.toggle("hidden", !isManual);
  fCityManual.required = isManual;

  if (isManual) {
    setTimeout(() => fCityManual.focus(), 50);
  } else {
    fCityManual.value = "";
  }
}

fCitySelect.addEventListener("change", setManualCityVisibility);

initCitySelect();

/* ---------- Navigation ---------- */
function setView(name) {
  $$(".view").forEach(v => v.classList.remove("active"));
  $(`#view-${name}`).classList.add("active");

  $$(".tab").forEach(t => t.classList.toggle("active", t.dataset.view === name));

  if (name === "home") renderHome();
  if (name === "calendar") renderCalendar();
}

$$(".tab").forEach(t => t.addEventListener("click", () => setView(t.dataset.view)));

$("#btnNew").addEventListener("click", openModalForNew);
$("#btnNew2")?.addEventListener("click", openModalForNew);

$("#closeModal").addEventListener("click", closeModal);
$("#cancelBtn").addEventListener("click", closeModal);

modalEl.addEventListener("click", (e) => {
  if (e.target === modalEl) closeModal();
});

/* ---------- Filters ---------- */
$$(".seg").forEach(btn => {
  btn.addEventListener("click", () => {
    $$(".seg").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    renderHome();
  });
});

$("#searchInput").addEventListener("input", (e) => {
  activeSearch = e.target.value.trim().toLowerCase();
  renderHome();
});

$("#sortSelect").addEventListener("change", (e) => {
  activeSort = e.target.value;
  renderHome();
});

/* ---------- Calendar controls ---------- */
$("#calPrev").addEventListener("click", () => {
  calMonth--;
  if (calMonth < 0) { calMonth = 11; calYear--; }
  selectedDayISO = null;
  renderCalendar();
});
$("#calNext").addEventListener("click", () => {
  calMonth++;
  if (calMonth > 11) { calMonth = 0; calYear++; }
  selectedDayISO = null;
  renderCalendar();
});
$("#calToday").addEventListener("click", () => {
  const d = new Date();
  calYear = d.getFullYear();
  calMonth = d.getMonth();
  selectedDayISO = toISODate(d);
  renderCalendar();
});
$("#clearDay").addEventListener("click", () => {
  selectedDayISO = null;
  renderCalendar();
});

/* ---------- Settings ---------- */
$("#resetBtn").addEventListener("click", () => {
  const ok = confirm("Wirklich ALLE Reisen löschen? Das kann nicht rückgängig gemacht werden.");
  if (!ok) return;
  trips = [];
  saveTrips(trips);
  selectedDayISO = null;
  renderHome();
  renderCalendar();
  alert("Zurückgesetzt.");
});

$("#exportBtn").addEventListener("click", () => {
  const payload = { exportedAt: new Date().toISOString(), trips };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `reiseplaner-export-${todayISO()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
});

$("#importInput").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const json = JSON.parse(text);
    const incoming = Array.isArray(json) ? json : json.trips;
    if (!Array.isArray(incoming)) throw new Error("Ungültiges Format.");

    const normalized = incoming.map(t => normalizeTrip(t)).filter(Boolean);
    const map = new Map(trips.map(t => [t.id, t]));
    normalized.forEach(t => map.set(t.id, t));
    trips = Array.from(map.values());
    saveTrips(trips);
    alert("Import erfolgreich.");
    renderHome();
    renderCalendar();
  } catch (err) {
    alert("Import fehlgeschlagen: " + (err?.message || "Unbekannter Fehler"));
  } finally {
    e.target.value = "";
  }
});

function normalizeTrip(t) {
  if (!t) return null;
  const id = typeof t.id === "string" && t.id ? t.id : uid();
  const title = String(t.title ?? "").trim();
  const city = String(t.city ?? "").trim();
  const start = String(t.start ?? "").trim();
  const end = String(t.end ?? "").trim();
  if (!title || !city || !start || !end) return null;

  return {
    id,
    title,
    city,
    address: String(t.address ?? "").trim(),
    start,
    end,
    notes: String(t.notes ?? "").trim(),
    checklist: String(t.checklist ?? "").trim(),
    expensesSubmitted: Boolean(t.expensesSubmitted),
    expensesDate: String(t.expensesDate ?? "").trim(),
    createdAt: t.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/* ---------- Form logic ---------- */
fStart.addEventListener("change", () => {
  fEnd.value = clampEndNotBeforeStart(fStart.value, fEnd.value || fStart.value);
});

fExpensesSubmitted.addEventListener("change", () => {
  if (fExpensesSubmitted.checked && !fExpensesDate.value) {
    fExpensesDate.value = todayISO();
  }
  if (!fExpensesSubmitted.checked) {
    fExpensesDate.value = "";
  }
});

function getCityFromForm() {
  if (fCitySelect.value === MANUAL_VALUE) return fCityManual.value.trim();
  return fCitySelect.value.trim();
}

formEl.addEventListener("submit", (e) => {
  e.preventDefault();

  const city = getCityFromForm();

  const data = {
    id: fId.value || uid(),
    title: fTitle.value.trim(),
    city,
    address: fAddress.value.trim(),
    start: fStart.value,
    end: clampEndNotBeforeStart(fStart.value, fEnd.value),
    notes: fNotes.value.trim(),
    checklist: fChecklist.value.trim(),
    expensesSubmitted: fExpensesSubmitted.checked,
    expensesDate: fExpensesSubmitted.checked ? (fExpensesDate.value || todayISO()) : "",
  };

  if (!data.title || !data.city || !data.start || !data.end) {
    alert("Bitte Titel, Ort, Von und Bis ausfüllen.");
    return;
  }

  const existingIdx = trips.findIndex(t => t.id === data.id);
  const now = new Date().toISOString();

  if (existingIdx >= 0) {
    trips[existingIdx] = { ...trips[existingIdx], ...data, updatedAt: now };
  } else {
    trips.push({ ...data, createdAt: now, updatedAt: now });
  }

  saveTrips(trips);
  closeModal();
  renderHome();
  renderCalendar();
});

deleteBtn.addEventListener("click", () => {
  const id = fId.value;
  if (!id) return;
  const ok = confirm("Diese Reise wirklich löschen?");
  if (!ok) return;
  trips = trips.filter(t => t.id !== id);
  saveTrips(trips);
  closeModal();
  renderHome();
  renderCalendar();
});

/* ---------- Modal open/close ---------- */
function openModalForNew() {
  $("#modalTitle").textContent = "Neue Reise";
  deleteBtn.classList.add("hidden");

  fId.value = "";
  fTitle.value = DEFAULT_TITLE;

  // ✅ jetzt NICHT mehr automatisch Feuchtwangen setzen:
  fCitySelect.value = "";          // Benutzer soll wählen
  fCityManual.value = "";
  setManualCityVisibility();

  fAddress.value = "";
  fStart.value = todayISO();
  fEnd.value = todayISO();
  fNotes.value = "";
  fChecklist.value = "";
  fExpensesSubmitted.checked = false;
  fExpensesDate.value = "";

  openModal();
}

function openModalForEdit(trip) {
  $("#modalTitle").textContent = "Reise bearbeiten";
  deleteBtn.classList.remove("hidden");

  fId.value = trip.id;
  fTitle.value = trip.title || DEFAULT_TITLE;

  // City: wenn in Presets → select, sonst manual
  if (CITY_PRESETS.includes(trip.city)) {
    fCitySelect.value = trip.city;
    fCityManual.value = "";
  } else {
    fCitySelect.value = MANUAL_VALUE;
    fCityManual.value = trip.city || "";
  }
  setManualCityVisibility();

  fAddress.value = trip.address || "";
  fStart.value = trip.start;
  fEnd.value = trip.end;
  fNotes.value = trip.notes || "";
  fChecklist.value = trip.checklist || "";
  fExpensesSubmitted.checked = Boolean(trip.expensesSubmitted);
  fExpensesDate.value = trip.expensesSubmitted ? (trip.expensesDate || "") : "";

  openModal();
}

function openModal() {
  modalEl.classList.remove("hidden");
  setTimeout(() => fTitle.focus(), 50);
}

function closeModal() {
  modalEl.classList.add("hidden");
}

/* ---------- Rendering ---------- */
function getFilteredTrips() {
  const ref = todayISO();
  let list = [...trips];

  if (activeSearch) {
    list = list.filter(t => {
      const blob = `${t.title} ${t.city} ${t.address || ""} ${t.notes || ""} ${t.checklist || ""}`.toLowerCase();
      return blob.includes(activeSearch);
    });
  }

  if (activeFilter !== "all") {
    list = list.filter(t => tripStatus(t, ref) === activeFilter);
  }

  list.sort((a, b) => {
    if (activeSort === "startAsc") return a.start.localeCompare(b.start);
    if (activeSort === "startDesc") return b.start.localeCompare(a.start);
    if (activeSort === "cityAsc") return a.city.localeCompare(b.city, "de");
    if (activeSort === "expensesFirst") {
      const ao = a.expensesSubmitted ? 1 : 0;
      const bo = b.expensesSubmitted ? 1 : 0;
      if (ao !== bo) return ao - bo;
      return a.start.localeCompare(b.start);
    }
    return a.start.localeCompare(b.start);
  });

  return list;
}

function renderHome() {
  const ref = todayISO();
  const list = getFilteredTrips();

  const total = trips.length;
  const openExpenses = trips.filter(t => !t.expensesSubmitted).length;
  const current = trips.filter(t => tripStatus(t, ref) === "current").length;
  const upcoming = trips.filter(t => tripStatus(t, ref) === "upcoming").length;

  homeStatsEl.innerHTML = `
    <div class="stat"><div class="k">Reisen gesamt</div><div class="v">${total}</div></div>
    <div class="stat"><div class="k">Spesen offen</div><div class="v">${openExpenses}</div></div>
    <div class="stat"><div class="k">Aktuell</div><div class="v">${current}</div></div>
    <div class="stat"><div class="k">Kommend</div><div class="v">${upcoming}</div></div>
  `;

  if (trips.length === 0) {
    emptyStateEl.classList.remove("hidden");
    tripListEl.innerHTML = "";
    return;
  } else {
    emptyStateEl.classList.add("hidden");
  }

  if (list.length === 0) {
    tripListEl.innerHTML = `
      <div class="panel">
        <div class="panelTitle">Keine Treffer</div>
        <div class="panelHint">Passe Filter oder Suche an.</div>
      </div>
    `;
    return;
  }

  tripListEl.innerHTML = list.map(t => tripCardHTML(t)).join("");

  list.forEach(t => {
    $(`#edit-${t.id}`)?.addEventListener("click", () => openModalForEdit(t));
    $(`#toggle-${t.id}`)?.addEventListener("click", () => toggleExpenses(t.id));
  });
}

function tripCardHTML(t) {
  const st = tripStatus(t);
  const stLabel = st === "upcoming" ? "Kommend" : st === "current" ? "Aktuell" : "Vergangen";
  const expensesLabel = t.expensesSubmitted ? "Spesen ✓" : "Spesen offen";
  const expensesClass = t.expensesSubmitted ? "ok" : "expenses";
  const range = formatRange(t.start, t.end);

  const expDate = t.expensesSubmitted && t.expensesDate
    ? ` • eingereicht am ${parseISODate(t.expensesDate).toLocaleDateString("de-DE")}`
    : "";

  const metaLines = [
    `<div><strong>Zeitraum:</strong> ${range}</div>`,
    t.address ? `<div><strong>Adresse:</strong> ${escapeHTML(t.address)}</div>` : "",
    t.notes ? `<div><strong>Notizen:</strong> ${escapeHTML(shorten(t.notes, 140))}</div>` : "",
    t.checklist ? `<div><strong>Checkliste:</strong> ${escapeHTML(shorten(oneLineChecklist(t.checklist), 120))}</div>` : "",
    `<div><strong>${expensesLabel}</strong>${escapeHTML(expDate)}</div>`
  ].filter(Boolean).join("");

  return `
    <div class="card">
      <div class="badgeCol">
        <div class="badge ${st}">${stLabel}</div>
        <div class="badge ${expensesClass}">${expensesLabel}</div>
      </div>
      <div class="cardMain">
        <div class="cardTop">
          <div class="cardTitle">${escapeHTML(t.title)}</div>
          <div class="cardCity">${escapeHTML(t.city)}</div>
        </div>
        <div class="cardMeta">${metaLines}</div>
        <div class="cardActions">
          <button class="linkBtn" id="edit-${t.id}" type="button">Bearbeiten</button>
          <button class="linkBtn" id="toggle-${t.id}" type="button">
            ${t.expensesSubmitted ? "Spesen wieder offen" : "Spesen als eingereicht"}
          </button>
        </div>
      </div>
    </div>
  `;
}

function toggleExpenses(id) {
  const i = trips.findIndex(t => t.id === id);
  if (i < 0) return;

  const now = new Date().toISOString();
  const cur = trips[i].expensesSubmitted;

  trips[i] = {
    ...trips[i],
    expensesSubmitted: !cur,
    expensesDate: !cur ? todayISO() : "",
    updatedAt: now
  };

  saveTrips(trips);
  renderHome();
  renderCalendar();
}

function escapeHTML(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function shorten(s, n) {
  const t = String(s);
  if (t.length <= n) return t;
  return t.slice(0, n - 1) + "…";
}

function oneLineChecklist(s) {
  return String(s).split("\n").map(x => x.trim()).filter(Boolean).slice(0, 6).join(" • ");
}

/* ---------- Calendar ---------- */
function renderCalendar() {
  const titleEl = $("#calTitle");
  const gridEl = $("#calGrid");
  const dayTripsEl = $("#dayTrips");
  const selLabelEl = $("#selectedDayLabel");

  const monthName = new Date(calYear, calMonth, 1).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  titleEl.textContent = capitalize(monthName);

  const first = new Date(calYear, calMonth, 1, 12);
  const last = new Date(calYear, calMonth + 1, 0, 12);
  const daysInMonth = last.getDate();

  const firstDay = (first.getDay() + 6) % 7;
  const totalCells = Math.ceil((firstDay + daysInMonth) / 7) * 7;

  const cells = [];
  for (let i = 0; i < totalCells; i++) {
    const dayNum = i - firstDay + 1;
    const isInMonth = dayNum >= 1 && dayNum <= daysInMonth;
    const date = new Date(calYear, calMonth, isInMonth ? dayNum : 1, 12);
    if (!isInMonth) {
      const offset = dayNum < 1 ? dayNum - 1 : dayNum - 1;
      date.setDate(date.getDate() + offset);
    }
    const iso = toISODate(date);

    const tripsOnDay = trips.filter(t => inRange(iso, t.start, t.end));
    const anyCurrent = tripsOnDay.some(t => tripStatus(t, iso) === "current");
    const anyExpensesOpen = tripsOnDay.some(t => !t.expensesSubmitted);

    const dots = [];
    if (tripsOnDay.length > 0) dots.push(`<span class="dot trip" title="Reise"></span>`);
    if (anyCurrent) dots.push(`<span class="dot current" title="Aktuell"></span>`);
    if (anyExpensesOpen) dots.push(`<span class="dot expenses" title="Spesen offen"></span>`);

    const selected = selectedDayISO === iso ? "selected" : "";
    const muted = isInMonth ? "" : "muted";

    cells.push(`
      <div class="day ${muted} ${selected}" data-iso="${iso}">
        <div class="dayNum">${date.getDate()}</div>
        <div class="dotRow">${dots.join("")}</div>
      </div>
    `);
  }

  gridEl.innerHTML = cells.join("");

  $$(".day").forEach(d => {
    d.addEventListener("click", () => {
      selectedDayISO = d.dataset.iso;
      renderCalendar();
    });
  });

  if (!selectedDayISO) {
    selLabelEl.textContent = "—";
    dayTripsEl.innerHTML = `<div class="panelHint">Kein Tag ausgewählt.</div>`;
    return;
  }

  selLabelEl.textContent = parseISODate(selectedDayISO).toLocaleDateString("de-DE", {
    weekday: "long", day: "2-digit", month: "2-digit", year: "numeric"
  });

  const list = trips
    .filter(t => inRange(selectedDayISO, t.start, t.end))
    .sort((a, b) => a.start.localeCompare(b.start));

  if (list.length === 0) {
    dayTripsEl.innerHTML = `<div class="panelHint">Keine Reise an diesem Tag.</div>`;
    return;
  }

  dayTripsEl.innerHTML = list.map(t => dayTripHTML(t, selectedDayISO)).join("");

  list.forEach(t => {
    $(`#cedit-${t.id}`)?.addEventListener("click", () => openModalForEdit(t));
    $(`#ctoggle-${t.id}`)?.addEventListener("click", () => toggleExpenses(t.id));
  });
}

function dayTripHTML(t, iso) {
  const st = tripStatus(t, iso);
  const stLabel = st === "upcoming" ? "Kommend" : st === "current" ? "Aktuell" : "Vergangen";
  const expensesLabel = t.expensesSubmitted ? "Spesen ✓" : "Spesen offen";
  const expensesClass = t.expensesSubmitted ? "ok" : "expenses";

  return `
    <div class="card">
      <div class="badgeCol">
        <div class="badge ${st}">${stLabel}</div>
        <div class="badge ${expensesClass}">${expensesLabel}</div>
      </div>
      <div class="cardMain">
        <div class="cardTop">
          <div class="cardTitle">${escapeHTML(t.title)}</div>
          <div class="cardCity">${escapeHTML(t.city)}</div>
        </div>
        <div class="cardMeta">
          <div><strong>Zeitraum:</strong> ${formatRange(t.start, t.end)}</div>
          ${t.address ? `<div><strong>Adresse:</strong> ${escapeHTML(shorten(t.address, 90))}</div>` : ""}
        </div>
        <div class="cardActions">
          <button class="linkBtn" id="cedit-${t.id}" type="button">Bearbeiten</button>
          <button class="linkBtn" id="ctoggle-${t.id}" type="button">
            ${t.expensesSubmitted ? "Spesen wieder offen" : "Spesen als eingereicht"}
          </button>
        </div>
      </div>
    </div>
  `;
}

function capitalize(s) {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* Initial render */
renderHome();
renderCalendar();

/* PWA service worker */
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
