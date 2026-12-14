// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Accueil sur ordinateur
// ═══════════════════════════════════════════════════════
//  Au-dessus des cases de l'accueil, sur grand écran seulement (900 px et plus, voir style.css) :
//   - « Bonjour Prénom » ;
//   - « Ma semaine » : les réunions du lundi au vendredi de la semaine en cours
//     (les siennes pour un client, toutes les salles pour l'équipe, comme « Mes réservations »),
//     avec en plus, si la personne l'a relié, son agenda Google (agenda-google.js) et un
//     interrupteur « Réservations Hiptown / Tout mon agenda » ;
//   - « Messages » : les trois dernières discussions (messagerie.js, évènement hiptown-messages).
//  Sur téléphone, ce bloc est masqué et l'accueil ne change pas.

import { auth } from "./firebase-config.js";
import { googleAgendaAvailable, preloadGoogle, getPrefs, setPrefs, hasValidToken, connect, disconnect, listEvents } from "./agenda-google.js";

const $ = id => document.getElementById(id);
const MAX_PER_DAY = 3;
const MAX_MESSAGES = 3;

let space = null;
let bookings = null;     // null = en cours de chargement
let bookingsError = "";
let messages = [];
let token = 0;
let loadedAt = 0;   // évite deux chargements de suite (connexion + retour sur l'accueil)
let gEvents = null;  // rendez-vous Google de la semaine (null = pas relié ou pas encore chargés)
let gState = "";     // "" | "loading" | "expired" (un clic pour renouveler) | "error"
let gToken = 0;

const G_LOGO = '<svg class="home-d-glogo" viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8c-.5 2.7-2 5-4.4 6.6v5.5h7.1c4.1-3.8 6.5-9.5 6.5-16.1z"/><path fill="#34A853" d="M24 46c5.9 0 10.9-2 14.5-5.3l-7.1-5.5c-2 1.3-4.5 2.1-7.4 2.1-5.7 0-10.5-3.8-12.2-9H4.5v5.7C8.1 41.1 15.5 46 24 46z"/><path fill="#FBBC05" d="M11.8 28.3c-.4-1.3-.7-2.8-.7-4.3s.3-3 .7-4.3V14H4.5C3 17 2 20.4 2 24s1 7 2.5 10l7.3-5.7z"/><path fill="#EA4335" d="M24 10.7c3.2 0 6.1 1.1 8.4 3.3l6.3-6.3C34.9 4.1 29.9 2 24 2 15.5 2 8.1 6.9 4.5 14l7.3 5.7c1.7-5.2 6.5-9 12.2-9z"/></svg>';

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
    <div class="home-d-card" id="home-d-week" role="button" tabindex="0" aria-label="Ouvrir les réservations">
      <span class="home-d-card-head">
        <span class="home-d-card-title">Ma semaine</span>
        <span class="home-d-gswitch" id="home-d-gswitch" role="group" aria-label="Affichage de la semaine" hidden>
          <button type="button" data-mode="hiptown">Réservations Hiptown</button>
          <button type="button" data-mode="all">Tout mon agenda</button>
        </span>
      </span>
      <span class="home-d-week" id="home-d-days"></span>
      <span class="home-d-gfoot" id="home-d-gfoot" hidden></span>
    </div>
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
// La carte ouvre les réservations, sauf un clic sur l'interrupteur ou les boutons de l'agenda Google
$("home-d-week").addEventListener("click", e => {
  if (e.target.closest(".home-d-gswitch, .home-d-gfoot")) return;
  clickTile(["salles", "mesresa", "resasalle", "resacowork"]);
});
$("home-d-week").addEventListener("keydown", e => {
  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.click(); }
});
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

function weekStart() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() - (today.getDay() + 6) % 7);
}

function uid() { return auth.currentUser ? auth.currentUser.uid : ""; }

/** Affichage choisi : "all" (Hiptown + Google) seulement si l'agenda Google est relié. */
function showGoogle() {
  const u = uid();
  if (!u || !googleAgendaAvailable()) return false;
  const p = getPrefs(u);
  return p.linked && p.mode !== "hiptown";
}

function renderWeek() {
  renderGoogleBar();
  const el = $("home-d-days");
  const withGoogle = showGoogle() && Array.isArray(gEvents) && gEvents.length > 0;
  if (bookings === null) { el.innerHTML = '<span class="home-d-empty">Chargement…</span>'; return; }
  if (bookingsError && !withGoogle) { el.innerHTML = `<span class="home-d-empty">${escapeHtml(bookingsError)}</span>`; return; }
  const today = new Date();
  const monday = weekStart();
  const google = withGoogle ? gEvents : [];
  let html = "";
  for (let i = 0; i < 5; i++) {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dayKey(day);
    const inDay = b => b.dateString <= key && (b.endDateString || b.dateString) >= key;
    const hip = bookings.filter(inDay);
    const items = hip.map(b => ({
      sortKey: String(b.startHour).padStart(2, "0") + ":00",
      html: `<span class="home-d-meet" style="--c:${escapeHtml(b.color || "#67dfcb")}"><b>${escapeHtml(b.startHour)}h</b> ${escapeHtml(b.spaceName || "")}</span>`
    }));
    google.filter(inDay)
      // Une réservation Hiptown déjà ajoutée à l'agenda Google n'apparaît qu'une fois
      .filter(g => !hip.some(b => Number(b.startHour) === g.hour && b.spaceName && g.title.includes(b.spaceName)))
      .forEach(g => items.push({
        sortKey: g.hour < 0 ? "00:00" : g.sortKey.slice(-5),
        html: `<span class="home-d-meet home-d-meet-g" title="${escapeHtml(g.title)}">${g.time ? `<b>${escapeHtml(g.time)}</b> ` : ""}${escapeHtml(g.title)}</span>`
      }));
    items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    const label = day.toLocaleDateString("fr-FR", { weekday: "short" }).replace(".", "");
    html += `<span class="home-d-day${key === dayKey(today) ? " today" : ""}${key < dayKey(today) ? " past" : ""}">`
      + `<span class="home-d-dow">${escapeHtml(label.charAt(0).toUpperCase() + label.slice(1))} ${day.getDate()}</span>`
      + items.slice(0, MAX_PER_DAY).map(it => it.html).join("")
      + (items.length > MAX_PER_DAY ? `<span class="home-d-more">+${items.length - MAX_PER_DAY}</span>` : "")
      + "</span>";
  }
  el.innerHTML = html;
}

