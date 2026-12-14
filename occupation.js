// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Taux d'occupation des salles de réunion (équipe Hiptown)
//  1. Page « Salle de réunion » de l'équipe (step-mes-resa, mes-reservations.js) :
//     courbe mois par mois, pourcentages du mois choisi et rapport mensuel.
//     - une ville à la fois : celle de l'admin de ville ou de site ; l'admin général choisit la ville ;
//     - salles : toutes d'un coup, ou une par une (plusieurs possibles) ;
//     - réservations : toutes, internes, externes, ou « Interne et externe » (deux courbes).
//  2. Accueil de l'équipe : aperçu (taux du dernier mois terminé et petite courbe par ville),
//     qui ouvre la page « Salle de réunion ». Il s'insère dans l'accueil existant : sur ordinateur,
//     carte sous « Ma semaine » et « Messages » (accueil-ordi.js) ; sur téléphone, au-dessus des cases.
//  Calcul fait par l'outil de réservation (reservation/Occupation.gs) : heures réservées /
//  heures possibles du lundi au vendredi (8 h - 18 h), samedi et dimanche comptant quand même.
//  Réservé aux admins : admin général et admins de ville (l'équipe de site ne le voit pas).
//  Le serveur vérifie aussi le compte, et ne répond que pour la ville de l'admin.
// ═══════════════════════════════════════════════════════

import { call } from "./salles.js";

const $ = id => document.getElementById(id);

// Couleurs des salles : toujours dans le même ordre (une salle garde sa couleur)
const ROOM_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
const GLOBAL_COLOR = "#1E1847";
const SPLIT_COLORS = { internal: "#257de0", external: "#f47230" };
const KIND_LABELS = { all: "Toutes", internal: "Internes", external: "Externes", split: "Interne et externe" };

let state = { data: null, kind: "all", months: 12, selected: null, city: null, rooms: {} };
let isAdmin = false; // admin général ou admin de ville (connu par l'évènement hiptown-dashboard)

/** Le compte connecté peut-il voir le taux d'occupation ? (équipe Hiptown, sauf l'équipe de site) */
export function canSeeOccupancy() { return isAdmin; }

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
const rate = (hours, maxHours) => maxHours > 0 ? (hours / maxHours) * 100 : null;

function cityName(id) {
  return (typeof PORTAIL !== "undefined" && PORTAIL.cities?.[id]?.name) || id || "Sans ville";
}

/** Villes qui ont des salles, dans l'ordre des villes du portail. */
function citiesOf(data) {
  const order = Object.keys((typeof PORTAIL !== "undefined" && PORTAIL.cities) || {});
  const ids = [...new Set(data.rooms.map(r => r.city))];
  return ids.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
}

/**
 * Une ligne par mois pour un groupe de salles : taux de chaque salle (selon le filtre),
 * taux global, taux interne et externe, nombre de réservations.
 */
function computeRows(data, rooms, kind) {
  const roomKind = kind === "split" ? "all" : kind;
  return data.months.map(m => {
    const sum = { all: 0, internal: 0, external: 0, max: 0, nInt: 0, nExt: 0 };
    const perRoom = {};
    rooms.forEach(room => {
      const r = m.rooms[room.id];
      if (!r) { perRoom[room.id] = null; return; }
      const hi = r.internal?.hours || 0, he = r.external?.hours || 0;
      const h = roomKind === "internal" ? hi : roomKind === "external" ? he : hi + he;
      perRoom[room.id] = rate(h, r.maxHours || 0);
      sum.internal += hi; sum.external += he; sum.all += hi + he; sum.max += r.maxHours || 0;
      sum.nInt += r.internal?.bookings || 0; sum.nExt += r.external?.bookings || 0;
    });
    return {
      month: m.month, weekdays: m.weekdays, rooms: perRoom,
      global: rate(roomKind === "internal" ? sum.internal : roomKind === "external" ? sum.external : sum.all, sum.max),
      total: rate(sum.all, sum.max), internalRate: rate(sum.internal, sum.max), externalRate: rate(sum.external, sum.max),
      internal: sum.nInt, external: sum.nExt
    };
  });
}

/** Dernier mois terminé (le mois en cours n'est pas fini), sinon le dernier de la liste. */
function lastCompleteMonth(data) {
  const list = data.months.map(m => m.month);
  const i = list.indexOf(data.currentMonth);
  return list[i > 0 ? i - 1 : list.length - 1];
}

