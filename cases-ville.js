// ═══════════════════════════════════════════════════════
//  CASES DE L'ACCUEIL PAR VILLE — choisies par l'admin de chaque ville
// ═══════════════════════════════════════════════════════
//  Firestore : cityTiles/{ville} = { city, coworking: [ids], salle: [ids], hiptown: [ids], updatedAt }
//  Chaque liste donne les cases (et leur ordre de départ) des comptes de la ville :
//  clients coworking, clients salle de réunion et équipe Hiptown.
//  Tant qu'une ville n'a pas de document, ses comptes gardent les cases par défaut (app.js).
//  Les exceptions d'un compte (extraTiles / hiddenTiles de sa fiche) s'appliquent par-dessus,
//  et la case Gestion reste toujours affichée pour l'équipe.
//  Lecture publique ; écriture : l'admin général pour toutes les villes, l'admin de ville
//  pour la sienne (firestore.rules), pas l'équipe de site ni le mode aperçu.

import { db } from "./firebase-config.js";
import {
  collection, getDocs, doc, setDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const SPACES = [
  { id: "coworking", label: "Clients coworking" },
  { id: "salle",     label: "Clients salle de réunion" },
  { id: "hiptown",   label: "Équipe Hiptown" },
];
const ALWAYS = "gestion";   // jamais retirée à l'équipe (sinon plus d'accès à la gestion)

const byCity = {};          // ville → document cityTiles
let ctx = null;             // { cities: villes que le compte peut régler }
let shownCity = null;

const $ = id => document.getElementById(id);

function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text == null ? "" : String(text);
  return d.innerHTML;
}

function cityName(id) {
  return PORTAIL.cities?.[id]?.name || id;
}

/** Cases d'un type de compte dans une ville, ou null s'il n'y a pas de réglage (cases par défaut). */
window.cityTilesFor = function (city, space) {
  const data = city && byCity[city];
  return data && Array.isArray(data[space]) ? data[space].slice() : null;
};

async function loadCityTiles() {
  try {
    const snap = await getDocs(collection(db, "cityTiles"));
    snap.forEach(d => { byCity[d.id] = d.data(); });
    if (!snap.empty && window.rebuildTiles) window.rebuildTiles();
  } catch (err) {
    console.error("Cases des villes non chargées (cases par défaut utilisées)", err);
  }
}
loadCityTiles();

// ── Page Gestion > Cases de l'accueil ─────────────────────

function catalog() {
  return (window.tileCatalog ? window.tileCatalog() : []).filter(t => t.id !== ALWAYS);
}

function currentLists(city) {
  const out = {};
  SPACES.forEach(s => { out[s.id] = window.cityTilesFor(city, s.id) || (window.defaultTiles ? window.defaultTiles(s.id) : []); });
  return out;
}

function render() {
  const cities = ctx ? ctx.cities : [];
  if (!cities.includes(shownCity)) shownCity = cities[0] || null;
  const select = $("cases-city");
  select.innerHTML = cities.map(c => `<option value="${escapeHtml(c)}" ${c === shownCity ? "selected" : ""}>${escapeHtml(cityName(c))}</option>`).join("");
  $("cases-city-row").hidden = cities.length < 2;
  $("cases-msg").textContent = "";
  if (!shownCity) { $("cases-table").innerHTML = ""; return; }

  $("cases-state").textContent = byCity[shownCity]
    ? `Réglage enregistré pour ${cityName(shownCity)}.`
    : `${cityName(shownCity)} utilise les cases par défaut.`;
  const lists = currentLists(shownCity);
  const head = `<tr><th>Case</th>${SPACES.map(s => `<th>${escapeHtml(s.label)}</th>`).join("")}</tr>`;
  const rows = catalog().map(t => `<tr><td><b>${escapeHtml(t.title.replace(/^⭐\s*/, ""))}</b><small>${escapeHtml(t.desc)}</small></td>` +
    SPACES.map(s => `<td><label class="cases-toggle"><input type="checkbox" data-space="${s.id}" data-tile="${escapeHtml(t.id)}"` +
      `${lists[s.id].includes(t.id) ? " checked" : ""} aria-label="${escapeHtml(t.title + " — " + s.label)}"><span></span></label></td>`).join("") +
    `</tr>`).join("");
  const always = `<tr class="cases-always"><td><b>Gestion</b><small>Toujours affichée pour l'équipe</small></td><td>—</td><td>—</td>` +
    `<td><label class="cases-toggle"><input type="checkbox" checked disabled aria-label="Gestion — toujours affichée"><span></span></label></td></tr>`;
  $("cases-table").innerHTML = head + rows + always;
}

