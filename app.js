import { db } from "./firebase-config.js";
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

/* ---------- Firebase setup ---------- */
// Two fully separate collections — Regular and Super Sonic never mix.
const COLLECTIONS = {
  regular: "races",
  super: "superSonicRaces",
};
const refs = {
  regular: collection(db, COLLECTIONS.regular),
  super: collection(db, COLLECTIONS.super),
};

let currentMode = "regular"; // "regular" | "super"
const raceData = { regular: [], super: [] }; // live in-memory copy per mode

function activeRaces() {
  return raceData[currentMode];
}

/* ---------- Time parsing / formatting ---------- */
// Accepts "M:SS.mmm" (minutes, colon, seconds, optional decimal ms).
function parseTime(text) {
  if (!text) return null;
  const match = String(text).trim().match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/);
  if (!match) return null;
  const minutes = parseInt(match[1], 10);
  const seconds = parseFloat(match[2]);
  if (isNaN(minutes) || isNaN(seconds)) return null;
  return minutes * 60 + seconds;
}

function formatSeconds(totalSeconds) {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds - m * 60;
  const sStr = s.toFixed(3).padStart(6, "0");
  return `${m}:${sStr}`;
}

// Firestore's createdAt is a Timestamp once confirmed by the server; while a
// write is still pending locally it can be null, so fall back to 0.
function createdAtMillis(r) {
  return r.createdAt && typeof r.createdAt.toMillis === "function" ? r.createdAt.toMillis() : 0;
}

// Sorts by the user-entered race date first (day precision), then by the
// precise moment the entry was logged as a tiebreaker — so multiple records
// set on the same day still come out in the right order instead of being
// scrambled by Firestore's default descending query order.
function chronologicalCompare(a, b) {
  const dateCompare = (a.date || "").localeCompare(b.date || "");
  if (dateCompare !== 0) return dateCompare;
  return createdAtMillis(a) - createdAtMillis(b);
}

/* ---------- Ranking math ---------- */
// Returns { [player]: { [track]: bestSeconds } }
function computeBestTimes(raceList) {
  const best = {};
  for (const r of raceList) {
    if (!best[r.player]) best[r.player] = {};
    if (best[r.player][r.track] === undefined || r.seconds < best[r.player][r.track]) {
      best[r.player][r.track] = r.seconds;
    }
  }
  return best;
}

// Standard competition ranking (ties share a rank; next rank skips accordingly).
function rankTrack(entries) {
  const sorted = [...entries].sort((a, b) => a.seconds - b.seconds);
  const ranked = [];
  let rank = 0;
  let seen = 0;
  let lastSeconds = null;
  for (const e of sorted) {
    seen += 1;
    if (lastSeconds === null || e.seconds !== lastSeconds) {
      rank = seen;
      lastSeconds = e.seconds;
    }
    ranked.push({ ...e, rank });
  }
  return ranked;
}

function computeTrackRankings(best) {
  const byTrack = {};
  for (const player of Object.keys(best)) {
    for (const track of Object.keys(best[player])) {
      if (!byTrack[track]) byTrack[track] = [];
      byTrack[track].push({ player, seconds: best[player][track] });
    }
  }
  const result = {};
  for (const track of Object.keys(byTrack)) {
    result[track] = rankTrack(byTrack[track]);
  }
  return result;
}

function computeAverageRanks(trackRankings) {
  const totals = {};
  for (const track of Object.keys(trackRankings)) {
    for (const entry of trackRankings[track]) {
      if (!totals[entry.player]) totals[entry.player] = { sum: 0, count: 0 };
      totals[entry.player].sum += entry.rank;
      totals[entry.player].count += 1;
    }
  }
  const result = {};
  for (const player of Object.keys(totals)) {
    result[player] = {
      avg: totals[player].sum / totals[player].count,
      tracksPlayed: totals[player].count,
    };
  }
  return result;
}

/* ---------- Rendering ---------- */
const medalClass = (rank) => (rank === 1 ? "is-gold" : rank === 2 ? "is-silver" : rank === 3 ? "is-bronze" : "");