async function fetchOccupancy(months) {
  try {
    return await call("getRoomOccupancy", { months });
  } catch (err) {
    console.error(err);
    return { success: false, message: "Outil de réservation injoignable, merci de réessayer." };
  }
}

function errorText(res) {
  return res?.message && res.message !== "Action inconnue."
    ? res.message : "Taux d'occupation indisponible : l'outil de réservation est-il à jour (fichier Occupation.gs) ?";
}

// ==================== PAGE « SALLE DE RÉUNION » ====================

export async function renderOccupancy() {
  const box = $("occ-box");
  if (!box) return;
  box.innerHTML = '<p style="color:#94a3b8;padding:12px;">Lecture des agendas…</p>';
  const res = await fetchOccupancy(state.months);
  if (!res || !res.success) {
    box.innerHTML = `<p style="color:#dc2626;padding:12px;">${escapeHtml(errorText(res))}</p>`;
    return;
  }
  if (!res.rooms.length) {
    box.innerHTML = '<p style="color:#94a3b8;padding:12px;">Aucune salle de réunion dans votre ville pour l\'instant.</p>';
    return;
  }
  state.data = res;
  const cities = citiesOf(res);
  if (!cities.includes(state.city)) state.city = cities[0];
  if (!res.months.some(m => m.month === state.selected)) state.selected = lastCompleteMonth(res);
  draw();
}

/** Salles choisies dans la ville affichée (toutes si aucune n'est choisie). */
function chosenRooms(cityRooms) {
  const picked = state.rooms[state.city];
  const list = picked && picked.length ? cityRooms.filter(r => picked.includes(r.id)) : [];
  return list.length ? list : cityRooms;
}

