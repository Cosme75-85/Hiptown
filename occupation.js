// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Taux d'occupation des salles de réunion
//  Gestion > Statistiques : courbe mois par mois (chaque salle + global),
//  pourcentages du mois choisi et rapport mensuel du nombre de réservations.
//  Calcul fait par l'outil de réservation (reservation/Occupation.gs) :
//  heures réservées / heures possibles du lundi au vendredi (8 h - 18 h),
//  les réservations du samedi et du dimanche comptant quand même.
//  Réservé à l'équipe Hiptown : un graphique par ville, avec les salles de cette
//  ville (un admin de ville ou de site ne voit que la sienne).
// ═══════════════════════════════════════════════════════

import { call } from "./salles.js";

const $ = id => document.getElementById(id);

// Couleurs des salles : toujours dans le même ordre (une salle garde sa couleur)
const ROOM_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const GLOBAL_COLOR = "#1E1847";
const KIND_LABELS = { all: "Toutes", internal: "Internes", external: "Externes" };

let state = { data: null, kind: "all", months: 12, selected: null, loading: false };

function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function monthLabel(month, long) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return long
    ? d.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
    : d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "") + (m === 1 ? " " + String(y).slice(2) : "");
}

const pct = v => v === null || v === undefined ? "–" : `${Math.round(v)} %`;

/** Heures et réservations d'une salle pour un mois, selon le filtre (toutes / internes / externes). */
function roomFigures(month, roomId, kind) {
  const r = month.rooms[roomId];
  if (!r) return { hours: 0, bookings: 0, maxHours: 0 };
  const parts = kind === "all" ? [r.internal, r.external] : [r[kind]];
  return {
    hours: parts.reduce((s, p) => s + (p?.hours || 0), 0),
    bookings: parts.reduce((s, p) => s + (p?.bookings || 0), 0),
    maxHours: r.maxHours || 0
  };
}

function rate(hours, maxHours) {
  return maxHours > 0 ? (hours / maxHours) * 100 : null;
}

/** Une ligne par mois pour les salles d'une ville : taux de chaque salle et global, réservations internes / externes. */
function computeRows(cityRooms) {
  const { data, kind } = state;
  return data.months.map(m => {
    let hours = 0, maxHours = 0;
    const rooms = {};
    cityRooms.forEach(room => {
      const f = roomFigures(m, room.id, kind);
      rooms[room.id] = rate(f.hours, f.maxHours);
      hours += f.hours;
      maxHours += f.maxHours;
    });
    const count = k => cityRooms.reduce((s, room) => s + (m.rooms[room.id]?.[k]?.bookings || 0), 0);
    return {
      month: m.month, weekdays: m.weekdays, rooms, global: rate(hours, maxHours),
      internal: count("internal"), external: count("external")
    };
  });
}

function cityName(id) {
  return (typeof PORTAIL !== "undefined" && PORTAIL.cities?.[id]?.name) || id || "Sans ville";
}

/** Salles regroupées par ville, dans l'ordre des villes du portail. */
function cityGroups() {
  const order = Object.keys((typeof PORTAIL !== "undefined" && PORTAIL.cities) || {});
  const groups = {};
  state.data.rooms.forEach(r => (groups[r.city] = groups[r.city] || []).push(r));
  return Object.keys(groups)
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b))
    .map(city => ({ city, rooms: groups[city] }));
}