/** Interrupteur et ligne du bas de « Ma semaine » (connexion à l'agenda Google). */
function renderGoogleBar() {
  const sw = $("home-d-gswitch"), foot = $("home-d-gfoot");
  const u = uid();
  if (!u || !googleAgendaAvailable()) { sw.hidden = true; foot.hidden = true; return; }
  const p = getPrefs(u);
  sw.hidden = !p.linked;
  sw.querySelectorAll("button").forEach(b => {
    const on = b.dataset.mode === (p.mode === "hiptown" ? "hiptown" : "all");
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  let html;
  if (!p.linked) {
    html = `<button type="button" class="home-d-gbtn" data-g="connect">${G_LOGO}Connecter mon agenda Google</button>`
      + `<span>pour voir aussi vos autres rendez-vous</span>`;
  } else if (p.mode === "hiptown") {
    html = `<span>${G_LOGO}Agenda Google relié${p.email ? " (" + escapeHtml(p.email) + ")" : ""}, masqué</span>`
      + `<button type="button" class="home-d-glink" data-g="disconnect">Déconnecter</button>`;
  } else {
    const legend = `<span class="home-d-gkey"><i class="home-d-gdot"></i>Réservation Hiptown</span>`
      + `<span class="home-d-gkey"><i class="home-d-gdot g"></i>Agenda Google</span>`;
    const status = gState === "expired"
      ? `<button type="button" class="home-d-gbtn" data-g="refresh">${G_LOGO}Afficher mon agenda Google</button>`
      : gState === "loading" ? `<span>Chargement de l'agenda Google…</span>`
      : gState === "error" ? `<span>Agenda Google indisponible pour le moment.</span>`
      : (p.email ? `<span>${escapeHtml(p.email)}</span>` : "");
    html = legend + status + `<button type="button" class="home-d-glink" data-g="disconnect">Déconnecter</button>`;
  }
  if (foot.innerHTML !== html) foot.innerHTML = html;
  foot.hidden = false;
}

/** Rendez-vous Google de la semaine, si l'agenda est relié et la clé encore valable. */
async function loadGoogle() {
  const u = uid();
  const mine = ++gToken;
  if (!u || !googleAgendaAvailable() || !getPrefs(u).linked) { gEvents = null; gState = ""; renderWeek(); return; }
  preloadGoogle().catch(() => {});  // prêt pour un clic sur « Afficher mon agenda Google »
  if (!hasValidToken(u)) { gEvents = null; gState = "expired"; renderWeek(); return; }
  gState = "loading"; renderWeek();
  const monday = weekStart();
  try {
    const list = await listEvents(u, monday, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 5));
    if (mine !== gToken) return;
    gEvents = list; gState = "";
  } catch (err) {
    if (mine !== gToken) return;
    gEvents = null; gState = err.message === "expired" ? "expired" : "error";
  }
  renderWeek();
}

$("home-d-gswitch").addEventListener("click", e => {
  const b = e.target.closest("button[data-mode]");
  if (!b || !uid()) return;
  setPrefs(uid(), { mode: b.dataset.mode });
  renderWeek();
});
$("home-d-gfoot").addEventListener("click", async e => {
  const b = e.target.closest("button[data-g]");
  const u = uid();
  if (!b || !u) return;
  if (b.dataset.g === "disconnect") { disconnect(u); gEvents = null; gState = ""; renderWeek(); return; }
  try {
    await connect(u, b.dataset.g === "connect");
    if (b.dataset.g === "connect") setPrefs(u, { mode: "all" });
  } catch (err) {
    // Fenêtre fermée ou accès refusé : rien ne change
    renderWeek();
    return;
  }
  loadGoogle();
});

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
  loadGoogle();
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
  if (googleAgendaAvailable()) preloadGoogle().catch(() => {});
});
document.addEventListener("hiptown-messages", e => {
  messages = Array.isArray(e.detail) ? e.detail : [];
  renderMessages();
});
document.addEventListener("hiptown-signed-out", () => {
  token++; gToken++; loadedAt = 0; space = null; bookings = null; messages = []; gEvents = null; gState = "";
  box.hidden = true;
});
// Passage du téléphone (ou d'une fenêtre étroite) au grand écran : réunions chargées à ce moment
if (wide.addEventListener) wide.addEventListener("change", () => { if (wide.matches && space && bookings === null) loadBookings(); });
// Retour sur l'accueil : semaine rafraîchie
new MutationObserver(() => {
  if (!$("step-dashboard").hidden && space && wide.matches) loadBookings();
}).observe($("step-dashboard"), { attributes: true, attributeFilter: ["hidden"] });