function draw() {
  const box = $("occ-box");
  const { data } = state;
  const cities = citiesOf(data);
  const cityRooms = data.rooms.filter(r => r.city === state.city);
  const rooms = chosenRooms(cityRooms);
  const allChosen = rooms.length === cityRooms.length;
  const colorOf = room => ROOM_COLORS[cityRooms.indexOf(room) % ROOM_COLORS.length];
  const split = state.kind === "split";
  const rows = computeRows(data, rooms, state.kind);
  const sel = rows.find(r => r.month === state.selected) || rows[rows.length - 1];
  const globalLabel = allChosen ? `Global ${cityName(state.city)}` : "Global des salles choisies";

  // Ville : choix pour l'admin général (plusieurs villes reçues), sinon simple titre
  const cityCtl = cities.length > 1
    ? `<div class="occ-segs occ-cities" role="group" aria-label="Ville">${cities.map(c =>
        `<button type="button" class="occ-seg${c === state.city ? " active" : ""}" data-city="${escapeHtml(c)}" aria-pressed="${c === state.city}">📍 ${escapeHtml(cityName(c))}</button>`).join("")}</div>`
    : `<h4 class="occ-city">📍 ${escapeHtml(cityName(state.city))}</h4>`;

  const roomChips = `<div class="occ-chips" role="group" aria-label="Salles">
      <button type="button" class="occ-chip${allChosen ? " active" : ""}" data-room="*" aria-pressed="${allChosen}">Toutes les salles</button>
      ${cityRooms.map(r => {
        const on = !allChosen && rooms.includes(r);
        return `<button type="button" class="occ-chip${on ? " active" : ""}" data-room="${escapeHtml(r.id)}" aria-pressed="${on}"><i style="background:${colorOf(r)}"></i>${escapeHtml(r.name)}${r.archived ? " (retirée)" : ""}</button>`;
      }).join("")}
    </div>`;

  const kindBtns = Object.entries(KIND_LABELS).map(([k, label]) =>
    `<button type="button" class="occ-seg${state.kind === k ? " active" : ""}" data-kind="${k}" aria-pressed="${state.kind === k}">${label}</button>`).join("");
  const monthsOpts = [6, 12, 24].map(n => `<option value="${n}"${state.months === n ? " selected" : ""}>${n} derniers mois</option>`).join("");
  const monthOpts = rows.slice().reverse().map(r =>
    `<option value="${r.month}"${r.month === sel.month ? " selected" : ""}>${escapeHtml(monthLabel(r.month, true))}${r.month === data.currentMonth ? " (en cours)" : ""}</option>`).join("");

  const filters = `<div class="occ-filters">
      <div class="occ-segs" role="group" aria-label="Réservations comptées">${kindBtns}</div>
      <select class="profile-input occ-select" id="occ-months" aria-label="Période">${monthsOpts}</select>
      <label for="occ-month" class="occ-month-label">Mois</label>
      <select class="profile-input occ-select" id="occ-month">${monthOpts}</select>
      <button type="button" class="direct-btn occ-csv" id="occ-csv">⬇️ Rapport mensuel (Excel)</button>
    </div>`;

  const info = `<p class="stats-sub occ-info">${escapeHtml(monthLabel(sel.month, true))} : ${sel.weekdays} jours du lundi au vendredi · ${sel.internal + sel.external} réservations (${sel.internal} internes, ${sel.external} externes)</p>`;
  const tile = (label, color, value, cls = "") =>
    `<div class="occ-tile ${cls}"><span class="occ-tile-label"><i style="background:${color}"></i>${escapeHtml(label)}</span><b>${pct(value)}</b></div>`;
  const tiles = `<div class="occ-tiles">${split
    ? tile(globalLabel, GLOBAL_COLOR, sel.total, "occ-tile-global")
      + tile(`Interne · ${sel.internal} rés.`, SPLIT_COLORS.internal, sel.internalRate)
      + tile(`Externe · ${sel.external} rés.`, SPLIT_COLORS.external, sel.externalRate)
    : (rooms.length > 1 ? tile(globalLabel, GLOBAL_COLOR, sel.global, "occ-tile-global") : "")
      + rooms.map(r => tile(r.name, colorOf(r), sel.rooms[r.id], rooms.length === 1 ? "occ-tile-global" : "")).join("")}</div>`;

  // Courbes : une par salle (+ global), ou interne / externe / total
  const series = split
    ? [{ name: "Total", color: GLOBAL_COLOR, get: r => r.total, main: true },
       { name: "Interne", color: SPLIT_COLORS.internal, get: r => r.internalRate },
       { name: "Externe", color: SPLIT_COLORS.external, get: r => r.externalRate }]
    : [...(rooms.length > 1 ? [{ name: "Global", color: GLOBAL_COLOR, get: r => r.global, main: true }] : []),
       ...rooms.map(room => ({ name: room.name, color: colorOf(room), get: r => r.rooms[room.id], main: rooms.length === 1 }))];
  const legend = `<div class="occ-legend">${series.map(s =>
    `<span><i style="background:${s.color};${s.main ? "height:4px;" : ""}"></i>${escapeHtml(s.name)}</span>`).join("")}</div>`;

  const head = `<tr><th>Mois</th>${rooms.map(r => `<th>${escapeHtml(r.name)}</th>`).join("")}<th>Global</th>`
    + `<th>Interne</th><th>Externe</th><th>Réservations internes</th><th>Réservations externes</th><th>Total</th></tr>`;
  const body = rows.slice().reverse().map(r => `<tr${r.month === sel.month ? ' class="occ-row-sel"' : ""}>
      <td>${escapeHtml(monthLabel(r.month, true))}${r.month === data.currentMonth ? ' <span class="stats-sub">(en cours)</span>' : ""}</td>
      ${rooms.map(room => `<td>${pct(r.rooms[room.id])}</td>`).join("")}
      <td><b>${pct(split ? r.total : r.global)}</b></td><td>${pct(r.internalRate)}</td><td>${pct(r.externalRate)}</td>
      <td>${r.internal}</td><td>${r.external}</td><td><b>${r.internal + r.external}</b></td></tr>`).join("");

  box.innerHTML = cityCtl + roomChips + filters + info + tiles
    + `<h4 class="stats-h4">Évolution du taux d'occupation (${KIND_LABELS[state.kind].toLowerCase()})</h4>`
    + `<div class="occ-chart-wrap"><div id="occ-chart"></div><div class="occ-tip" id="occ-tip" hidden></div></div>`
    + legend
    + `<h4 class="stats-h4">Rapport mensuel — ${escapeHtml(cityName(state.city))}</h4>`
    + `<p class="stats-sub" style="margin:-4px 0 8px;">Interne / Externe : part des heures possibles réservée par chaque famille (leur somme donne le global).</p>`
    + `<div class="stats-scroll"><table class="stats-table"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;

  drawChart($("occ-chart"), $("occ-tip"), rows, series, { height: 260, selected: sel.month, interactive: true });

  box.querySelectorAll("[data-city]").forEach(b => b.addEventListener("click", () => { state.city = b.dataset.city; draw(); }));
  box.querySelectorAll("[data-kind]").forEach(b => b.addEventListener("click", () => { state.kind = b.dataset.kind; draw(); }));
  box.querySelectorAll("[data-room]").forEach(b => b.addEventListener("click", () => toggleRoom(b.dataset.room, cityRooms, allChosen)));
  $("occ-month").addEventListener("change", e => { state.selected = e.target.value; draw(); });
  $("occ-months").addEventListener("change", e => { state.months = Number(e.target.value); renderOccupancy(); });
  $("occ-csv").addEventListener("click", () => downloadCsv(rows, rooms));
}

/** « Toutes les salles » : toutes d'un coup ; une salle : seule (depuis « toutes »), sinon ajoutée ou retirée. */
function toggleRoom(id, cityRooms, allChosen) {
  if (id === "*") {
    state.rooms[state.city] = [];
  } else if (allChosen) {
    state.rooms[state.city] = [id];
  } else {
    const picked = (state.rooms[state.city] || []).filter(x => cityRooms.some(r => r.id === x));
    const next = picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id];
    state.rooms[state.city] = next.length === cityRooms.length ? [] : next;
  }
  draw();
}

/**
 * Courbes en SVG. series : [{ name, color, get(row), main }] (main = ligne épaisse).
 * Survol (interactive) : ligne verticale et bulle avec les valeurs du mois ; clic : choisit le mois.
 */
function drawChart(host, tip, rows, series, opts) {
  const compact = !opts.interactive;
  const W = Math.max(compact ? 200 : 320, host.clientWidth || 640);
  const H = opts.height;
  const m = compact ? { top: 8, right: 8, bottom: 20, left: 42 } : { top: 14, right: 16, bottom: 28, left: 42 };
  const iw = W - m.left - m.right, ih = H - m.top - m.bottom;

  const values = rows.flatMap(r => series.map(s => s.get(r))).filter(v => v !== null && v !== undefined);
  const top = Math.max(100, Math.ceil(Math.max(0, ...values) / 25) * 25);
  const x = i => m.left + (rows.length === 1 ? iw / 2 : (i * iw) / (rows.length - 1));
  const y = v => m.top + ih - (v / top) * ih;

  const grid = [];
  for (let v = 0; v <= top; v += compact ? 50 : 25) {
    grid.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e7eb" stroke-width="1"/>`
      + `<text x="${m.left - 6}" y="${y(v) + 4}" text-anchor="end" class="occ-axis">${v} %</text>`);
  }
  const step = Math.ceil(rows.length / Math.max(1, Math.floor(iw / 54)));
  const xLabels = rows.map((r, i) => i % step === 0
    ? `<text x="${x(i)}" y="${H - (compact ? 4 : 8)}" text-anchor="middle" class="occ-axis">${escapeHtml(monthLabel(r.month))}</text>` : "").join("");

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
  const dots = (get, col, rad) => rows.map((row, i) => {
    const v = get(row);
    return v === null || v === undefined ? "" : `<circle cx="${x(i)}" cy="${y(v)}" r="${rad}" fill="${col}" stroke="#fff" stroke-width="2"/>`;
  }).join("");
  // Lignes fines d'abord, la ligne principale par-dessus
  const lines = [...series].sort((a, b) => (a.main ? 1 : 0) - (b.main ? 1 : 0)).map(s =>
    `<path d="${path(s.get)}" fill="none" stroke="${s.color}" stroke-width="${s.main ? 3.5 : 2}" stroke-linejoin="round" stroke-linecap="round"/>`
    + dots(s.get, s.color, s.main ? 4.5 : 3)).join("");

  const selIdx = rows.findIndex(r => r.month === opts.selected);
  const selBand = selIdx >= 0 && !compact ? `<line x1="${x(selIdx)}" x2="${x(selIdx)}" y1="${m.top}" y2="${m.top + ih}" stroke="#cbd5e1" stroke-width="1"/>` : "";

  host.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="Taux d'occupation des salles de réunion, mois par mois">
      ${grid.join("")}${xLabels}${selBand}${lines}
      ${compact ? "" : `<line class="occ-cross" x1="0" x2="0" y1="${m.top}" y2="${m.top + ih}" stroke="#64748b" stroke-width="1" visibility="hidden"/>
      <rect x="${m.left - 10}" y="0" width="${iw + 20}" height="${H}" fill="transparent" class="occ-hit" style="cursor:pointer"/>`}
    </svg>`;
  if (compact) return;

  const svg = host.querySelector("svg");
  const cross = svg.querySelector(".occ-cross");
  const indexAt = evt => {
    const px = evt.clientX - svg.getBoundingClientRect().left;
    return Math.max(0, Math.min(rows.length - 1, Math.round(((px - m.left) / iw) * (rows.length - 1))));
  };
  const hit = svg.querySelector(".occ-hit");
  hit.addEventListener("mousemove", evt => {
    const i = indexAt(evt);
    const r = rows[i];
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
    const items = series.map(s => ({ ...s, v: s.get(r) })).sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0) || (b.v ?? -1) - (a.v ?? -1));
    tip.innerHTML = `<b>${escapeHtml(monthLabel(r.month, true))}</b>`
      + items.map(it => `<div class="occ-tip-row${it.main ? " occ-tip-global" : ""}"><i style="background:${it.color}"></i>${escapeHtml(it.name)}<span>${pct(it.v)}</span></div>`).join("")
      + `<div class="occ-tip-foot">${r.internal} internes · ${r.external} externes</div>`;
    tip.hidden = false;
    const left = x(i) + 14 + tip.offsetWidth > W ? x(i) - 14 - tip.offsetWidth : x(i) + 14;
    tip.style.left = `${left}px`;
    tip.style.top = `${m.top}px`;
  });
  hit.addEventListener("mouseleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  hit.addEventListener("click", evt => { state.selected = rows[indexAt(evt)].month; draw(); });
}

/** Fichier pour Excel ou Google Sheets : une ligne par mois, salles choisies de la ville affichée. */
function downloadCsv(rows, rooms) {
  const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const num = v => v === null || v === undefined ? "" : String(Math.round(v * 10) / 10).replace(".", ",");
  const split = state.kind === "split";
  const lines = [[cityName(state.city) + " — réservations : " + KIND_LABELS[state.kind].toLowerCase()].map(cell).join(";"),
    ["Mois", ...rooms.map(r => `${r.name} (%)`), "Global (%)", "Interne (%)", "Externe (%)", "Réservations internes", "Réservations externes", "Total réservations"].map(cell).join(";")];
  rows.forEach(r => lines.push([monthLabel(r.month, true), ...rooms.map(room => num(r.rooms[room.id])),
    num(split ? r.total : r.global), num(r.internalRate), num(r.externalRate), r.internal, r.external, r.internal + r.external].map(cell).join(";")));
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `occupation-salles-${String(state.city)}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// ==================== APERÇU SUR L'ACCUEIL DE L'ÉQUIPE ====================