/** Garde l'ordre actuel des cases cochées, puis ajoute les nouvelles à la fin. */
function listFor(space, city) {
  const checked = Array.from(document.querySelectorAll(`#cases-table input[data-space="${space}"]:checked`)).map(i => i.dataset.tile);
  const base = currentLists(city)[space].filter(id => checked.includes(id));
  checked.forEach(id => { if (!base.includes(id)) base.push(id); });
  if (space === "hiptown" && !base.includes(ALWAYS)) base.push(ALWAYS);
  return base;
}

async function save() {
  const city = shownCity;
  if (!ctx || !city) return;
  const data = { city, updatedAt: serverTimestamp() };
  SPACES.forEach(s => { data[s.id] = listFor(s.id, city); });
  $("cases-save").disabled = true;
  try {
    await setDoc(doc(db, "cityTiles", city), data);
    byCity[city] = data;
    if (window.rebuildTiles) window.rebuildTiles();
    render();
    $("cases-msg").textContent = "Cases enregistrées ✓ Elles s'affichent à la prochaine ouverture du portail.";
  } catch (err) {
    console.error("Cases non enregistrées", err);
    $("cases-msg").textContent = "Enregistrement impossible. Réessayez.";
  } finally {
    $("cases-save").disabled = false;
  }
}

async function reset() {
  const city = shownCity;
  if (!ctx || !city) return;
  if (!byCity[city]) { render(); $("cases-msg").textContent = "Cette ville utilise déjà les cases par défaut."; return; }
  $("cases-reset").disabled = true;
  try {
    await deleteDoc(doc(db, "cityTiles", city));
    delete byCity[city];
    if (window.rebuildTiles) window.rebuildTiles();
    render();
    $("cases-msg").textContent = "Cases par défaut remises ✓";
  } catch (err) {
    console.error("Cases non remises par défaut", err);
    $("cases-msg").textContent = "Impossible de remettre les cases par défaut. Réessayez.";
  } finally {
    $("cases-reset").disabled = false;
  }
}

// ── Contexte du compte connecté ───────────────────────────

document.addEventListener("hiptown-dashboard", e => {
  const { space, scope, preview } = e.detail;
  // Admin général : toutes les villes ; admin de ville : la sienne ; équipe de site, client ou aperçu : rien
  ctx = space !== "hiptown" || preview || (scope && scope.siteIds)
    ? null
    : { cities: scope ? [scope.city] : Object.keys(PORTAIL.cities || {}) };
  const card = $("open-gestion-cases");
  if (card) card.hidden = !ctx;
});
document.addEventListener("hiptown-signed-out", () => {
  ctx = null;
  const card = $("open-gestion-cases");
  if (card) card.hidden = true;
});

$("open-gestion-cases")?.addEventListener("click", e => {
  e.preventDefault();
  if (!ctx) return;
  window.hideAllAuth();
  $("step-gestion-cases").hidden = false;
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
});
$("back-from-gestion-cases")?.addEventListener("click", () => {
  window.hideAllAuth();
  $("step-gestion").hidden = false;
});
$("cases-city")?.addEventListener("change", e => { shownCity = e.target.value; render(); });
$("cases-save")?.addEventListener("click", save);
$("cases-reset")?.addEventListener("click", reset);
