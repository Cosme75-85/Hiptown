// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Agenda Google sur l'accueil (ordinateur)
// ═══════════════════════════════════════════════════════
//  Chaque personne peut relier son propre agenda Google à la carte « Ma semaine »
//  (accueil-ordi.js), en lecture seule.
//
//  Comment ça marche :
//   - le bouton « Connecter mon agenda Google » ouvre la fenêtre Google habituelle
//     (Google Identity Services) : la personne choisit son compte et accepte la lecture ;
//   - Google rend une clé d'accès valable une heure. Le navigateur s'en sert pour lire
//     directement les rendez-vous de la semaine (API Google Agenda) ;
//   - rien ne passe par Apps Script ni par Firebase : la clé reste dans l'onglet
//     (sessionStorage) et disparaît à sa fermeture. Sur l'appareil, on garde seulement
//     « agenda relié », l'adresse du compte (pour le reproposer) et l'affichage choisi ;
//   - « Déconnecter » retire l'autorisation chez Google.
//
//  Réglage : PORTAIL.googleClientId (config.js). Vide = bouton masqué.

const SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly";
const GIS_URL = "https://accounts.google.com/gsi/client";
const API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";

export function googleAgendaAvailable() {
  return !!(typeof PORTAIL !== "undefined" && PORTAIL.googleClientId);
}

// ── Script Google, chargé une fois, seulement si la fonction est réglée ──
let gisPromise = null;
export function preloadGoogle() {
  if (!googleAgendaAvailable()) return Promise.resolve(false);
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve(true);
  if (!gisPromise) {
    gisPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = GIS_URL; s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => { gisPromise = null; reject(new Error("gis")); };
      document.head.appendChild(s);
    });
  }
  return gisPromise;
}

// ── Mémoire sur l'appareil (par compte du portail) ──
const prefKey = uid => "hiptown_agenda_google_" + uid;
const tokKey  = uid => "hiptown_agenda_google_cle_" + uid;

export function getPrefs(uid) {
  try { return Object.assign({ linked: false, mode: "all", email: "" }, JSON.parse(localStorage.getItem(prefKey(uid)) || "{}")); }
  catch (e) { return { linked: false, mode: "all", email: "" }; }
}
export function setPrefs(uid, patch) {
  const p = Object.assign(getPrefs(uid), patch);
  try { localStorage.setItem(prefKey(uid), JSON.stringify(p)); } catch (e) { /* stockage indisponible */ }
  return p;
}

function getToken(uid) {
  try {
    const t = JSON.parse(sessionStorage.getItem(tokKey(uid)) || "null");
    return t && t.exp > Date.now() + 30000 ? t.value : "";
  } catch (e) { return ""; }
}
function setToken(uid, value, seconds) {
  try {
    if (value) sessionStorage.setItem(tokKey(uid), JSON.stringify({ value, exp: Date.now() + (seconds || 3600) * 1000 }));
    else sessionStorage.removeItem(tokKey(uid));
  } catch (e) { /* stockage indisponible */ }
}

/** Clé d'accès encore valable dans cet onglet ? (sinon il faut un clic pour la renouveler) */
export function hasValidToken(uid) { return !!getToken(uid); }

/**
 * Ouvre la fenêtre Google. À appeler directement depuis un clic, sinon le navigateur
 * bloque la fenêtre. firstTime = true : Google affiche l'écran d'autorisation.
 */
export async function connect(uid, firstTime) {
  await preloadGoogle();
  const prefs = getPrefs(uid);
  const value = await new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: PORTAIL.googleClientId,
      scope: SCOPE,
      prompt: firstTime ? "consent" : "",
      login_hint: prefs.email || undefined,
      callback: r => {
        if (r && r.access_token && google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) {
          setToken(uid, r.access_token, Number(r.expires_in) || 3600);
          resolve(r.access_token);
        } else reject(new Error((r && r.error) || "refused"));
      },
      error_callback: e => reject(new Error((e && e.type) || "closed")),
    });
    client.requestAccessToken();
  });
  setPrefs(uid, { linked: true });
  return value;
}

export function disconnect(uid) {
  const value = getToken(uid);
  setToken(uid, "");
  setPrefs(uid, { linked: false, email: "" });
  try { if (value && window.google && google.accounts) google.accounts.oauth2.revoke(value, () => {}); } catch (e) { /* déjà retiré */ }
}

function dayKey(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

/**
 * Rendez-vous de l'agenda principal entre deux dates.
 * Rend [{ dateString, endDateString, time, title, sortKey }] ; lève "expired" si la clé n'est plus bonne.
 */
export async function listEvents(uid, from, to) {
  const value = getToken(uid);
  if (!value) throw new Error("expired");
  const q = new URLSearchParams({
    timeMin: from.toISOString(), timeMax: to.toISOString(),
    singleEvents: "true", orderBy: "startTime", maxResults: "100",
    fields: "summary,items(status,summary,start,end,attendees(self,responseStatus),eventType)",
  });
  const res = await fetch(API + "?" + q, { headers: { Authorization: "Bearer " + value } });
  if (res.status === 401 || res.status === 403) { setToken(uid, ""); throw new Error("expired"); }
  if (!res.ok) throw new Error("http " + res.status);
  const data = await res.json();
  // Pour l'agenda principal, « summary » est l'adresse du compte : gardée pour le reproposer
  if (data.summary && data.summary.includes("@")) setPrefs(uid, { email: data.summary });
  return (data.items || [])
    .filter(e => e.status !== "cancelled" && e.eventType !== "workingLocation" && e.eventType !== "outOfOffice"
      && !(e.attendees || []).some(a => a.self && a.responseStatus === "declined"))
    .map(e => {
      if (e.start && e.start.date) {
        // Journée entière : la date de fin donnée par Google est le lendemain du dernier jour
        const [y, m, d] = e.end.date.split("-").map(Number);
        const last = dayKey(new Date(y, m - 1, d - 1));
        return { dateString: e.start.date, endDateString: last > e.start.date ? last : "", time: "", hour: -1,
                 title: e.summary || "(Sans titre)", sortKey: e.start.date + " 00:00" };
      }
      const s = new Date(e.start.dateTime);
      const h = s.getHours(), min = s.getMinutes();
      return { dateString: dayKey(s), endDateString: "", time: h + "h" + (min ? String(min).padStart(2, "0") : ""), hour: h,
               title: e.summary || "(Sans titre)", sortKey: dayKey(s) + " " + String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0") };
    });
}