const PREVIEW_MONTHS = 6;
let preview = { token: 0, loadedAt: 0, data: null };

const wideHome = window.matchMedia("(min-width: 900px)");

/** Ordinateur (menu à gauche) : dans le bloc d'accueil, avant les actions rapides ; sinon au-dessus des cases. */
function placePreview(card) {
  const homeD = $("home-d");
  const quick = $("home-d-quick");
  const inHome = wideHome.matches && document.body.classList.contains("nav-on") && homeD && quick;
  card.classList.toggle("home-d-card", !!inHome);
  card.classList.toggle("occ-preview-in-home", !!inHome);
  if (inHome) {
    if (card.nextElementSibling !== quick) homeD.insertBefore(card, quick);
  } else {
    const grid = $("tiles-grid");
    if (grid && card.nextElementSibling !== grid) grid.parentNode.insertBefore(card, grid);
  }
}

function previewCard() {
  let card = $("occ-preview");
  if (card) { placePreview(card); return card; }
  if (!$("step-dashboard") || !$("tiles-grid")) return null;
  card = document.createElement("button");
  card.type = "button";
  card.id = "occ-preview";
  card.className = "occ-preview";
  card.hidden = true;
  card.setAttribute("aria-label", "Ouvrir le taux d'occupation des salles de réunion");
  card.addEventListener("click", () => window.openTileAction && window.openTileAction("mesresa"));
  placePreview(card);
  return card;
}

