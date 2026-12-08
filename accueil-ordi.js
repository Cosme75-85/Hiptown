// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Accueil sur ordinateur
// ═══════════════════════════════════════════════════════
//  Au-dessus des cases de l'accueil, sur grand écran seulement (900 px et plus, voir style.css) :
//   - « Bonjour Prénom » ;
//   - « Ma semaine » : les réunions du lundi au vendredi de la semaine en cours
//     (les siennes pour un client, toutes les salles pour l'équipe, comme « Mes réservations ») ;
//   - « Messages » : les trois dernières discussions (messagerie.js, évènement hiptown-messages).
//  Sur téléphone, ce bloc est masqué et l'accueil ne change pas.

import { auth } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const MAX_PER_DAY = 3;
const MAX_MESSAGES = 3;

let space = null;
let bookings = null;     // null = en cours de chargement
let bookingsError = "";
let messages = [];
let token = 0;
let loadedAt = 0;   // évite deux chargements de suite (connexion + retour sur l'accueil)

function escapeHtml(text) {
  return String(text == null ? "" : text).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function dayKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function initials(name) {
  return String(name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("") || "?";
}

// ── Bloc dans la page ──
const box = document.createElement("div");
box.className = "home-d";
box.id = "home-d";
box.hidden = true;
box.innerHTML = `
  <h1 class="home-d-hello" id="home-d-hello">Bonjour</h1>
  <div class="home-d-cols">
    <button type="button" class="home-d-card" id="home-d-week" aria-label="Ouvrir les réservations">
      <span class="home-d-card-title">Ma semaine</span>
      <span class="home-d-week" id="home-d-days"></span>
    </button>
    <button type="button" class="home-d-card" id="home-d-msg" aria-label="Ouvrir la messagerie">
      <span class="home-d-card-title">Messages</span>
      <span class="home-d-msgs" id="home-d-msgs"></span>
    </button>
  </div>
  <div class="home-d-quick" id="home-d-quick"></div>`;
$("step-dashboard").insertBefore(box, $("tiles-grid"));

function clickTile(ids) {
  const tile = ids.map(id => document.querySelector(`#tiles-grid .tile[data-id="${id}"]`)).find(Boolean);
  if (tile) tile.click();
}
$("home-d-week").addEventListener("click", () => clickTile(["salles", "mesresa", "resasalle", "resacowork"]));
$("home-d-msg").addEventListener("click", () => clickTile(["messages", "msgteam"]));

// Actions rapides, dans cet ordre de préférence, parmi les cases du compte (les 4 premières présentes).
// Le reste est dans le menu de gauche.
const QUICK = [
  { ids: ["salles", "resasalle", "resacowork"], label: "Réserver", icon: "cal" },
  { ids: ["accueil"], label: "Prévenir d'un visiteur", icon: "bell" },
  { ids: ["incident"], label: "Signaler un incident", icon: "alert" },
  { ids: ["factures", "mesinfos"], label: "Mes factures", icon: "doc" },
  { ids: ["gestion"], label: "Gestion", icon: "key" },
  { ids: ["hipespaces"], label: "Sites", icon: "bld" },
  { ids: ["hiptools"], label: "Outils Hiptown", icon: "tools" },
  { ids: ["messages", "msgteam"], label: "Messages", icon: "msg" },
  { ids: ["infocowork", "info"], label: "Le coworking", icon: "bld" },
  { ids: ["adresses"], label: "Bonnes adresses", icon: "pin" },
];
const MAX_QUICK = 4;
let quickHtml = "";

function renderQuick() {
  const present = id => document.querySelector(`#tiles-grid .tile[data-id="${id}"]`);
  const picked = [];
  QUICK.forEach(q => {
    const id = q.ids.find(present);
    if (id && picked.length < MAX_QUICK) picked.push({ ...q, id });
  });
  const html = picked.map(q => `<button type="button" class="home-d-qa" data-tile="${escapeHtml(q.id)}">`
    + `<span class="home-d-qa-ic">${window.navIcon ? window.navIcon(q.icon) : ""}</span>${escapeHtml(q.label)}</button>`).join("");
  if (html !== quickHtml) { $("home-d-quick").innerHTML = html; quickHtml = html; }
}
$("home-d-quick").addEventListener("click", e => {
  const btn = e.target.closest(".home-d-qa");
  if (btn) clickTile([btn.dataset.tile]);
});
// Cases reconstruites (réglage de la ville arrivé, exceptions du compte) : actions mises à jour
new MutationObserver(renderQuick).observe($("tiles-grid"), { childList: true });

function renderWeek() {
  const el = $("home-d-days");
  if (bookings === null) { el.innerHTML = '<span class="home-d-empty">Chargement…</span>'; return; }
  if (bookingsError) { el.innerHTML = `<span class="home-d-empty">${escapeHtml(bookingsError)}</span>`; return; }
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7);
  let html = "";
  for (let i = 0; i < 5; i++) {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(day);
    const list = bookings.filter(b => b.dateString <= key && (b.endDateString || b.dateString) >= key);
    const label = day.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
    html += `<span class="home-d-day${key === dayKey(today) ? " today" : ""}${key < dayKey(today) ? " past" : ""}">`
      + `<span class="home-d-dow">${escapeHtml(label.charAt(0).toUpperCase() + label.slice(1))} ${day.getDate()}</span>`
      + list.slice(0, MAX_PER_DAY).map(b => `<span class="home-d-meet" style="--c:${escapeHtml(b.color || "#67dfcb")}">`
        + `<b>${escapeHtml(b.startHour)}h</b> ${escapeHtml(b.spaceName || "")}</span>`).join("")
      + (list.length > MAX_PER_DAY ? `<span class="home-d-more">+${list.length - MAX_PER_DAY}</span>` : "")
      + "</span>";
  }
  el.innerHTML = html;
}

function renderMessages() {
  const el = $("home-d-msgs");
  const list = messages.slice(0, MAX_MESSAGES);
  el.innerHTML = list.length
    ? list.map(m => `<span class="home-d-msg${m.unread ? " unread" : ""}">`
        + `<span class="home-d-av">${escapeHtml(initials(m.name))}</span>`
        + `<span class="home-d-msg-txt"><span class="home-d-msg-top"><b>${escapeHtml(m.name)}</b><small>${escapeHtml(m.when)}</small></span>`
        + `<span class="home-d-msg-last">${escapeHtml(m.last)}</span></span></span>`).join("")
    : '<span class="home-d-empty">Aucun message pour le moment. Écrivez à l\'équipe Hiptown depuis la messagerie.</span>';
}

/** Réunions à venir : les siennes pour un client, toutes les salles pour l'équipe. */
async function loadBookings() {
  if (Date.now() - loadedAt < 5000) return;
  loadedAt = Date.now();
  const mine = ++token;
  bookings = null; bookingsError = "";
  renderWeek();
  try {
    if (!auth.currentUser) throw new Error("not signed in");
    const idToken = await auth.currentUser.getIdToken();
    const res = await fetch(PORTAIL.reservationUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // évite une requête préalable (CORS)
      body: JSON.stringify({ action: space === "hiptown" ? "getAllUpcomingBookings" : "getMyUpcomingBookings", idToken })
    }).then(r => r.json());
    if (mine !== token) return;
    if (!res.success || !Array.isArray(res.bookings)) throw new Error(res.message || "error");
    bookings = res.bookings;
  } catch (err) {
    if (mine !== token) return;
    bookings = [];
    bookingsError = "Agenda indisponible pour le moment.";
  }
  renderWeek();
}