export async function renderOccupancy() {
  const box = $("occ-box");
  if (!box) return;
  state.loading = true;
  box.innerHTML = '<p style="color:#94a3b8;padding:12px;">Lecture des agendas…</p>';
  let res;
  try {
    res = await call("getRoomOccupancy", { months: state.months });
  } catch (err) {
    console.error(err);
    res = { success: false, message: "Outil de réservation injoignable, merci de réessayer." };
  }
  state.loading = false;
  if (!res || !res.success) {
    box.innerHTML = `<p style="color:#dc2626;padding:12px;">${escapeHtml(res?.message && res.message !== "Action inconnue."
      ? res.message : "Taux d'occupation indisponible : l'outil de réservation est-il à jour (fichier Occupation.gs) ?")}</p>`;
    return;
  }
  if (!res.rooms.length) {
    box.innerHTML = '<p style="color:#94a3b8;padding:12px;">Aucune salle de réunion.</p>';
    return;
  }
  state.data = res;
  // Par défaut : le dernier mois terminé (le mois en cours n'est pas fini)
  const list = res.months.map(m => m.month);
  if (!list.includes(state.selected)) {
    const i = list.indexOf(res.currentMonth);
    state.selected = list[i > 0 ? i - 1 : list.length - 1];
  }
  draw();
}

function draw() {
  const box = $("occ-box");
  const { data } = state;
  const groups = cityGroups();
  const months = data.months.map(m => m.month);
  const selected = months.includes(state.selected) ? state.selected : months[months.length - 1];

  const kindBtns = Object.entries(KIND_LABELS).map(([k, label]) =>
    `<button type="button" class="occ-seg${state.kind === k ? " active" : ""}" data-kind="${k}" aria-pressed="${state.kind === k}">${label}</button>`).join("");
  const monthsOpts = [6, 12, 24].map(n => `<option value="${n}"${state.months === n ? " selected" : ""}>${n} derniers mois</option>`).join("");
  const monthOpts = months.slice().reverse().map(mo =>
    `<option value="${mo}"${mo === selected ? " selected" : ""}>${escapeHtml(monthLabel(mo, true))}${mo === data.currentMonth ? " (en cours)" : ""}</option>`).join("");

  const filters = `<div class="occ-filters">
      <div class="occ-segs" role="group" aria-label="Réservations comptées">${kindBtns}</div>
      <select class="profile-input occ-select" id="occ-months" aria-label="Période">${monthsOpts}</select>
      <label for="occ-month" class="occ-month-label">Mois</label>
      <select class="profile-input occ-select" id="occ-month">${monthOpts}</select>
      <button type="button" class="direct-btn occ-csv" id="occ-csv">⬇️ Rapport mensuel (Excel)</button>
    </div>`;

  const blocks = groups.map((g, gi) => cityBlock(g, gi, selected, groups.length > 1)).join("");
  box.innerHTML = filters + blocks;

  const allRows = groups.map(g => ({ city: g.city, rooms: g.rooms, rows: computeRows(g.rooms) }));
  allRows.forEach((g, gi) => drawChart(gi, g.rows, g.rooms));

  box.querySelectorAll(".occ-seg").forEach(b => b.addEventListener("click", () => { state.kind = b.dataset.kind; draw(); }));
  $("occ-month").addEventListener("change", e => { state.selected = e.target.value; draw(); });
  $("occ-months").addEventListener("change", e => { state.months = Number(e.target.value); renderOccupancy(); });
  $("occ-csv").addEventListener("click", () => downloadCsv(allRows));
}

