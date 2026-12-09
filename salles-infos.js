// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Page « Salle de réunion » : cases qui informent
// ═══════════════════════════════════════════════════════
//  Sous le bandeau citron (pages.js), avant les cases de la page, quelques cases utiles d'un coup d'œil :
//   - « Ma prochaine réunion » : date, heures, salle (clic : Mes réservations) ;
//   - « Crédits restants » (coworkers dont l'entreprise a des crédits) : solde du mois et jauge (clic : Utilisation des crédits) ;
//   - « À venir » : nombre de réunions prévues dans les 7 prochains jours (clic : Mes réservations).
//  Les données viennent de l'outil de réservation (mêmes appels que mes-reservations.js), rechargées
//  à chaque ouverture de la page. En cas d'erreur, les cases restent discrètes.

import { auth } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const section = $("step-salles");
const DAY = 24 * 3600 * 1000;

let space = null;
let token = 0;

function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

async function post(body) {
  const idToken = await auth.currentUser.getIdToken();
  return fetch(PORTAIL.reservationUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" }, // évite une requête préalable (CORS)
    body: JSON.stringify(Object.assign({ idToken, viewAsUid: (window.hiptownPreview && window.hiptownPreview.uid) || undefined }, body))
  }).then(r => r.json());
}

function box() {
  let el = $("salles-infos");
  if (!el) {
    el = document.createElement("div");
    el.id = "salles-infos";
    el.className = "salles-infos";
    const grid = section.querySelector(":scope > .tiles-grid");
    section.insertBefore(el, grid || null);
  }
  return el;
}

function dateParts(b) {
  const [y, m, d] = String(b.dateString || "").split("-").map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return {
    dow: date.toLocaleDateString("fr-FR", { weekday: "short" }),
    day: date.getDate(),
    month: date.toLocaleDateString("fr-FR", { month: "short" })
  };
}

function render(state) {
  const el = box();
  const { bookings, credits, error } = state;
  const upcoming = (bookings || []).filter(b => !b.past).sort((a, b) => a.start - b.start);
  const next = upcoming[0];
  let html = "";

  // Ma prochaine réunion
  if (bookings === null) {
    html += '<div class="si-card si-next si-loading"><span class="si-lab">Ma prochaine réunion</span><span class="si-muted">Chargement…</span></div>';
  } else if (next) {
    const p = dateParts(next);
    html += '<button type="button" class="si-card si-next" data-go="salles-mine">'
      + `<span class="si-date"><small>${escapeHtml(p.dow)}</small><b>${p.day}</b><small>${escapeHtml(p.month)}</small></span>`
      + '<span class="si-next-txt"><span class="si-lab">' + (space === "hiptown" ? "Prochaine réunion" : "Ma prochaine réunion") + "</span>"
      + `<b>${escapeHtml(next.startHour)}h – ${escapeHtml(next.endHour)}h${next.spaceName ? " · " + escapeHtml(next.spaceName) : ""}</b>`
      + (next.title || next.numberOfPeople ? `<span class="si-muted">${escapeHtml(next.title || "")}${next.title && next.numberOfPeople ? " · " : ""}${next.numberOfPeople ? escapeHtml(next.numberOfPeople) + " pers." : ""}</span>` : "")
      + "</span></button>";
  } else {
    html += '<button type="button" class="si-card si-next si-empty" data-go="salles-book">'
      + '<span class="si-next-txt"><span class="si-lab">Ma prochaine réunion</span>'
      + `<b>${error ? "Réservations indisponibles pour le moment" : "Aucune réunion prévue"}</b>`
      + `<span class="si-muted">${error ? "Réessayez un peu plus tard." : "Réservez une salle en quelques secondes."}</span></span></button>`;
  }

  // Crédits restants (coworkers)
  if (credits && credits.success && credits.chargesCredits) {
    const pct = credits.allowance > 0 ? Math.max(0, Math.min(100, Math.round(credits.remaining / credits.allowance * 100))) : 0;
    html += '<button type="button" class="si-card si-credits" data-go="salles-credits">'
      + `<span class="si-lab">Crédits restants${credits.monthLabel ? " · " + escapeHtml(credits.monthLabel) : ""}</span>`
      + `<span class="si-num">${escapeHtml(credits.remaining)} <small>/ ${escapeHtml(credits.allowance)}</small></span>`
      + `<span class="si-bar${pct < 10 ? " si-bar-low" : ""}"><i style="width:${pct}%"></i></span></button>`;
  }

  // À venir dans les 7 jours
  if (bookings && !error) {
    const soon = upcoming.filter(b => b.start - Date.now() < 7 * DAY).length;
    html += '<button type="button" class="si-card si-soon" data-go="salles-mine">'
      + '<span class="si-lab">7 prochains jours</span>'
      + `<span class="si-num">${soon} <small>réunion${soon > 1 ? "s" : ""}</small></span>`
      + `<span class="si-muted">${upcoming.length > soon ? upcoming.length + " à venir en tout" : "Voir toutes les réservations"}</span></button>`;
  }

  el.innerHTML = html;
}

async function load() {
  if (!auth.currentUser || !section) return;
  const mine = ++token;
  const state = { bookings: null, credits: null, error: false };
  render(state);
  const bookingsReq = post({ action: space === "hiptown" ? "getAllUpcomingBookings" : "getMyUpcomingBookings" })
    .then(res => { if (!res.success || !Array.isArray(res.bookings)) throw new Error(res.message || "error"); return res.bookings; });
  const creditsReq = space === "coworking" ? post({ action: "getCoworkingCredits" }).catch(() => null) : Promise.resolve(null);
  try {
    state.bookings = await bookingsReq;
  } catch (err) {
    state.bookings = [];
    state.error = true;
  }
  state.credits = await creditsReq;
  if (mine === token) render(state);
}

if (section) {
  section.addEventListener("click", e => {
    const card = e.target.closest("#salles-infos [data-go]");
    if (!card) return;
    const tile = $(card.dataset.go);
    if (tile && !tile.hidden) tile.click();
    else if ($("salles-mine")) $("salles-mine").click();
  });

  // Chargement à chaque ouverture de la page
  let wasHidden = section.hidden;
  new MutationObserver(() => {
    if (wasHidden && !section.hidden) load();
    wasHidden = section.hidden;
  }).observe(section, { attributes: true, attributeFilter: ["hidden"] });
}

document.addEventListener("hiptown-dashboard", e => { space = e.detail && e.detail.space; });
document.addEventListener("hiptown-signed-out", () => { space = null; token++; const el = $("salles-infos"); if (el) el.innerHTML = ""; });