function renderLeaderboard() {
  const best = computeBestTimes(activeRaces());
  const trackRankings = computeTrackRankings(best);
  const avgRanks = computeAverageRanks(trackRankings);

  const players = Object.keys(avgRanks).sort((a, b) => avgRanks[a].avg - avgRanks[b].avg);

  const list = document.getElementById("leaderboard-list");
  const empty = document.getElementById("leaderboard-empty");
  list.innerHTML = "";

  if (players.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  players.forEach((player, i) => {
    const rank = i + 1;
    const row = document.createElement("div");
    row.className = `lb-row ${medalClass(rank)}`;
    row.innerHTML = `
      <span class="lb-row__rank ${rank === 1 ? "lb-row__rank--ring" : ""}">${rank}</span>
      <span class="lb-row__name">${escapeHtml(player)}</span>
      <span class="lb-row__meta">${avgRanks[player].tracksPlayed} track${avgRanks[player].tracksPlayed === 1 ? "" : "s"}</span>
      <span class="lb-row__avg">${avgRanks[player].avg.toFixed(2)}</span>
    `;
    list.appendChild(row);
  });
}

function renderTrackRankings(filterText = "") {
  const best = computeBestTimes(activeRaces());
  const trackRankings = computeTrackRankings(best);
  const container = document.getElementById("tracks-list");
  const empty = document.getElementById("tracks-empty");
  container.innerHTML = "";

  const activeTracks = ALL_TRACKS.filter((t) => trackRankings[t]);
  const filtered = activeTracks.filter((t) =>
    t.toLowerCase().includes(filterText.trim().toLowerCase())
  );

  if (activeTracks.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  if (filtered.length === 0) {
    const p = document.createElement("p");
    p.className = "empty-state";
    p.textContent = "No tracks match that search.";
    container.appendChild(p);
    return;
  }

  for (const track of filtered) {
    const entries = trackRankings[track].sort((a, b) => a.rank - b.rank);
    const card = document.createElement("div");
    card.className = "track-card";
    card.innerHTML = `
      <h3 class="track-card__title">${escapeHtml(track)}</h3>
      <div class="track-card__rows">
        ${entries
          .map(
            (e) => `
          <div class="track-card__row ${medalClass(e.rank)}">
            <span class="track-card__rank">${e.rank}</span>
            <span class="track-card__name">${escapeHtml(e.player)}</span>
            <span class="track-card__time">${formatSeconds(e.seconds)}</span>
          </div>`
          )
          .join("")}
      </div>
    `;
    container.appendChild(card);
  }
}

function renderLog() {
  const body = document.getElementById("log-body");
  const empty = document.getElementById("log-empty");
  body.innerHTML = "";

  const sorted = [...activeRaces()].sort((a, b) => chronologicalCompare(b, a));

  if (sorted.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  for (const r of sorted) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${escapeHtml(r.date || "")}</td>
      <td>${escapeHtml(r.player)}</td>
      <td>${escapeHtml(r.track)}</td>
      <td class="mono">${formatSeconds(r.seconds)}</td>
      <td class="log-notes">${escapeHtml(r.notes || "")}</td>
      <td><button class="log-delete" data-id="${r.id}" aria-label="Delete this entry">✕</button></td>
    `;
    body.appendChild(tr);
  }
}

function renderPlayerDatalist() {
  const names = [...new Set(activeRaces().map((r) => r.player))].sort();
  const list = document.getElementById("player-list");
  list.innerHTML = names.map((n) => `<option value="${escapeHtml(n)}"></option>`).join("");
}

/* ---------- Track Records (hall of fame — fastest ever per track) ---------- */
function renderRecords() {
  const best = computeBestTimes(activeRaces());
  const trackRankings = computeTrackRankings(best);
  const container = document.getElementById("records-list");
  const empty = document.getElementById("records-empty");
  container.innerHTML = "";

  const activeTracks = ALL_TRACKS.filter((t) => trackRankings[t]);
  if (activeTracks.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;

  for (const track of activeTracks) {
    const holders = trackRankings[track].filter((e) => e.rank === 1);
    const names = holders.map((h) => escapeHtml(h.player)).join(" & ");
    const row = document.createElement("div");
    row.className = "record-row";
    row.innerHTML = `
      <span class="record-row__track">${escapeHtml(track)}</span>
      <span class="record-row__holder">${names}</span>
      <span class="record-row__time">${formatSeconds(holders[0].seconds)}</span>
    `;
    container.appendChild(row);
  }
}

/* ---------- Time Trend chart (per driver, or overall track record) ---------- */
let trendChartInstance = null;
let trendMode = "player"; // "player" | "overall"

function setTrendMode(mode) {
  trendMode = mode;
  document.querySelectorAll(".trend-mode-btn").forEach((btn) => {
    const isActive = btn.dataset.trendMode === mode;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  document.getElementById("trend-player-field").hidden = mode === "overall";
  renderTrendControls();
  renderTrendChart();
}

document.querySelectorAll(".trend-mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => setTrendMode(btn.dataset.trendMode));
});

function renderTrendControls() {
  const trackSelect = document.getElementById("trend-track");

  if (trendMode === "player") {
    const playerSelect = document.getElementById("trend-player");
    const players = [...new Set(activeRaces().map((r) => r.player))].sort();
    const prevPlayer = playerSelect.value;
    playerSelect.innerHTML = players
      .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`)
      .join("");
    if (players.includes(prevPlayer)) {
      playerSelect.value = prevPlayer;
    } else if (players.length) {
      playerSelect.value = players[0];
    }
    updateTrendTrackOptions();
  } else {
    // Overall mode: track list isn't tied to any one driver — show every
    // track that has at least one logged time in the current mode.
    const tracksWithData = ALL_TRACKS.filter((t) => activeRaces().some((r) => r.track === t));
    const prevTrack = trackSelect.value;
    trackSelect.innerHTML = tracksWithData
      .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
      .join("");
    if (tracksWithData.includes(prevTrack)) {
      trackSelect.value = prevTrack;
    } else if (tracksWithData.length) {
      trackSelect.value = tracksWithData[0];
    }
  }
}

function updateTrendTrackOptions() {
  const playerSelect = document.getElementById("trend-player");
  const trackSelect = document.getElementById("trend-track");
  const player = playerSelect.value;

  const tracks = [
    ...new Set(activeRaces().filter((r) => r.player === player).map((r) => r.track)),
  ].sort();
  const prevTrack = trackSelect.value;
  trackSelect.innerHTML = tracks
    .map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
    .join("");
  if (tracks.includes(prevTrack)) {
    trackSelect.value = prevTrack;
  } else if (tracks.length) {
    trackSelect.value = tracks[0];
  }
}

function renderTrendChart() {
  const canvas = document.getElementById("trend-chart");
  const empty = document.getElementById("trend-empty");

  if (typeof Chart === "undefined") {
    empty.hidden = false;
    empty.textContent = "Chart library failed to load — check your internet connection, or that an ad blocker isn't blocking cdn.jsdelivr.net.";
    canvas.hidden = true;
    return;
  }

  const track = document.getElementById("trend-track").value;
  let chronological = [];
  let datasetLabel = "";
  let emptyMessage = "";

  if (trendMode === "player") {
    const player = document.getElementById("trend-player").value;
    chronological = !player || !track
      ? []
      : activeRaces()
          .filter((r) => r.player === player && r.track === track)
          .sort(chronologicalCompare);
    datasetLabel = `${player} — ${track}`;
    emptyMessage = "Log at least one time for a driver and track to see a trend.";
  } else {
    chronological = !track
      ? []
      : activeRaces()
          .filter((r) => r.track === track)
          .sort(chronologicalCompare);
    datasetLabel = `${track} — Track Record`;
    emptyMessage = "Log at least one time on this track to see the record progression.";
  }

  // Only keep points where a new best was actually set — a slower attempt
  // sandwiched between two good ones would otherwise make the line zig-zag
  // instead of reading as a clean improvement curve. Multiple improvements
  // on the same calendar date are kept as separate points, as long as they
  // were each faster than everything before them.
  const entries = [];
  let bestSoFar = Infinity;
  for (const e of chronological) {
    if (e.seconds < bestSoFar) {
      bestSoFar = e.seconds;
      entries.push(e);
    }
  }

  if (entries.length === 0) {
    empty.hidden = false;
    empty.textContent = emptyMessage;
    canvas.hidden = true;
    if (trendChartInstance) {
      trendChartInstance.destroy();
      trendChartInstance = null;
    }
    return;
  }
  empty.hidden = true;
  canvas.hidden = false;

  const labels = entries.map((e) => e.date || "");
  const data = entries.map((e) => e.seconds);
  const accent = getComputedStyle(document.body).getPropertyValue("--cyan").trim() || "#29f1ff";

  if (trendChartInstance) trendChartInstance.destroy();

  trendChartInstance = new Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels,
      datasets: [
        {
          label: datasetLabel,
          data,
          borderColor: accent,
          backgroundColor: accent,
          stepped: "after",
          pointRadius: 4,
          pointHoverRadius: 6,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const timeStr = formatSeconds(ctx.parsed.y);
              return trendMode === "overall" ? `${entries[ctx.dataIndex].player} — ${timeStr}` : timeStr;
            },
          },
        },
      },
      scales: {
        y: {
          ticks: { color: "#9694c4", callback: (val) => formatSeconds(val) },
          grid: { color: "rgba(255,255,255,0.06)" },
        },
        x: {
          ticks: { color: "#9694c4" },
          grid: { display: false },
        },
      },
    },
  });
}