/** Bloc d'une ville : cases du mois choisi, courbe, légende et rapport mensuel. */
function cityBlock(group, gi, selected, showCity) {
  const { data } = state;
  const rooms = group.rooms;
  const rows = computeRows(rooms);
  const sel = rows.find(r => r.month === selected) || rows[rows.length - 1];
  const color = i => ROOM_COLORS[i % ROOM_COLORS.length];

  const title = `<h4 class="occ-city">📍 ${escapeHtml(cityName(group.city))}</h4>`;
  const info = `<p class="stats-sub occ-info">${escapeHtml(monthLabel(sel.month, true))} : ${sel.weekdays} jours du lundi au vendredi · ${sel.internal + sel.external} réservations (${sel.internal} internes, ${sel.external} externes)</p>`;
  const tiles = `<div class="occ-tiles">
      <div class="occ-tile occ-tile-global"><span class="occ-tile-label"><i style="background:${GLOBAL_COLOR}"></i>Global ${escapeHtml(cityName(group.city))}</span><b>${pct(sel.global)}</b></div>
      ${rooms.map((room, i) => `<div class="occ-tile"><span class="occ-tile-label"><i style="background:${color(i)}"></i>${escapeHtml(room.name)}</span><b>${pct(sel.rooms[room.id])}</b></div>`).join("")}
    </div>`;
  const legend = `<div class="occ-legend">
      <span><i style="background:${GLOBAL_COLOR};height:4px;"></i>Global</span>
      ${rooms.map((room, i) => `<span><i style="background:${color(i)}"></i>${escapeHtml(room.name)}${room.archived ? " (retirée)" : ""}</span>`).join("")}
    </div>`;
  const head = `<tr><th>Mois</th>${rooms.map(r => `<th>${escapeHtml(r.name)}</th>`).join("")}<th>Global</th><th>Réservations internes</th><th>Réservations externes</th><th>Total</th></tr>`;
  const body = rows.slice().reverse().map(r => `<tr${r.month === sel.month ? ' class="occ-row-sel"' : ""}>
      <td>${escapeHtml(monthLabel(r.month, true))}${r.month === data.currentMonth ? ' <span class="stats-sub">(en cours)</span>' : ""}</td>
      ${rooms.map(room => `<td>${pct(r.rooms[room.id])}</td>`).join("")}
      <td><b>${pct(r.global)}</b></td><td>${r.internal}</td><td>${r.external}</td><td><b>${r.internal + r.external}</b></td></tr>`).join("");

  return `<section class="occ-city-block">${title}${info}${tiles}
    <h4 class="stats-h4">Évolution du taux d'occupation (${KIND_LABELS[state.kind].toLowerCase()})</h4>
    <div class="occ-chart-wrap"><div id="occ-chart-${gi}"></div><div class="occ-tip" id="occ-tip-${gi}" hidden></div></div>
    ${legend}
    <h4 class="stats-h4">Rapport mensuel${showCity ? " — " + escapeHtml(cityName(group.city)) : ""}</h4>
    <div class="stats-scroll"><table class="stats-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>
  </section>`;
}