const wide = window.matchMedia("(min-width: 900px)");

document.addEventListener("hiptown-dashboard", e => {
  const d = e.detail || {};
  space = d.space;
  const first = (d.contact && d.contact.firstName) || "";
  $("home-d-hello").textContent = first ? "Bonjour " + first : "Bonjour";
  box.hidden = false;
  renderMessages();
  renderQuick();
  // Les réunions ne se chargent que sur grand écran (le bloc est masqué sur téléphone)
  loadedAt = 0;
  if (wide.matches) loadBookings(); else { bookings = null; token++; }
});
document.addEventListener("hiptown-messages", e => {
  messages = Array.isArray(e.detail) ? e.detail : [];
  renderMessages();
});
document.addEventListener("hiptown-signed-out", () => {
  token++; loadedAt = 0; space = null; bookings = null; messages = [];
  box.hidden = true;
});
// Passage du téléphone (ou d'une fenêtre étroite) au grand écran : réunions chargées à ce moment
if (wide.addEventListener) wide.addEventListener("change", () => { if (wide.matches && space && bookings === null) loadBookings(); });
// Retour sur l'accueil : semaine rafraîchie
new MutationObserver(() => {
  if (!$("step-dashboard").hidden && space && wide.matches) loadBookings();
}).observe($("step-dashboard"), { attributes: true, attributeFilter: ["hidden"] });
