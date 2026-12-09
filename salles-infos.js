// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Page « Salle de réunion » : cases qui informent
// ═══════════════════════════════════════════════════════
//  En haut de la page, l'essentiel d'un coup d'œil (style.css, « .salles-infos ») :
//   - un gros bouton citron « Réserver une salle » (il fait ce que fait la case #salles-book) ;
//   - « Ma prochaine réunion » : date, heures, salle (clic : Mes réservations) ;
//   - « Crédits restants » (coworkers dont l'entreprise a des crédits) : solde du mois et jauge (clic : Utilisation des crédits) ;
//   - « Cette semaine » : réunions du lundi au vendredi, un trait par jour (clic : Mes réservations).
//  Les autres cases de la page restent dessous, en plus petit.
//  Les données viennent de l'outil de réservation (mêmes appels que mes-reservations.js),
//  rechargées à chaque ouverture de la page. En cas d'erreur, la case le dit simplement.

import { auth } from "./firebase-config.js";

const $ = id => document.getElementById(id);
const section = $("step-salles");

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

/** Phrase sous le titre et emplacement des cases, créés une seule fois. */
function box() {
  let el = $("salles-infos");
  if (!el) {
    const title = section.querySelector(":scope > .step-title");
    const sub = document.createElement("p");
    sub.className = "salles-sub";
    sub.textContent = "Réservez en quelques secondes, confirmation immédiate par email.";
    el = document.createElement("div");
    el.id = "salles-infos";
    el.className = "salles-infos";
    if (title) {
      // Titre seul, sans émoji, comme « Bonjour » sur l'accueil
      const t = title.firstChild;
      if (t && t.nodeType === 3) t.nodeValue = t.nodeValue.replace(/^\s*(?:\p{Extended_Pictographic}|\uFE0F|\u200D)+\s*/u, "");
      title.after(sub, el);
    } else section.prepend(sub, el);
    section.classList.add("salles-e");
  }
  return el;
}

function localDate(dateString) {
  const [y, m, d] = String(dateString || "").split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

/** Lundi à vendredi de la semaine en cours (le week-end : la semaine qui vient). */
function weekDays() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7; // 0 = lundi
  const monday = new Date(today); monday.setDate(today.getDate() - dow + (dow > 4 ? 7 : 0));
  return [0, 1, 2, 3, 4].map(i => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
}

function bookCard() {
  const tile = $("salles-book");
  const label = (tile && tile.querySelector(".tile-title") || {}).textContent || "Réserver une salle";
  return '<button type="button" class="si-card si-book" data-go="salles-book">'
    + '<span class="si-plus" aria-hidden="true">+</span>'
    + `<span class="si-book-txt"><b>${escapeHtml(label)}</b><small>Choisissez une salle et un créneau libre</small></span></button>`;
}

function render(state) {
  const el = box();
  const { bookings, credits, error } = state;
  const upcoming = (bookings || []).filter(b => !b.past).sort((a, b) => a.start - b.start);
  const next = upcoming[0];
  const label = space === "hiptown" ? "Prochaine réunion" : "Ma prochaine réunion";
  let html = bookCard();

  // Ma prochaine réunion
  if (bookings === null) {
    html += `<div class="si-card si-next"><span class="si-next-txt"><span class="si-lab">${label}</span><span class="si-muted">Chargement…</span></span></div>`;
  } else if (next) {
    const d = localDate(next.dateString);
    html += '<button type="button" class="si-card si-next" data-go="salles-mine">'
      + `<span class="si-date"><small>${escapeHtml(d.toLocaleDateString("fr-FR", { weekday: "short" }))}</small><b>${d.getDate()}</b><small>${escapeHtml(d.toLocaleDateString("fr-FR", { month: "short" }))}</small></span>`
      + `<span class="si-next-txt"><span class="si-lab">${label}</span>`
      + `<b>${escapeHtml(next.startHour)}h – ${escapeHtml(next.endHour)}h${next.spaceName ? " · " + escapeHtml(next.spaceName) : ""}</b>`
      + (next.title || next.numberOfPeople
        ? `<span class="si-muted">${escapeHtml(next.title || "")}${next.title && next.numberOfPeople ? " · " : ""}${next.numberOfPeople ? escapeHtml(next.numberOfPeople) + " pers." : ""}</span>`
        : "")
      + "</span></button>";
  } else {
    html += '<div class="si-card si-next"><span class="si-next-txt">'
      + `<span class="si-lab">${label}</span>`
      + `<b>${error ? "Réservations indisponibles pour le moment" : "Aucune réunion prévue"}</b>`
      + `<span class="si-muted">${error ? "Réessayez un peu plus tard." : "Réservez une salle avec le bouton citron."}</span></span></div>`;
  }

  // Crédits restants (coworkers)
  if (credits && credits.success && credits.chargesCredits) {
    const pct = credits.allowance > 0 ? Math.max(0, Math.min(100, Math.round(credits.remaining / credits.allowance * 100))) : 0;
    html += '<button type="button" class="si-card si-credits" data-go="salles-credits">'
      + `<span class="si-lab">Crédits restants${credits.monthLabel ? " · " + escapeHtml(credits.monthLabel) : ""}</span>`
      + `<span class="si-num">${escapeHtml(credits.remaining)} <small>/ ${escapeHtml(credits.allowance)}</small></span>`
      + `<span class="si-bar${pct < 10 ? " si-bar-low" : ""}"><i style="width:${pct}%"></i></span></button>`;
  }

  // Cette semaine : un trait par jour, turquoise les jours avec une réunion
  if (bookings && !error) {
    const days = weekDays();
    const keys = days.map(d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"));
    const counts = keys.map(k => bookings.filter(b => b.dateString === k).length);
    const total = counts.reduce((a, b) => a + b, 0);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    html += '<button type="button" class="si-card si-week" data-go="salles-mine">'
      + `<span class="si-lab">${space === "coworking" ? "Entreprise · cette semaine" : "Cette semaine"}</span>`
      + `<span class="si-num">${total} <small>réunion${total > 1 ? "s" : ""}</small></span>`
      + '<span class="si-days">' + days.map((d, i) =>
        `<span class="si-day${counts[i] ? " on" : ""}${d.getTime() === today.getTime() ? " today" : ""}" title="${escapeHtml(d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" }))} : ${counts[i]} réunion(s)">`
        + `<i></i><small>${escapeHtml(d.toLocaleDateString("fr-FR", { weekday: "narrow" }))}</small></span>`).join("")
      + "</span></button>";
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
    if (tile) tile.click();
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