document.getElementById("trend-player").addEventListener("change", () => {
  updateTrendTrackOptions();
  renderTrendChart();
});
document.getElementById("trend-track").addEventListener("change", renderTrendChart);

function renderAll() {
  renderLeaderboard();
  renderTrackRankings(document.getElementById("track-search").value);
  renderLog();
  renderPlayerDatalist();
  renderRecords();
  renderTrendControls();
  renderTrendChart();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/* ---------- Toast ---------- */
let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
}

/* ---------- Firestore sync (both collections listen at all times, so
   switching modes is instant with no extra load) ---------- */
for (const mode of Object.keys(refs)) {
  onSnapshot(
    query(refs[mode], orderBy("createdAt", "desc")),
    (snapshot) => {
      raceData[mode] = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (mode === currentMode) renderAll();
    },
    (err) => {
      console.error(err);
      showToast("Couldn't connect — check firebase-config.js");
    }
  );
}

/* ---------- Mode toggle ---------- */
function setMode(mode) {
  currentMode = mode;
  document.body.classList.toggle("mode-super", mode === "super");
  document.getElementById("topbar-mark").textContent = mode === "super" ? "★" : "◈";
  document.getElementById("mode-hint").textContent = mode === "super" ? "Super Sonic" : "Regular";
  document.querySelectorAll(".mode-btn").forEach((btn) => {
    const isActive = btn.dataset.mode === mode;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  renderAll();
}

document.querySelectorAll(".mode-btn").forEach((btn) => {
  btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

/* ---------- Form: populate track select ---------- */
const trackSelect = document.getElementById("f-track");
for (const group of TRACK_GROUPS) {
  const optgroup = document.createElement("optgroup");
  optgroup.label = group.cup;
  for (const track of group.tracks) {
    const opt = document.createElement("option");
    opt.value = track;
    opt.textContent = track;
    optgroup.appendChild(opt);
  }
  trackSelect.appendChild(optgroup);
}

/* ---------- Form: default date to today ---------- */
document.getElementById("f-date").valueAsDate = new Date();

/* ---------- Form: submit ---------- */
document.getElementById("race-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const errorEl = document.getElementById("form-error");
  errorEl.textContent = "";

  const player = form.player.value.trim();
  const track = form.track.value;
  const timeText = form.time.value.trim();
  const date = form.date.value;

  const seconds = parseTime(timeText);
  if (seconds === null) {
    errorEl.textContent = "Time needs to be in M:SS.mmm format, e.g. 1:32.456";
    return;
  }
  if (!player) {
    errorEl.textContent = "Enter a driver name.";
    return;
  }

  const submitBtn = form.querySelector(".hero__submit");
  submitBtn.disabled = true;

  try {
    await addDoc(refs[currentMode], {
      player,
      track,
      timeText,
      seconds,
      date,
      notes: "",
      createdAt: serverTimestamp(),
    });
    form.reset();
    document.getElementById("f-date").valueAsDate = new Date();
    showToast(`Logged ${player} — ${track} — ${timeText} (${currentMode === "super" ? "Super Sonic" : "Regular"})`);
  } catch (err) {
    console.error(err);
    errorEl.textContent = "Couldn't save — check your Firebase setup in firebase-config.js";
  } finally {
    submitBtn.disabled = false;
  }
});

/* ---------- Log: delete ---------- */
document.getElementById("log-body").addEventListener("click", async (e) => {
  const btn = e.target.closest(".log-delete");
  if (!btn) return;
  const id = btn.dataset.id;
  if (!confirm("Delete this race entry? This can't be undone.")) return;
  try {
    await deleteDoc(doc(db, COLLECTIONS[currentMode], id));
    showToast("Entry deleted");
  } catch (err) {
    console.error(err);
    showToast("Couldn't delete — try again");
  }
});

/* ---------- Track search ---------- */
document.getElementById("track-search").addEventListener("input", (e) => {
  renderTrackRankings(e.target.value);
});

/* ---------- Tabs ---------- */
document.querySelectorAll(".tab").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => {
      t.classList.remove("is-active");
      t.setAttribute("aria-selected", "false");
    });
    document.querySelectorAll(".panel").forEach((p) => {
      p.classList.remove("is-active");
      p.hidden = true;
    });
    tabBtn.classList.add("is-active");
    tabBtn.setAttribute("aria-selected", "true");
    const panel = document.getElementById(`panel-${tabBtn.dataset.tab}`);
    panel.classList.add("is-active");
    panel.hidden = false;
  });
});