async function loadPreview() {
  if (!isAdmin) return;
  const card = previewCard();
  if (!card) return;
  if (Date.now() - preview.loadedAt < 60000 && preview.data) return renderPreview();
  const mine = ++preview.token;
  card.hidden = false;
  card.innerHTML = '<span class="occ-preview-title">📈 Taux d\'occupation des salles</span><span class="occ-preview-empty">Chargement…</span>';
  const res = await fetchOccupancy(12); // même période que la page (résultat gardé 10 min par le serveur)
  if (mine !== preview.token) return;
  if (!res || !res.success) {
    card.innerHTML = '<span class="occ-preview-title">📈 Taux d\'occupation des salles</span>'
      + `<span class="occ-preview-empty">${escapeHtml(errorText(res))}</span>`;
    return;
  }
  if (!res.rooms.length) { card.hidden = true; return; }
  preview.data = res;
  preview.loadedAt = Date.now();
  renderPreview();
}

function renderPreview() {
  if (!isAdmin) return;
  const card = previewCard();
  const data = preview.data;
  if (!card || !data) return;
  const month = lastCompleteMonth(data);
  const short = { ...data, months: data.months.slice(-PREVIEW_MONTHS) };
  const cities = citiesOf(data);
  card.hidden = false;
  card.innerHTML = `<span class="occ-preview-head"><span class="occ-preview-title">📈 Taux d'occupation des salles</span>`
    + `<span class="occ-preview-sub">${escapeHtml(monthLabel(month, true))} · voir le détail ›</span></span>`
    + `<span class="occ-preview-cities">${cities.map((c, i) => {
        const rooms = data.rooms.filter(r => r.city === c);
        const row = computeRows(data, rooms, "all").find(r => r.month === month);
        return `<span class="occ-preview-city"><span class="occ-preview-name">📍 ${escapeHtml(cityName(c))}</span>`
          + `<b class="occ-preview-pct">${pct(row?.global)}</b>`
          + `<span class="occ-preview-split"><i style="background:${SPLIT_COLORS.internal}"></i>${pct(row?.internalRate)} interne · <i style="background:${SPLIT_COLORS.external}"></i>${pct(row?.externalRate)} externe</span>`
          + `<span class="occ-preview-chart" id="occ-preview-chart-${i}"></span></span>`;
      }).join("")}</span>`;
  cities.forEach((c, i) => {
    const rooms = data.rooms.filter(r => r.city === c);
    const rows = computeRows(short, rooms, "all");
    drawChart($(`occ-preview-chart-${i}`), null, rows, [
      { name: "Interne", color: SPLIT_COLORS.internal, get: r => r.internalRate },
      { name: "Externe", color: SPLIT_COLORS.external, get: r => r.externalRate },
      { name: "Global", color: GLOBAL_COLOR, get: r => r.global, main: true }
    ], { height: 110, interactive: false });
  });
}