/** Courbe en SVG : une ligne par salle, la ligne globale plus épaisse, survol mois par mois. */
function drawChart(gi, rows, cityRooms) {
  const host = $(`occ-chart-${gi}`);
  const W = Math.max(320, host.clientWidth || 640);
  const H = 260;
  const m = { top: 14, right: 16, bottom: 28, left: 42 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;

  const values = rows.flatMap(r => [r.global, ...Object.values(r.rooms)]).filter(v => v !== null);
  const top = Math.max(100, Math.ceil(Math.max(0, ...values) / 25) * 25);
  const x = i => m.left + (rows.length === 1 ? iw / 2 : (i * iw) / (rows.length - 1));
  const y = v => m.top + ih - (v / top) * ih;

  const grid = [];
  for (let v = 0; v <= top; v += 25) {
    grid.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e7eb" stroke-width="1"${v === 100 && top > 100 ? ' stroke-dasharray="4 3"' : ""}/>`
      + `<text x="${m.left - 8}" y="${y(v) + 4}" text-anchor="end" class="occ-axis">${v} %</text>`);
  }
  const step = Math.ceil(rows.length / Math.max(1, Math.floor(iw / 54)));
  const xLabels = rows.map((r, i) => i % step === 0
    ? `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="occ-axis">${escapeHtml(monthLabel(r.month))}</text>` : "").join("");

  const path = get => {
    let d = "", pen = false;
    rows.forEach((r, i) => {
      const v = get(r);
      if (v === null || v === undefined) { pen = false; return; }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const dots = (get, col, r) => rows.map((row, i) => {
    const v = get(row);
    return v === null || v === undefined ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="${r}" fill="${col}" stroke="#fff" stroke-width="2"/>`;
  }).join("");

  const lines = cityRooms.map((room, i) => {
    const col = ROOM_COLORS[i % ROOM_COLORS.length];
    const get = r => r.rooms[room.id];
    return `<path d="${path(get)}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` + dots(get, col, 3);
  }).join("");
  const globalLine = `<path d="${path(r => r.global)}" fill="none" stroke="${GLOBAL_COLOR}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>`
    + dots(r => r.global, GLOBAL_COLOR, 4.5);

  const selIdx = rows.findIndex(r => r.month === state.selected);
  const selBand = selIdx >= 0 ? `<line x1="${x(selIdx)}" x2="${x(selIdx)}" y1="${m.top}" y2="${m.top + ih}" stroke="#cbd5e1" stroke-width="1"/>` : "";

  host.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Taux d'occupation des salles de réunion, mois par mois">
      ${grid.join("")}${xLabels}${selBand}${lines}${globalLine}
      <line class="occ-cross" x1="0" x2="0" y1="${m.top}" y2="${m.top + ih}" stroke="#64748b" stroke-width="1" visibility="hidden"/>
      <rect x="${m.left - 10}" y="0" width="${iw + 20}" height="${H}" fill="transparent" class="occ-hit" style="cursor:pointer"/>
    </svg>`;

  // Survol : ligne verticale et bulle avec les valeurs du mois ; clic : choisit le mois
  const svg = host.querySelector("svg");
  const tip = $(`occ-tip-${gi}`);
  const cross = svg.querySelector(".occ-cross");
  const indexAt = evt => {
    const box = svg.getBoundingClientRect();
    const px = evt.clientX - box.left;
    return Math.max(0, Math.min(rows.length - 1, Math.round(((px - m.left) / iw) * (rows.length - 1))));
  };
  const hit = svg.querySelector(".occ-hit");
  hit.addEventListener("mousemove", evt => {
    const i = indexAt(evt);
    const r = rows[i];
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    const items = cityRooms.map((room, k) => ({ name: room.name, col: ROOM_COLORS[k % ROOM_COLORS.length], v: r.rooms[room.id] }))
      .sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
    tip.innerHTML = `<b>${escapeHtml(monthLabel(r.month, true))}</b>`
      + `<div class="occ-tip-row occ-tip-global"><i style="background:${GLOBAL_COLOR}"></i>Global<span>${pct(r.global)}</span></div>`
      + items.map(it => `<div class="occ-tip-row"><i style="background:${it.col}"></i>${escapeHtml(it.name)}<span>${pct(it.v)}</span></div>`).join("")
      + `<div class="occ-tip-foot">${r.internal} internes · ${r.external} externes</div>`;
    tip.hidden = false;
    const left = x(i) + 14 + tip.offsetWidth > W ? x(i) - 14 - tip.offsetWidth : x(i) + 14;
    tip.style.left = `${left}px`;
    tip.style.top = `${m.top}px`;
  });
  hit.addEventListener("mouseleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  hit.addEventListener("click", evt => { state.selected = rows[indexAt(evt)].month; draw(); });
}

/** Fichier pour Excel ou Google Sheets : une ligne par ville et par mois. */
function downloadCsv(groups) {
  const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const num = v => v === null || v === undefined ? "" : String(Math.round(v * 10) / 10).replace(".", ",");
  const lines = [];
  groups.forEach(g => {
    if (lines.length) lines.push("");
    lines.push([cityName(g.city)].map(cell).join(";"));
    lines.push(["Mois", ...g.rooms.map(r => `${r.name} (%)`), "Global (%)", "Réservations internes", "Réservations externes", "Total réservations"].map(cell).join(";"));
    g.rows.forEach(r => lines.push([monthLabel(r.month, true), ...g.rooms.map(room => num(r.rooms[room.id])), num(r.global), r.internal, r.external, r.internal + r.external].map(cell).join(";")));
  });
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `occupation-salles-${KIND_LABELS[state.kind].toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  if (!state.data || $("occ-box")?.offsetParent === null) return;
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(draw, 150);
});