document.addEventListener("hiptown-dashboard", e => {
  const d = e.detail || {};
  // Admins seulement : équipe Hiptown hors équipe de site (son périmètre a une liste de sites),
  // et jamais dans l'aperçu d'un compte client
  isAdmin = d.space === "hiptown" && !d.preview && !(d.scope && Array.isArray(d.scope.siteIds));
  if (!isAdmin) {
    // Client, équipe de site ou aperçu d'un compte client : la carte est retirée de la page
    preview.token++;
    $("occ-preview")?.remove();
    return;
  }
  previewCard();
  preview.loadedAt = 0;
  loadPreview();
});
document.addEventListener("hiptown-signed-out", () => {
  isAdmin = false;
  preview = { token: preview.token + 1, loadedAt: 0, data: null };
  state = { data: null, kind: "all", months: 12, selected: null, city: null, rooms: {} };
  $("occ-preview")?.remove();
});

if (wideHome.addEventListener) wideHome.addEventListener("change", () => {
  const card = $("occ-preview");
  if (card) { placePreview(card); if (preview.data) renderPreview(); }
});

// Menu de gauche affiché ou masqué (nav.js) : l'aperçu change de place
new MutationObserver(() => { const card = $("occ-preview"); if (card) placePreview(card); })
  .observe(document.body, { attributes: true, attributeFilter: ["class"] });

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.data && $("occ-box")?.offsetParent) draw();
    if (preview.data && $("occ-preview")?.offsetParent) renderPreview();
  }, 150);
});
