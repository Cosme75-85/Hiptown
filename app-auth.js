// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Routage authentification (v1)
//  À charger en <script type="module" src="app-auth.js"></script>
//  APRÈS config.js et app.js dans index.html
// ═══════════════════════════════════════════════════════

import { signUp, logIn, logOut, resetPassword, watchAuthState, updateMyProfile, changeMyPassword,
  sendVerificationEmail, activateMeetingRoomAccount, getUserProfile } from "./auth.js";
import { attachPasswordRules, passwordProblem } from "./password-rules.js";
import { initProfilePage, isSafePhoto, initialsOf, displayNameOf, fullNameOf } from "./profile.js";
import { initSettingsPage, applyUserSettings } from "./parametres.js";
import { initAccueilFiche, ensureAccueilCard, listAccueilCards, isSafeLogo, resizeLogo, isAccueilCardShown } from "./accueil-fiche.js";
import { renderAccueilPanel } from "./accueil-gestion.js";
import {
  listPendingUsers, listAllUsers, approveUser, rejectUser,
  updateUser, deleteUserDoc, adminCreateAccount, listCompanies, getCompany,
  listUnseenBreakfastOrders, markBreakfastOrderSeen, createCompany, updateCompany
} from "./admin.js";
import { renderDiscountsPanel } from "./reductions.js";
import { renderRoomsPanel } from "./salles.js";
import { renderServicesPanel } from "./services.js";
import { renderManualQuotePanel } from "./devis.js";
import { renderStatsPanel } from "./statistiques.js";

const stepAuth    = document.getElementById("step-auth");
const stepPending = document.getElementById("step-pending");
const stepAdmin   = document.getElementById("step-admin");
const stepProfile = document.getElementById("step-profile");
const stepGestion   = document.getElementById("step-gestion");
const stepCompanies = document.getElementById("step-companies");
const stepReductions = document.getElementById("step-reductions");
const stepGestionSalles = document.getElementById("step-gestion-salles");
const stepGestionServices = document.getElementById("step-gestion-services");
const stepGestionDevis = document.getElementById("step-gestion-devis");
const stepGestionStats = document.getElementById("step-gestion-stats");
const stepGestionAccueil = document.getElementById("step-gestion-accueil");
const stepGestionApercu = document.getElementById("step-gestion-apercu");
const stepSettings = document.getElementById("step-settings");
const stepCommunications = document.getElementById("step-communications");
const authError   = document.getElementById("auth-error");


// ── Utilitaire : masquer toutes les sections, y compris les nouvelles ──
// Remplace la fonction hideAll() existante dans app.js : appelle-la puis
// masque en plus les sections de connexion et de gestion.
function hideAllAuth() {
  if (window.hideAll) window.hideAll();
  [stepAuth, stepPending, stepAdmin, stepProfile, stepGestion, stepCompanies, stepReductions, stepGestionSalles, stepGestionServices, stepGestionDevis, stepGestionStats, stepGestionAccueil, stepGestionApercu, stepSettings, stepCommunications, document.getElementById("step-site")].forEach(s => { if (s) s.hidden = true; });
}
window.hideAllAuth = hideAllAuth;

// ── Écran de connexion / inscription ──
// La connexion ne demande que l'e-mail et le mot de passe : l'espace affiché
// (équipe, coworking, salle) dépend uniquement du rôle du compte (voir watchAuthState).
// Le type de compte ne se choisit qu'à l'inscription (cartes de l'étape « step-choice »).
// « coworking » = Client Hiptown (tous les sites, bureau opéré ou coworking) ; nom interne inchangé
const SIGNUP_ROLE_LABELS = { salle: "Réserver une salle de réunion", coworking: "Client Hiptown" };

function showAuthStep(tab) {
  hideAllAuth();
  stepAuth.hidden = false;
  switchAuthTab(tab);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showChoiceStep() {
  hideAllAuth();
  document.getElementById("step-choice").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.openLoginScreen = function () { showAuthStep("login"); };
window.openSignupChoice = showChoiceStep;

// role : "salle" ou "coworking" (les comptes de l'équipe sont créés par un admin)
window.openSignupScreen = function (role) {
  const signupRole = role === "coworking" ? "coworking" : "salle";
  document.querySelectorAll('input[name="signup-role"]').forEach(r => {
    r.checked = (r.value === signupRole);
  });
  document.getElementById("signup-role-label").textContent = SIGNUP_ROLE_LABELS[signupRole];
  const activationNote = document.getElementById("signup-activation-note");
  if (activationNote) activationNote.textContent = signupRole === "salle"
    ? "Vous recevrez un e-mail pour vérifier votre adresse : votre compte sera activé dès que vous aurez cliqué sur le lien."
    : "Votre compte sera activé après validation par l'équipe Hiptown.";
  // Salle de réunion : toujours au site des salles (config.js), sans étape « choix du site »
  const meetingSite = signupRole === "salle" ? PORTAIL.meetingRoomSite : null;
  document.getElementById("signup-change-site").hidden = !!meetingSite;
  if (meetingSite && window.pickSignupSite) { window.pickSignupSite(meetingSite); return; }
  showSiteStep();
};

/** Vrai quand l'inscription en cours est pour une salle de réunion (site imposé). */
function isMeetingRoomSignup() {
  return document.querySelector('input[name="signup-role"]:checked')?.value === "salle" && !!PORTAIL.meetingRoomSite;
}

// Étape « Dans quel site Hiptown êtes-vous ? » : après le type de compte, avant le formulaire
function showSiteStep() {
  hideAllAuth();
  document.getElementById("step-site").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function switchAuthTab(tab) {
  stepAuth.dataset.tab = tab;
  document.getElementById("auth-title").textContent = tab === "signup" ? "Inscription" : "Connexion";
  document.getElementById("back-from-auth").textContent = tab !== "signup" ? "Accueil" : isMeetingRoomSignup() ? "Type de compte" : "Choix du site";
  document.getElementById("login-form").hidden  = tab !== "login";
  document.getElementById("signup-form").hidden = tab !== "signup";
  authError.hidden = true;
}

document.getElementById("auth-to-signup")?.addEventListener("click", showChoiceStep);
document.getElementById("signup-change-role")?.addEventListener("click", showChoiceStep);
document.getElementById("signup-change-site")?.addEventListener("click", showSiteStep);
document.getElementById("back-from-site")?.addEventListener("click", showChoiceStep);
document.getElementById("auth-to-login")?.addEventListener("click", () => switchAuthTab("login"));

// Retour : depuis l'inscription on revient au choix du site, sinon à l'accueil
document.getElementById("back-from-auth")?.addEventListener("click", () => {
  if (stepAuth.dataset.tab === "signup") { isMeetingRoomSignup() ? showChoiceStep() : showSiteStep(); return; }
  hideAllAuth();
  document.getElementById("step-welcome").hidden = false;
});

// ── Soumission connexion ──
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.hidden = true;
  const email    = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  try {
    await logIn(email, password);
    // Le routage se fait automatiquement via watchAuthState ci-dessous
  } catch (err) {
    showAuthError(friendlyError(err));
  }
});

document.getElementById("forgot-password").addEventListener("click", async () => {
  const email = document.getElementById("login-email").value.trim();
  if (!email) { showAuthError("Entrez votre email d'abord."); return; }
  try {
    await resetPassword(email);
    showAuthError("Email de réinitialisation envoyé.");
  } catch (err) {
    showAuthError(friendlyError(err));
  }
});

attachPasswordRules(document.getElementById("signup-password"), document.getElementById("signup-password-rules"));
attachPasswordRules(document.getElementById("new-admin-password"), document.getElementById("new-admin-password-rules"));

// ── Soumission inscription ──
document.getElementById("signup-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  authError.hidden = true;
  const email     = document.getElementById("signup-email").value.trim();
  const password  = document.getElementById("signup-password").value;
  const company   = document.getElementById("signup-company").value.trim();
  const firstName = document.getElementById("signup-firstname").value.trim();
  const lastName  = document.getElementById("signup-lastname").value.trim();
  const birthDate = document.getElementById("signup-birthdate").value;
  const role      = document.querySelector('input[name="signup-role"]:checked').value;
  const city      = document.getElementById("signup-city")?.value || PORTAIL.defaultSite;
  const siteId    = document.getElementById("signup-site")?.value || "";
  const hasSites  = Object.keys(PORTAIL.cities?.[city]?.sites || {}).length > 0;
  if (hasSites && !siteId) { showAuthError("Choisissez votre site Hiptown."); return; }
  const weak = passwordProblem(password);
  if (weak) { showAuthError(weak); return; }
  try {
    const { user, verificationFailed } = await signUp(email, password, role, company, firstName, lastName, birthDate,
      { site: city, siteId: siteId || null });
    // La connexion a pu être routée avant que la fiche soit écrite : on relance
    // le routage avec la fiche, pour afficher le bon écran « en attente ».
    await routeSession(user, await getUserProfile(user.uid));
    // Le client ne doit pas attendre un e-mail qui n'est jamais parti
    if (verificationFailed) showVerifyMessage(verifyErrorText(verificationFailed, "L'e-mail de vérification n'a pas pu partir. Cliquez sur « Renvoyer l'e-mail »."), false);
  } catch (err) {
    showAuthError(friendlyError(err));
  }
});

function showAuthError(msg) {
  authError.textContent = msg;
  authError.hidden = false;
}

function friendlyError(err) {
  const code = err.code || "";
  if (!code && err.message) return err.message; // erreurs écrites par nous (ex. entreprise manquante)
  if (code.includes("email-already-in-use")) return "Un compte existe déjà avec cet email.";
  if (code.includes("wrong-password") || code.includes("invalid-credential")) return "Email ou mot de passe incorrect.";
  if (code.includes("user-not-found")) return "Aucun compte avec cet email.";
  if (code.includes("weak-password")) return "Mot de passe trop faible.";
  return "Une erreur est survenue. Réessayez.";
}

document.getElementById("pending-logout")?.addEventListener("click", async () => {
  await logOut();
  hideAllAuth();
  const stepWelcome = document.getElementById("step-welcome");
  if (stepWelcome) stepWelcome.hidden = false;
});

// ── Écran « en attente » : validation par l'équipe, ou vérification de l'e-mail (salle de réunion) ──
let pendingUser = null; // compte « salle de réunion » qui attend la vérification de son e-mail

function showPendingStep(user, profile) {
  hideAllAuth();
  stepPending.hidden = false;
  const verify = !!profile && profile.requestedRole === "salle";
  pendingUser = verify ? user : null;
  document.getElementById("pending-team").hidden = verify;
  document.getElementById("pending-verify").hidden = !verify;
  if (verify) document.getElementById("pending-verify-email").textContent = user.email || "";
}

/** Message clair selon l'erreur Firebase, avec son code entre parenthèses (pour le diagnostic). */
function verifyErrorText(code, fallback) {
  if (code.includes("too-many-requests")) return "Trop d'e-mails envoyés à la suite : attendez quelques minutes, puis cliquez sur « Renvoyer l'e-mail ». (" + code + ")";
  return fallback + " (erreur : " + code + ")";
}

function showVerifyMessage(text, ok) {
  const el = document.getElementById("pending-verify-message");
  if (!el) return;
  el.textContent = text;
  el.style.color = ok ? "#166534" : "#c2410c";
  el.hidden = !text;
}

/** Revérifie l'e-mail ; si c'est bon, le compte est validé et on ouvre l'espace salle de réunion. */
async function checkVerification(fromButton) {
  const user = pendingUser;
  if (!user || stepPending.hidden) return;
  try {
    if (await activateMeetingRoomAccount()) {
      if (pendingUser !== user) return;
      pendingUser = null;
      showVerifyMessage("", true);
      await routeSession(user, await getUserProfile(user.uid)); // ouvre l'espace salle de réunion
      return;
    }
    if (fromButton) showVerifyMessage("Votre adresse n'est pas encore vérifiée. Cliquez sur le lien reçu par e-mail, puis réessayez.", false);
  } catch (err) {
    console.error("Vérification de l'e-mail", err);
    if (fromButton) showVerifyMessage("Une erreur est survenue. Réessayez dans un instant.", false);
  }
}

document.getElementById("pending-verify-check")?.addEventListener("click", () => checkVerification(true));
document.getElementById("pending-verify-resend")?.addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    await sendVerificationEmail();
    showVerifyMessage("C'est envoyé ! Regardez votre boîte mail (et les courriers indésirables).", true);
  } catch (err) {
    console.error("Renvoi de l'e-mail de vérification", err);
    showVerifyMessage(verifyErrorText(String(err.code || err.message || "inconnue"), "L'e-mail n'a pas pu être envoyé. Réessayez dans un instant."), false);
  }
  setTimeout(() => { btn.disabled = false; }, 30000);
});
// Le client revient sur l'onglet après avoir cliqué sur le lien : on revérifie tout seul
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkVerification(false); });
window.addEventListener("focus", () => checkVerification(false));

// ── Routage automatique selon l'état de connexion ──
watchAuthState(routeSession);

async function routeSession(user, profile) {
  if (!user) {
    clearPreview(); session = null; applyUserSettings(null);
    // Personne de connecté (reste sur l'écran de choix / auth) : un visiteur venu réserver
    // depuis la page publique des salles est envoyé à l'inscription (resa-salle.js)
    window.hiptownSignedOut = true;
    document.dispatchEvent(new CustomEvent("hiptown-signed-out"));
    return;
  }
  window.hiptownSignedOut = false;

  if (profile && profile.status === "pending" && profile.requestedRole === "salle") {
    // Salle de réunion : validation automatique dès que l'e-mail est vérifié
    const activated = await activateMeetingRoomAccount().catch(err => {
      console.error("Validation automatique impossible", err);
      return false;
    });
    if (activated) {
      profile = await getUserProfile(user.uid);
    } else {
      showPendingStep(user, profile);
      return;
    }
  }

  if (!profile || profile.status === "pending") {
    showPendingStep(user, profile);
    return;
  }

  if (profile.status === "rejected") {
    await logOut();
    showAuthError("Votre demande d'accès a été refusée. Contactez l'équipe Hiptown.");
    return;
  }

  // status === "approved"
  clearPreview(); // nouvelle connexion : on repart toujours de son propre compte
  const space = profile.role === "admin" ? "hiptown" : profile.role;
  if (!SPACE_STYLES[space]) return; // rôle inconnu : on ne route nulle part
  let company = null;
  if (space === "coworking") {
    company = profile.companyId ? await getCompany(profile.companyId).catch(() => null) : null;
  }
  session = { uid: user.uid, profile, space, company };
  applyUserSettings(user.uid, profile);
  // Première connexion d'un salarié coworking : la case de son entreprise apparaît à l'accueil visiteurs
  if (company) {
    ensureAccueilCard(company.id, { name: company.name || company.id, city: profile.site || null, siteId: profile.siteId || null })
      .catch(err => console.error("Case de l'accueil visiteurs non créée", err));
  }
  routeToDashboard(buildClient(), space);

  // Compte sans entreprise (créé avant qu'elle soit obligatoire) : on invite à la renseigner
  if (space === "salle" && !profile.companyNameHint) {
    profilePage.open("Merci de renseigner le nom de votre entreprise.");
  }
}

// Utilisateur connecté : { uid, profile, space, company } (company = entreprise coworking officielle)
let session = null;

// Couleurs de l'avatar (quand il n'y a pas de photo) selon l'espace
const SPACE_STYLES = {
  hiptown:   { id: "hiptown",       label: "Équipe",           color: "#1e1847", textColor: "#ffe700" },
  coworking: { id: "coworking",     label: "Coworking",        color: "#e0f2fe", textColor: "#0369a1" },
  salle:     { id: "salle-reunion", label: "Salle de réunion", color: "#0369a1", textColor: "#ffffff" }
};

/** Nom d'entreprise affiché : officiel (coworking), saisi par le client (salle), ou Hiptown (équipe). */
function companyNameOf({ profile, space, company }) {
  if (space === "hiptown") return "Hiptown";
  if (company) return company.name;
  return profile.companyNameHint || "";
}

/** Données attendues par app.js pour l'en-tête et les tuiles du tableau de bord. */
function buildClient() {
  const { profile, space, company } = session;
  const style = SPACE_STYLES[space];
  const companyName = companyNameOf(session);
  // Équipe Hiptown : « Prénom Nom » en titre, surnom en petit dessous, puis poste et ville
  const isTeam = space === "hiptown";
  const fullName = fullNameOf(profile);
  const teamInfo = [profile.jobTitle, profile.city].filter(Boolean).join(" · ");
  return {
    // L'id sert à mémoriser l'ordre des tuiles : on garde celui de l'entreprise en coworking
    id: company ? company.id : style.id,
    color: company && company.color ? company.color : style.color,
    textColor: company && company.textColor ? company.textColor : style.textColor,
    initials: initialsOf(profile),
    photo: isSafePhoto(profile.photo) ? profile.photo : "",
    displayName: isTeam && fullName ? fullName : displayNameOf(profile),
    nickname: isTeam && fullName ? (profile.nickname || "") : "",
    subtitle: isTeam && teamInfo
      ? teamInfo
      : (companyName || "Entreprise à renseigner") + " · " + style.label,
    city: profile.site || null, // tuile « Accueil visiteurs » : la page de sa ville
    extraTiles:  Array.isArray(profile.extraTiles)  ? profile.extraTiles  : [],
    hiddenTiles: Array.isArray(profile.hiddenTiles) ? profile.hiddenTiles : []
  };
}

// ── Page « Mon profil » ──
const profilePage = initProfilePage({
  getContext: () => ({ profile: session.profile, space: session.space, companyName: companyNameOf(session) }),
  save: async (fields) => {
    blockInPreview();
    await updateMyProfile(session.uid, fields);
    Object.assign(session.profile, fields);
    window.renderIdentity(buildClient());
  },
  changePassword: async (current, next) => { blockInPreview(); return changeMyPassword(current, next); },
  onClose: () => {
    hideAllAuth();
    document.getElementById("step-dashboard").hidden = false;
  }
});
const accueilFiche = initAccueilFiche(() => ({ profile: session.profile, space: session.space, company: session.company }));
function openProfile() {
  if (!session) return null;
  profilePage.open(isReadOnlyPreview() ? PREVIEW_READONLY_MESSAGE : undefined);
  // Fiche de l'accueil visiteurs : en aperçu, affichée en lecture seule (rien ne s'enregistre)
  return accueilFiche.open({ readOnly: isReadOnlyPreview() });
}
["company-badge", "profile-link"].forEach(id => {
  document.getElementById(id)?.addEventListener("click", openProfile);
});

// ── Bandeau « Accueil visiteurs » du tableau de bord (clients) ──
// Ajouter ou modifier la case de son entreprise sans passer par Mon profil : le bandeau ouvre
// directement le bloc « Accueil visiteurs » de Mon profil.
const accueilBanner = document.getElementById("accueil-banner");
function renderAccueilBanner(shown) {
  if (!accueilBanner) return;
  document.getElementById("accueil-banner-title").textContent = shown
    ? "Mon entreprise à l'accueil" : "Ajouter mon entreprise à l'accueil";
  document.getElementById("accueil-banner-sub").textContent = shown
    ? "Logo, contacts, numéros et code d'accès de votre case."
    : "Vos visiteurs vous préviennent ou vous appellent depuis la page d'accueil Hiptown.";
  document.getElementById("accueil-banner-go").textContent = shown ? "Modifier" : "Ajouter";
  accueilBanner.hidden = false;
}
async function refreshAccueilBanner() {
  if (!accueilBanner) return;
  accueilBanner.hidden = true;
  // Aussi en aperçu d'un compte client (l'admin voit ce que voit le client ; le clic n'enregistre rien)
  if (!session || session.space !== "coworking" || !session.company) return;
  try {
    renderAccueilBanner(await isAccueilCardShown(session.company.id));
  } catch (err) {
    console.error("Bandeau de l'accueil visiteurs", err);
  }
}
accueilBanner?.addEventListener("click", async () => {
  const opening = openProfile();
  const fiche = document.getElementById("accueil-fiche");
  if (!opening || !fiche) return;
  await opening;
  // Pas encore affichée : « Ajouter » coche directement la case pour montrer les réglages
  // (en aperçu, on montre les réglages sans rien cocher)
  const visible = document.getElementById("accueil-visible");
  if (isReadOnlyPreview()) document.getElementById("accueil-details").hidden = false;
  else if (visible && !visible.checked) {
    visible.checked = true;
    visible.dispatchEvent(new Event("change"));
  }
  fiche.scrollIntoView({ behavior: "smooth", block: "start" });
});
document.addEventListener("hiptown-accueil-card", e => {
  if (session && session.space === "coworking" && session.company) renderAccueilBanner(e.detail.shown);
});

// ── Page « Paramètres » (fond du portail et couleur des cases, mémorisés sur le profil) ──
const settingsPage = initSettingsPage({
  getContext: () => ({ uid: session.uid, profile: session.profile }),
  save: async (fields) => {
    blockInPreview();
    await updateMyProfile(session.uid, fields);
    Object.assign(session.profile, fields);
  },
  onClose: () => {
    hideAllAuth();
    document.getElementById("step-dashboard").hidden = false;
  }
});
document.getElementById("settings-link")?.addEventListener("click", () => { if (session) settingsPage.open(); });

function routeToDashboard(client, space) {
  // Ferme explicitement l'écran de connexion avant d'afficher le dashboard
  hideAllAuth();
  if (window.showDashboardFromAuth) {
    window.showDashboardFromAuth(client, space);
  }
  // Prévient les autres modules (ex. crédits coworking dans le bandeau, resa-coworking.js)
  // (et préremplissage de la réservation de salle intégrée, resa-salle.js)
  const { profile } = session;
  document.dispatchEvent(new CustomEvent("hiptown-dashboard", { detail: {
    space,
    uid: session.uid,
    // Ville, site et entreprise du compte, et périmètre de l'équipe (messagerie.js)
    place: { site: profile.site || null, siteId: profile.siteId || null, companyId: profile.companyId || null },
    scope: space === "hiptown" ? adminScope() : null,
    // Aperçu de l'admin général (null sinon) : readOnly = compte client regardé, rien ne s'enregistre
    preview: session.preview || null,
    contact: { firstName: profile.firstName || "", lastName: profile.lastName || "", company: companyNameOf(session), email: profile.email || "" }
  } }));
  if (space === "hiptown") applySiteAccess();
  refreshAccueilBanner();
  if (notifBellWrap) {
    const isAdmin = space === "hiptown";
    notifBellWrap.hidden = !isAdmin;
    if (isAdmin) refreshNotifBadge();
  }
}

// ── Bouton « Déconnexion » (bas du tableau de bord) ──
document.getElementById("logout-btn")?.addEventListener("click", () => { logOut(); });

// ═══════════════════════════════════════════════════════
//  PANNEAU ADMIN + NOTIFICATIONS
// ═══════════════════════════════════════════════════════

// Menu « Gestion » : comptes, entreprises, réductions, salles de réunion, services, devis et statistiques.
// Réservé au personnel Hiptown (rôle admin) : pour tout autre compte, rien ne s'ouvre,
// même si la tuile apparaissait par erreur (ancienne page en cache, tuile ajoutée à la main).
// Les données restent de toute façon protégées côté serveur (règles Firestore, Apps Script).
const isHiptownStaff = () => session?.space === "hiptown";

function openGestionMenu() {
  if (!isHiptownStaff()) return;
  const apercuCard = document.getElementById("open-gestion-apercu");
  if (apercuCard) apercuCard.hidden = !isRealGeneralAdmin() || !!session.preview;
  hideAllAuth();
  stepGestion.hidden = false;
}

document.getElementById("back-from-gestion")?.addEventListener("click", () => {
  hideAllAuth();
  document.getElementById("step-dashboard").hidden = false;
});

/** Bouton du menu Gestion : affiche sa page puis la remplit, pour le personnel Hiptown seulement. */
function onGestionButton(buttonId, section, render) {
  document.getElementById(buttonId)?.addEventListener("click", (e) => {
    e.preventDefault();
    if (!isHiptownStaff()) return;
    hideAllAuth();
    section.hidden = false;
    render();
  });
}
onGestionButton("open-gestion-comptes", stepAdmin, renderAdminPanel);
onGestionButton("open-gestion-entreprises", stepCompanies, renderCompaniesPanel);
// Comptes visibles par l'admin, proposés dans le champ email des réductions
onGestionButton("open-gestion-reductions", stepReductions, async () =>
  renderDiscountsPanel(await listAllUsers(adminScope()).catch(() => [])));
onGestionButton("open-salles-admin", stepGestionSalles, renderRoomsPanel); // page « Salle de réunion » de l'équipe
onGestionButton("open-gestion-services", stepGestionServices, renderServicesPanel);
onGestionButton("open-gestion-devis", stepGestionDevis, renderManualQuotePanel);
// Remise à zéro des compteurs : admin général seulement (règles Firestore et Stats.gs)
// Accueil visiteurs : les cases de la page publique de sa ville (toutes les villes pour l'admin général)
// Toutes les entreprises du portail de la ville ont leur case (masquée tant qu'elles ne choisissent pas d'apparaître)
onGestionButton("open-gestion-accueil", stepGestionAccueil, async () => {
  try {
    const [companies, users] = await Promise.all([listCompanies(), listAllUsers(adminScope())]);
    await syncAccueilCards(companies, users);
  } catch (err) {
    console.error("Cases de l'accueil visiteurs non synchronisées", err);
  }
  renderAccueilPanel(visibleCities());
});
onGestionButton("open-gestion-stats", stepGestionStats, () => renderStatsPanel(adminScope(), myAdminLevel() === "general"));
document.getElementById("back-from-admin")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-gestion-salles")?.addEventListener("click", () => {
  hideAllAuth(); // retour à la page « Salle de réunion » (taux d'occupation et réservations)
  if (window.openTileAction) window.openTileAction("mesresa");
});
document.getElementById("back-from-gestion-services")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-gestion-devis")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-gestion-stats")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-gestion-apercu")?.addEventListener("click", () => {
  if (isHiptownStaff()) return openGestionMenu();
  hideAllAuth(); // aperçu d'un client : pas de menu Gestion, retour à son tableau de bord
  document.getElementById("step-dashboard").hidden = false;
});
document.getElementById("back-from-gestion-accueil")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-reductions")?.addEventListener("click", openGestionMenu);
document.getElementById("back-from-companies")?.addEventListener("click", openGestionMenu);

/**
 * Neutralise le HTML d'un texte saisi par un client avant de l'insérer dans la page.
 * Sans ça, un prénom comme « <img onerror=...> » exécuterait du code dans la session admin.
 */
function escapeHtml(text) {
  return String(text ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Mini avatar (photo ou initiales) pour les listes admin. */
function avatarHtml(u) {
  const photo = isSafePhoto(u.photo) ? `background-image:url('${u.photo}');` : "";
  return `<span class="company-badge" style="width:32px;height:32px;font-size:11px;background-color:#1e1847;color:#ffe700;${photo}">${photo ? "" : escapeHtml(initialsOf(u))}</span>`;
}

/** « Prénom Nom (surnom) » pour l'admin, qui a besoin du vrai nom. */
function adminNameOf(u) {
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email;
  return u.nickname ? `${fullName} (${u.nickname})` : fullName;
}

// ── Villes, sites et niveaux d'admin ──
// users.site = ville (ex. "bordeaux") ; users.siteId = site du client (ex. "nabo06").
// Admin sans ville = admin général ; adminLevel "site" = équipe limitée à users.siteIds.
const LEVEL_LABELS = { general: "Admin général", city: "Admin de ville", site: "Équipe de site" };

function levelOf(p) {
  if (!p || p.role !== "admin") return null;
  if (p.adminLevel === "site") return "site";
  return p.site ? "city" : "general";
}

function myAdminLevel() {
  return levelOf(session?.profile) || "general";
}

// Périmètre de l'admin connecté (null = tout), utilisé pour filtrer les requêtes
// Page de réservation (resa-coworking.js) : l'équipe y retrouve le compte d'un client par son email
window.listManagedAccounts = async () => {
  const [users, companies] = await Promise.all([listAllUsers(adminScope()), listCompanies().catch(() => [])]);
  const names = Object.fromEntries(companies.map(c => [c.id, c.name]));
  return users.map(u => Object.assign({}, u, { companyName: (u.companyId && names[u.companyId]) || u.companyNameHint || "" }));
};

function adminScope() {
  const p = session?.profile;
  if (!p || !p.site) return null;
  if (p.adminLevel === "site") return { city: p.site, siteIds: p.siteIds || [] };
  return { city: p.site };
}

function cityLabel(cityId) {
  if (!cityId) return "Sans ville";
  return PORTAIL.cities?.[cityId]?.name || cityId;
}

function cityOfSite(siteId) {
  return Object.keys(PORTAIL.cities || {}).find(c => PORTAIL.cities[c].sites?.[siteId]) || null;
}

function siteLabel(siteId) {
  if (!siteId) return "Sans site";
  const city = cityOfSite(siteId);
  const name = (city && PORTAIL.cities[city].sites[siteId]) || siteId;
  // Coworking de la ville (outils de l'équipe) : « NABO06 — Émergence (Coworking) »
  return isCoworkingSite(siteId) && !/coworking/i.test(name) ? name + " (Coworking)" : name;
}

// Villes visibles par l'admin connecté (toutes pour l'admin général)
function visibleCities() {
  const scope = adminScope();
  return scope ? [scope.city] : Object.keys(PORTAIL.cities || {});
}

function cityOptionsHtml(selected) {
  const ids = Object.keys(PORTAIL.cities || {});
  if (selected && !ids.includes(selected)) ids.push(selected);
  return ids.map(id => `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(cityLabel(id))}</option>`).join("");
}

/** Sites regroupés par ville, limités à ce que l'admin connecté gère. */
function siteOptionsHtml(selected, emptyLabel = "— Choisir un site —") {
  const scope = adminScope();
  const groups = visibleCities().map(city => {
    const ids = Object.keys(PORTAIL.cities?.[city]?.sites || {})
      .filter(id => !scope?.siteIds || scope.siteIds.includes(id));
    return ids.length ? `<optgroup label="${escapeHtml(cityLabel(city))}">${ids.map(id =>
      `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(siteLabel(id))}</option>`).join("")}</optgroup>` : "";
  }).join("");
  const known = selected && cityOfSite(selected) ? "" : (selected ? `<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)}</option>` : "");
  return `<option value="">${emptyLabel}</option>${known}${groups}`;
}

/** Sites d'une ville, limités aux sites de l'équipe connectée si besoin. */
function citySiteOptionsHtml(city, selected, emptyLabel = "— Site à choisir —") {
  const scope = adminScope();
  const ids = Object.keys(PORTAIL.cities?.[city]?.sites || {})
    .filter(id => !scope?.siteIds || scope.siteIds.includes(id));
  if (selected && !ids.includes(selected)) ids.unshift(selected);
  if (!ids.length) return `<option value="">Aucun site configuré pour cette ville</option>`;
  return `<option value="">${emptyLabel}</option>` + ids.map(id =>
    `<option value="${escapeHtml(id)}" ${id === selected ? "selected" : ""}>${escapeHtml(siteLabel(id))}</option>`).join("");
}

/** Ville puis site : le choix de la ville recharge la liste des sites. */
function wireCitySite(citySelect, siteSelect, selectedSite = "", emptyLabel) {
  const draw = () => { siteSelect.innerHTML = citySiteOptionsHtml(citySelect.value, selectedSite, emptyLabel); selectedSite = ""; };
  citySelect.addEventListener("change", draw);
  draw();
}

/** Cases à cocher des sites d'une ville (équipe de site). */
function siteCheckboxesHtml(city, checked = []) {
  const sites = PORTAIL.cities?.[city]?.sites || {};
  const ids = Object.keys(sites);
  if (!ids.length) return '<p class="profile-help">Aucun site configuré pour cette ville.</p>';
  const all = ids.every(id => checked.includes(id));
  return `<label style="display:flex;gap:8px;align-items:center;font-size:12px;margin:4px 0;font-weight:700;">
      <input type="checkbox" class="site-all" ${all ? "checked" : ""}/> Tous les sites
    </label>` + ids.map(id => `<label style="display:flex;gap:8px;align-items:center;font-size:12px;margin:4px 0;">
      <input type="checkbox" class="site-check" value="${escapeHtml(id)}" ${checked.includes(id) ? "checked" : ""}/> ${escapeHtml(sites[id])}
    </label>`).join("");
}

/**
 * Page « Sites » : ne montre que les sites auxquels l'admin connecté a accès
 * (tous pour l'admin général, ceux de sa ville pour un admin de ville,
 * ceux cochés sur sa fiche pour l'équipe de site). « Suivi des sites » reste visible.
 */
function applySiteAccess() {
  const scope = adminScope();
  const allowed = !scope ? null
    : scope.siteIds || Object.keys(PORTAIL.cities?.[scope.city]?.sites || {});
  let visible = 0;
  document.querySelectorAll("#step-hiptown-espaces .site-card").forEach(card => {
    card.hidden = !!allowed && !allowed.includes(card.dataset.site);
    if (!card.hidden) visible++;
  });
  // Une ville sans aucun site visible (ex. Marseille pour l'équipe de Bordeaux) est masquée en entier
  const groups = [...document.querySelectorAll("#step-hiptown-espaces .sites-city")];
  // (sauf pour qui peut y ajouter des sites : l'admin général et l'admin de cette ville)
  const canAddSites = city => !scope || (!scope.siteIds && scope.city === city);
  groups.forEach(g => { g.hidden = !g.querySelector(".site-card:not([hidden])") && !canAddSites(g.dataset.city); });
  // Boutons de ville seulement quand le compte voit plusieurs villes (admin général) :
  // on montre une ville à la fois, celle du compte ou la première.
  const shown = groups.filter(g => !g.hidden).map(g => g.dataset.city);
  const filter = document.getElementById("sites-city-filter");
  if (filter) {
    filter.hidden = shown.length < 2;
    filter.querySelectorAll(".sites-city-btn").forEach(b => { b.hidden = !shown.includes(b.dataset.city); });
  }
  if (shown.length && window.showSitesCity) {
    const current = document.querySelector("#sites-city-filter .sites-city-btn.active")?.dataset.city;
    window.showSitesCity(shown.includes(scope?.city) ? scope.city : shown.includes(current) ? current
      : shown.includes(PORTAIL.defaultSite) ? PORTAIL.defaultSite : shown[0]);
  }
  const grid = document.getElementById("sites-by-city");
  let empty = document.getElementById("sites-none");
  if (!empty && grid) {
    empty = document.createElement("p");
    empty.id = "sites-none";
    empty.style.cssText = "color:#94a3b8;padding:12px;";
    empty.textContent = "Aucun site ne t'est attribué pour l'instant.";
    grid.after(empty);
  }
  if (empty) empty.hidden = visible > 0 || shown.length > 0;
}
// Sites ajoutés ou retirés par un admin de ville (sites.js) : la page Sites est reconstruite
document.addEventListener("hiptown-sites-changed", () => {
  if (session?.profile?.role === "admin") applySiteAccess();
});

/** Libellé court du rattachement d'un compte (ville, niveau, sites). */
function accountPlaceLabel(u) {
  const level = levelOf(u);
  if (level === "general") return LEVEL_LABELS.general;
  if (level === "city") return `${LEVEL_LABELS.city} — ${cityLabel(u.site)}`;
  if (level === "site") return `${LEVEL_LABELS.site} — ${(u.siteIds || []).map(id => siteLabel(id).split(" — ")[0]).join(", ") || "aucun site"}`;
  return u.siteId ? siteLabel(u.siteId) : `${cityLabel(u.site)} · site à choisir`;
}

/** Titre du panneau selon le niveau de l'admin connecté. */
function adminScopeTitle() {
  const p = session?.profile;
  const level = myAdminLevel();
  if (level === "general") return "Admin général — toutes les villes et tous les sites";
  if (level === "city") return `Admin de ville — ${cityLabel(p.site)} (tous les sites)`;
  return `Équipe — ${cityLabel(p.site)} · ${(p.siteIds || []).map(siteLabel).join(", ") || "aucun site attribué"}`;
}

/**
 * Champs « accès » d'un compte : niveau, ville et sites pour un compte Hiptown,
 * site pour un client. L'admin connecté ne propose que ce qu'il a le droit de donner.
 */
function buildAccessFields(container, u) {
  const myLevel = myAdminLevel();
  const myCity = session?.profile?.site || null;
  const label = text => `<label class="profile-label">${text}</label>`;

  if (u.role !== "admin") {
    const city = cityOfSite(u.siteId) || u.site || myCity || PORTAIL.defaultSite;
    container.innerHTML = label("Ville du client") +
      `<select class="profile-input acc-city" ${myLevel === "site" ? "disabled" : ""}>${cityOptionsHtml(myLevel === "site" ? myCity : city)}</select>` +
      label("Site du client") + `<select class="profile-input acc-site"></select>`;
    wireCitySite(container.querySelector(".acc-city"), container.querySelector(".acc-site"), u.siteId || "");
    return;
  }

  const draw = (level, city, checked) => {
    const levels = Object.entries(LEVEL_LABELS).filter(([v]) => v !== "general" || myLevel === "general");
    const cityField = level === "general" ? "" : label("Ville") + (myLevel === "general"
      ? `<select class="profile-input acc-city">${cityOptionsHtml(city)}</select>`
      : `<input type="text" class="profile-input" value="${escapeHtml(cityLabel(myCity))}" readonly/>`);
    container.innerHTML = label("Niveau d'accès") +
      `<select class="profile-input acc-level">${levels.map(([v, l]) =>
        `<option value="${v}" ${v === level ? "selected" : ""}>${l}</option>`).join("")}</select>` +
      cityField +
      (level === "site" ? label("Sites gérés") + `<div class="acc-sites">${siteCheckboxesHtml(city, checked)}</div>` : "") +
      `<p class="profile-help">${level === "general" ? "Voit et gère toutes les villes et tous les sites."
        : level === "city" ? "Voit et gère tous les comptes et tous les sites de sa ville."
        : "Gère uniquement les clients des sites cochés."}</p>`;
    const read = () => ({
      level: container.querySelector(".acc-level").value,
      city: container.querySelector(".acc-city")?.value || (myLevel === "general" ? city : myCity) || PORTAIL.defaultSite,
      checked: [...container.querySelectorAll(".site-check:checked")].map(c => c.value)
    });
    container.querySelector(".acc-level").addEventListener("change", () => { const r = read(); draw(r.level, r.city, r.checked); });
    // « Tous les sites » coche ou décoche tout, et suit les cases une à une
    const allBox = container.querySelector(".site-all");
    const boxes = [...container.querySelectorAll(".site-check")];
    allBox?.addEventListener("change", () => boxes.forEach(b => { b.checked = allBox.checked; }));
    boxes.forEach(b => b.addEventListener("change", () => { if (allBox) allBox.checked = boxes.every(x => x.checked); }));
    container.querySelector(".acc-city")?.addEventListener("change", () => { const r = read(); draw(r.level, r.city, []); });
  };
  const level = levelOf(u) === "general" && myLevel !== "general" ? "city" : (levelOf(u) || "city");
  draw(level, myLevel === "general" ? (u.site || PORTAIL.defaultSite) : myCity, u.siteIds || []);
}

/** Lit les champs de buildAccessFields et renvoie les champs Firestore (ou { error }). */
function readAccessFields(container, role) {
  const myLevel = myAdminLevel();
  const myCity = session?.profile?.site || null;
  if (role !== "admin") {
    // Admin général et admin de ville changent la ville ; l'équipe de site reste dans la sienne
    const city = myLevel === "site" ? myCity : (container.querySelector(".acc-city")?.value || myCity || PORTAIL.defaultSite);
    const siteId = container.querySelector(".acc-site")?.value || null;
    if (myLevel === "site" && !siteId) return { error: "Choisis un des sites que tu gères." };
    return { site: city, siteId, adminLevel: null, siteIds: [] };
  }
  const level = container.querySelector(".acc-level")?.value || "city";
  if (level === "general") {
    if (myLevel !== "general") return { error: "Seul l'admin général peut créer un autre admin général." };
    return { site: null, siteId: null, adminLevel: null, siteIds: [] };
  }
  const city = myLevel === "general" ? (container.querySelector(".acc-city")?.value || PORTAIL.defaultSite) : myCity;
  if (level === "city") return { site: city, siteId: null, adminLevel: "city", siteIds: [] };
  const siteIds = [...container.querySelectorAll(".site-check:checked")].map(c => c.value);
  if (!siteIds.length) return { error: "Coche au moins un site pour ce membre de l'équipe." };
  return { site: city, siteId: null, adminLevel: "site", siteIds };
}

// Entreprise des comptes administrateurs Hiptown
const HIPTOWN_COMPANY = "Hiptown";

const ROLE_LABELS = { admin: "Administrateur Hiptown", salle: "Salle de réunion", coworking: "Client Hiptown" };
const STATUS_LABELS = { approved: "Validé", pending: "En attente", rejected: "Refusé" };

/** Identifiant Firestore lisible à partir d'un nom d'entreprise (« Café Joli » -> « cafe-joli »). */
function companyIdFrom(name) {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return slug || "entreprise-" + Date.now();
}

/**
 * Ajoute « ➕ Nouvelle entreprise… » à une liste d'entreprises coworking :
 * l'admin saisit le nom, l'entreprise est créée dans Firestore puis sélectionnée.
 */
function enableNewCompanyOption(select, companies, suggestedName = "") {
  const opt = document.createElement("option");
  opt.value = "__new__";
  opt.textContent = "➕ Nouvelle entreprise…";
  select.appendChild(opt);
  let previous = select.value;
  select.addEventListener("change", async () => {
    if (select.value !== "__new__") { previous = select.value; return; }
    const name = (prompt("Nom de la nouvelle entreprise coworking :", suggestedName) || "").trim();
    if (!name) { select.value = previous; return; }
    const existing = companies.find(c => (c.name || "").toLowerCase() === name.toLowerCase());
    let id = existing ? existing.id : companyIdFrom(name);
    if (!existing) {
      if (companies.some(c => c.id === id)) id += "-" + Date.now();
      try {
        await createCompany(id, { name });
      } catch (err) {
        console.error(err);
        alert("Impossible de créer l'entreprise.");
        select.value = previous;
        return;
      }
      companies.push({ id, name });
      const created = document.createElement("option");
      created.value = id;
      created.textContent = name;
      select.insertBefore(created, opt);
    }
    select.value = id;
    previous = id;
  });
}

// Carte de demande en attente, réutilisée dans le panneau admin ET la cloche de notifications
/** Nom d'entreprise comparable : sans accents, majuscules, ponctuation ni forme juridique. */
function companyKey(name) {
  return (name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(sas|sasu|sarl|eurl|sa|sci|scop|snc|ei|eirl|et cie|cie|groupe|group|france)\b/g, " ")
    .replace(/\s+/g, " ").trim();
}

/**
 * Entreprise existante qui correspond au nom tapé à l'inscription (null si aucune ou si ambigu) :
 * même nom (sans accents, majuscules, SAS/SARL...), sinon un seul nom qui contient l'autre.
 */
function guessCompany(companies, typedName) {
  const key = companyKey(typedName);
  if (key.length < 2) return null;
  const same = companies.filter(c => companyKey(c.name) === key);
  if (same.length === 1) return same[0];
  if (same.length > 1) return null;
  const close = companies.filter(c => {
    const k = companyKey(c.name);
    return k.length >= 3 && key.length >= 3 && (k.includes(key) || key.includes(k));
  });
  return close.length === 1 ? close[0] : null;
}

function createPendingCard(u, companies, onDone) {
  const guessed = u.companyId ? companies.find(c => c.id === u.companyId) : guessCompany(companies, u.companyNameHint);
  const card = document.createElement("div");
  card.className = "info-card";
  card.innerHTML = `
    <div style="padding:14px 16px;">
      <p style="font-weight:600;font-size:13px;">${escapeHtml(adminNameOf(u))}</p>
      <p style="font-size:11px;color:#94a3b8;">${escapeHtml(u.email)}</p>
      <p style="font-size:12px;color:#64748b;">
        Demandé : ${u.requestedRole === "coworking" ? "Client Hiptown" : "Salle de réunion"}
        ${u.companyNameHint ? " — " + escapeHtml(u.companyNameHint) : ""}
        <br>Site : ${escapeHtml(accountPlaceLabel(u))}
      </p>
      ${u.requestedRole === "salle" ? `<p style="font-size:11px;color:#64748b;margin-top:4px;">✉️ Ce compte se validera tout seul dès que le client aura cliqué sur le lien de vérification reçu par e-mail. Tu peux aussi le valider à la main.</p>` : ""}
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">
        <select class="approve-role" style="padding:6px;border-radius:8px;border:1px solid #e2e8f0;font-size:12px;">
          <option value="salle" ${u.requestedRole === "salle" ? "selected" : ""}>Salle de réunion</option>
          <option value="coworking" ${u.requestedRole === "coworking" ? "selected" : ""}>Client Hiptown</option>
        </select>
        <select class="approve-company" style="padding:6px;border-radius:8px;border:1px solid #e2e8f0;font-size:12px;">
          <option value="">— Entreprise —</option>
          ${companies.map(c => `<option value="${escapeHtml(c.id)}" ${guessed && guessed.id === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
        </select>
        <button class="direct-btn approve-btn" style="margin-top:0;width:auto;padding:6px 12px;background:#166534;color:#fff;border:none;font-size:12px;">Valider</button>
        <button class="direct-btn reject-btn" style="margin-top:0;width:auto;padding:6px 12px;border-color:#dc2626;color:#dc2626;font-size:12px;">Refuser</button>
      </div>
      ${u.companyNameHint ? `<p class="approve-company-hint" style="font-size:11px;margin-top:6px;color:${guessed ? "#166534" : "#c2410c"};">${guessed
        ? `✓ Entreprise trouvée automatiquement : <b>${escapeHtml(guessed.name)}</b>. Vérifie avant de valider.`
        : "Aucune entreprise existante ne correspond : choisis-la dans la liste ou crée-la avec « ➕ Nouvelle entreprise… »."}</p>` : ""}
    </div>`;
  enableNewCompanyOption(card.querySelector(".approve-company"), companies, u.companyNameHint || "");
  card.querySelector(".approve-btn").addEventListener("click", async () => {
    const role = card.querySelector(".approve-role").value;
    const companyId = card.querySelector(".approve-company").value.replace("__new__", "") || null;
    await approveUser(u.uid, role, role === "coworking" ? companyId : null);
    if (role === "coworking" && companyId) {
      const company = companies.find(c => c.id === companyId);
      ensureAccueilCard(companyId, { name: (company && company.name) || companyId, city: u.site || null, siteId: u.siteId || null }, { asAdmin: true })
        .catch(err => console.error("Case de l'accueil visiteurs non créée", err));
    }
    onDone();
  });
  card.querySelector(".reject-btn").addEventListener("click", async () => {
    await rejectUser(u.uid);
    onDone();
  });
  return card;
}

// Recherche dans la liste des comptes
let adminUsersCache = [];
let adminCompaniesCache = [];
document.getElementById("admin-search")?.addEventListener("input", () => renderAllUsersList());

export async function renderAdminPanel() {
  const pendingList = document.getElementById("admin-pending-list");
  const scope       = adminScope();
  const companies   = await listCompanies();
  adminCompaniesCache = companies;
  await loadAccueilLogos();

  const siteTitle = document.getElementById("admin-site-label");
  if (siteTitle) siteTitle.textContent = adminScopeTitle();

  // Création de comptes Hiptown : admin général et admins de ville uniquement
  const createSection = document.getElementById("create-admin-section");
  if (createSection) createSection.hidden = myAdminLevel() === "site";
  const newAdminAccess = document.getElementById("new-admin-access");
  if (newAdminAccess && myAdminLevel() !== "site") {
    buildAccessFields(newAdminAccess, { role: "admin", adminLevel: "city", site: scope?.city || PORTAIL.defaultSite });
  }

  const pending = await listPendingUsers(scope);
  pendingList.innerHTML = pending.length
    ? ""
    : '<p style="color:#94a3b8;padding:12px;">Aucune demande en attente.</p>';

  pending.forEach(u => {
    pendingList.appendChild(createPendingCard(u, companies, () => {
      renderAdminPanel();
      refreshNotifBadge();
    }));
  });

  adminUsersCache = await listAllUsers(scope);
  adminUsersCache.sort((a, b) => adminNameOf(a).localeCompare(adminNameOf(b), "fr"));
  renderAllUsersList();
  renderUnassignedTool();
  renderTestAccountsTool();
}

// ── Liste des comptes rangée par ville, puis par site ──
// Admin général : une case par ville ; dans chaque ville, « Salariés Hiptown » puis
// une case par site (NABO02, NABO03...) ; équipe de site : les clients de ses sites.
const ACCOUNT_CATEGORIES = {
  allClients: "Clients",
  salaries: "Salariés Hiptown"
};
const openAccountBoxes = new Set();   // cases ouvertes, gardées d'un affichage à l'autre
const categoryTerms = {};             // recherche propre à chaque catégorie

function categoryOf(u) {
  if (u.role === "admin") return "salaries";
  const role = u.role || u.requestedRole;
  return role === "salle" ? "sdr" : "clients";
}

// ── Parties d'un espace dans Gestion (comptes et entreprises) ──
// Coworking de la ville : « Clients en coworking » et « Salles de réunion ».
// Espace partagé (PORTAIL.siteOccupants, ex. NABO04) : une partie par entreprise.
// Autres espaces : une seule partie « Clients ».
const normCompanyName = n => String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

function isCoworkingSite(siteId) {
  return !!siteId && (PORTAIL.coworkingSites || []).includes(siteId);
}

function configuredOccupants(siteId) {
  return (PORTAIL.siteOccupants || {})[siteId] || [];
}

// « Mano-Mano », « ManoMano » ou « ManoMano SAS » : même entreprise
function occupantMatches(occupant, companyName) {
  const a = normCompanyName(occupant), b = normCompanyName(companyName);
  return !!a && !!b && (b.includes(a) || a.includes(b));
}

/** Découpe les éléments d'un espace en parties : [{ label, items }]. */
function siteParts(siteId, items, nameOf, catOf) {
  if (isCoworkingSite(siteId)) {
    return [
      { label: "💼 Clients en coworking", items: items.filter(x => catOf(x) !== "sdr") },
      { label: "🚪 Salles de réunion", items: items.filter(x => catOf(x) === "sdr") },
    ];
  }
  const occupants = configuredOccupants(siteId);
  if (occupants.length > 1) {
    const parts = occupants.map(o => ({ label: "🏢 " + o, items: items.filter(x => occupantMatches(o, nameOf(x))) }));
    const rest = items.filter(x => !occupants.some(o => occupantMatches(o, nameOf(x))));
    if (rest.length) parts.push({ label: "👥 Autres clients", items: rest });
    return parts;
  }
  return [{ label: "👥 Clients", items }];
}

/**
 * Titre de la case d'un espace : son nom (avec « (Coworking) »), ou le nom des
 * entreprises qui l'occupent. Affiché seulement dans Gestion (équipe Hiptown).
 */
function siteBoxTitle(siteId, companyNamesOnSite = []) {
  if (isCoworkingSite(siteId)) return siteLabel(siteId);
  let names = configuredOccupants(siteId);
  if (!names.length) {
    const seen = new Map();
    companyNamesOnSite.map(n => String(n || "").trim()).filter(Boolean).forEach(n => {
      const k = normCompanyName(n);
      if (k && !seen.has(k)) seen.set(k, n);
    });
    names = [...seen.values()].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
  }
  // Nom déjà dans celui de l'espace (« NABO02 — … CCI Tetris ») : pas de doublon
  const label = normCompanyName(siteLabel(siteId));
  names = names.filter(n => !label.includes(normCompanyName(n)));
  if (!names.length) return siteLabel(siteId);
  const shown = names.slice(0, 3).join(", ") + (names.length > 3 ? ` +${names.length - 3}` : "");
  return siteLabel(siteId) + " · " + shown;
}

function categoriesForMe() {
  return myAdminLevel() === "site" ? ["allClients"] : ["allClients", "salaries"];
}

function userMatches(u, term, companyNames) {
  if (!term) return true;
  return [adminNameOf(u), u.email, companyNames[u.companyId], u.companyNameHint, accountPlaceLabel(u)]
    .filter(Boolean).join(" ").toLowerCase().includes(term);
}

/** Une case repliable (ville ou catégorie) dont l'état ouvert est mémorisé. */
function accountBox(key, title, count, forceOpen, level) {
  const box = document.createElement("details");
  box.className = "account-box account-box-" + level;
  box.open = forceOpen || openAccountBoxes.has(key);
  box.innerHTML = `<summary><span>${escapeHtml(title)}</span><span class="account-count">${count}</span></summary><div class="account-box-body"></div>`;
  box.addEventListener("toggle", () => { box.open ? openAccountBoxes.add(key) : openAccountBoxes.delete(key); });
  return box;
}

function renderAllUsersList() {
  const allList = document.getElementById("admin-all-list");
  const count   = document.getElementById("admin-all-count");
  const term    = (document.getElementById("admin-search")?.value || "").trim().toLowerCase();
  const companyNames = Object.fromEntries(adminCompaniesCache.map(c => [c.id, c.name]));
  const companiesById = Object.fromEntries(adminCompaniesCache.map(c => [c.id, c]));
  const cats = categoriesForMe();

  const users = adminUsersCache.filter(u => userMatches(u, term, companyNames));
  if (count) count.textContent = `(${users.length})`;
  allList.innerHTML = "";

  // Une catégorie : sa propre recherche, puis ses comptes par ordre alphabétique
  const fillCategory = (body, key, list) => {
    body.innerHTML = `<input type="search" class="profile-input account-search" placeholder="Rechercher dans cette catégorie" style="margin:8px 0;"/><div class="info-grid account-list"></div>`;
    const input = body.querySelector(".account-search");
    const listEl = body.querySelector(".account-list");
    input.value = categoryTerms[key] || "";
    const draw = () => {
      const t = input.value.trim().toLowerCase();
      categoryTerms[key] = t;
      const shown = list.filter(u => userMatches(u, t, companyNames));
      listEl.innerHTML = shown.length ? "" : '<p style="color:#94a3b8;padding:8px 12px;">Aucun compte.</p>';
      if (!key.includes("|site|") && !key.endsWith("|nosite")) {
        shown.forEach(u => listEl.appendChild(createUserCard(u, companyNames)));
        return;
      }
      // Clients d'un espace : ses parties (voir siteParts) ; dans chaque partie,
      // les comptes regroupés par entreprise (A → Z), puis par nom
      const siteId = key.includes("|site|") ? key.split("|site|")[1] : "";
      const parts = siteParts(siteId, shown, u => companyNames[u.companyId] || u.companyNameHint, categoryOf);
      listEl.className = (parts.length > 1 ? "companies-columns " : "") + "account-list";
      listEl.innerHTML = "";
      parts.forEach(({ label, items: users }) => {
        const col = document.createElement("div");
        col.className = "companies-col";
        col.innerHTML = `<p class="account-col-title">${label} <span>${users.length}</span></p><div class="info-grid"></div>`;
        const colList = col.querySelector(".info-grid");
        if (!users.length) colList.innerHTML = '<p style="color:#94a3b8;padding:8px 12px;font-size:13px;">Aucun compte.</p>';
        appendByCompany(colList, users);
        listEl.appendChild(col);
      });
    };
    // Comptes regroupés par entreprise, avec le cercle (logo ou initiales) de l'entreprise
    const appendByCompany = (el, users) => {
      const NO_COMPANY = "Entreprise non renseignée";
      const groups = new Map();
      // Même entreprise malgré des majuscules ou accents différents : un seul groupe
      const keyOf = n => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      users.forEach(u => {
        const name = (companyNames[u.companyId] || u.companyNameHint || "").trim() || NO_COMPANY;
        const k = keyOf(name);
        if (!groups.has(k)) groups.set(k, { name, members: [] });
        groups.get(k).members.push(u);
      });
      [...groups.values()]
        .sort((a, b) => (a.name === NO_COMPANY) - (b.name === NO_COMPANY) || a.name.localeCompare(b.name, "fr", { sensitivity: "base" }))
        .forEach(({ name, members }) => {
          const company = companiesById[members.find(u => u.companyId)?.companyId];
          const title = document.createElement("p");
          title.className = "account-company-title";
          title.innerHTML = `${name === NO_COMPANY ? "" : companyBadgeHtml(name, { logo: company ? companyLogoOf(company) : "", color: company?.color, textColor: company?.textColor, size: 24 })}${escapeHtml(name)} <span>${members.length}</span>`;
          el.appendChild(title);
          members
            .sort((a, b) => adminNameOf(a).localeCompare(adminNameOf(b), "fr", { sensitivity: "base" }))
            .forEach(u => el.appendChild(createUserCard(u, companyNames, { compact: true })));
        });
    };
    input.addEventListener("input", draw);
    draw();
  };

  // Une ville : « Salariés Hiptown » en tête, puis une case par site (NABO02, NABO03...)
  // avec ses clients. Les clients sans site vont dans une case à part.
  const renderCategories = (container, cityKey, cityUsers) => {
    const addBox = (key, title, list) => {
      if (term && !list.length) return; // pendant une recherche, on n'affiche que ce qui correspond
      const box = accountBox(key, title, list.length, !!term && list.length > 0, "cat");
      fillCategory(box.querySelector(".account-box-body"), key, list);
      container.appendChild(box);
    };
    if (cats.includes("salaries")) {
      addBox(cityKey + "|salaries", ACCOUNT_CATEGORIES.salaries, cityUsers.filter(u => categoryOf(u) === "salaries"));
    }
    const clients = cityUsers.filter(u => categoryOf(u) !== "salaries");
    // Sites de la ville, dans l'ordre de config.js (l'équipe de site ne voit que les siens)
    const scope = adminScope();
    let sites = Object.keys(PORTAIL.cities?.[cityKey]?.sites || {});
    if (scope && scope.siteIds) sites = sites.filter(id => scope.siteIds.includes(id));
    const extra = [...new Set(clients.map(u => u.siteId).filter(id => id && !sites.includes(id)))].sort();
    sites = sites.concat(extra);
    sites.forEach(siteId => {
      // Nom des entreprises de l'espace, pris sur tous ses comptes (pas seulement ceux de la recherche)
      const occupantNames = adminUsersCache
        .filter(u => u.siteId === siteId && categoryOf(u) === "clients" && u.status !== "rejected")
        .map(u => companyNames[u.companyId] || u.companyNameHint);
      addBox(cityKey + "|site|" + siteId, siteBoxTitle(siteId, occupantNames), clients.filter(u => u.siteId === siteId));
    });
    const noSite = clients.filter(u => !u.siteId);
    if (noSite.length) {
      addBox(cityKey + "|nosite", sites.length ? "Clients sans site (à rattacher)" : ACCOUNT_CATEGORIES.allClients, noSite);
    }
  };

  if (term && !users.length) {
    allList.innerHTML = '<p style="color:#94a3b8;padding:12px;">Aucun compte ne correspond à cette recherche.</p>';
    return;
  }
  if (myAdminLevel() !== "general") {
    renderCategories(allList, adminScope()?.city || "", users);
    return;
  }

  // Admin général : une case « Administrateur général » en tête, puis une case par ville
  const generalAdmins = users.filter(u => !u.site && u.role === "admin");
  if (generalAdmins.length || !term) {
    const box = accountBox("general", "Administrateur général", generalAdmins.length, !!term && generalAdmins.length > 0, "city");
    fillCategory(box.querySelector(".account-box-body"), "general", generalAdmins);
    allList.appendChild(box);
  }
  const cities = Object.keys(PORTAIL.cities || {});
  users.forEach(u => { if (u.site && !cities.includes(u.site)) cities.push(u.site); });
  cities.forEach(city => {
    const cityUsers = users.filter(u => u.site === city);
    if (term && !cityUsers.length) return;
    const box = accountBox("city|" + city, cityLabel(city), cityUsers.length, !!term && cityUsers.length > 0, "city");
    renderCategories(box.querySelector(".account-box-body"), city, cityUsers);
    allList.appendChild(box);
  });
  // Anciens comptes clients sans ville : à rattacher avec « Modifier »
  const orphans = users.filter(u => !u.site && u.role !== "admin");
  if (orphans.length) {
    const box = accountBox("orphans", "Comptes sans ville (à rattacher)", orphans.length, !!term, "city");
    fillCategory(box.querySelector(".account-box-body"), "orphans", orphans);
    allList.appendChild(box);
  }
}

// compact : dans les colonnes d'un site, l'entreprise, le rôle et le site sont déjà dans les titres
function createUserCard(u, companyNames, { compact = false } = {}) {
  const card = document.createElement("div");
  card.className = "info-card";
  const companyName = companyNames[u.companyId] || u.companyNameHint
    || (u.role === "admin" ? HIPTOWN_COMPANY : "Entreprise non renseignée");
  const statusColor = u.status === "approved" ? "#166534" : u.status === "rejected" ? "#dc2626" : "#c2410c";
  // Cercle : la photo de la personne, sinon le logo de son entreprise, sinon ses initiales
  const company = adminCompaniesCache.find(c => c.id === u.companyId);
  const logo = !isSafePhoto(u.photo) && company ? companyLogoOf(company) : "";
  card.innerHTML = `
    <div class="info-item" style="gap:10px;">
      ${logo ? companyBadgeHtml(companyName, { logo, size: 32 }) : avatarHtml(u)}
      <span style="flex:1;min-width:0;">
        <b>${escapeHtml(adminNameOf(u))}</b>${compact ? "" : ` — ${escapeHtml(companyName)}`}<br>
        <span style="font-size:11px;color:#94a3b8;${compact ? "overflow-wrap:anywhere;" : ""}">
          ${escapeHtml(u.email)}${compact ? "" : ` — ${escapeHtml(ROLE_LABELS[u.role] || "Sans rôle")}`}
          · <span style="color:${statusColor};">${escapeHtml(STATUS_LABELS[u.status] || u.status || "—")}</span>
          ${compact ? "" : `· ${escapeHtml(accountPlaceLabel(u))}`}
        </span>
      </span>
      <button class="direct-btn edit-user-btn" type="button" style="margin-top:0;width:auto;padding:6px 12px;font-size:12px;">Modifier</button>
    </div>
    <div class="edit-user-form" hidden style="padding:4px 18px 16px;"></div>`;

  const form = card.querySelector(".edit-user-form");
  card.querySelector(".edit-user-btn").addEventListener("click", () => {
    if (form.hidden) fillUserForm(form, u);
    form.hidden = !form.hidden;
  });
  return card;
}

function fillUserForm(form, u) {
  const isMe = session && u.uid === session.uid;
  const myLevel = myAdminLevel();
  // Les comptes Hiptown (admins) se règlent par niveau ; l'équipe de site ne touche pas aux admins
  const canSetAdmin = myLevel !== "site";
  const field = (label, html) => `<label class="profile-label">${label}</label>${html}`;
  const input = (cls, value, type = "text") =>
    `<input type="${type}" class="profile-input ${cls}" value="${escapeHtml(value || "")}"/>`;

  form.innerHTML = `
    <div style="display:flex;gap:8px;">
      <div style="flex:1;">${field("Prénom", input("f-firstname", u.firstName))}</div>
      <div style="flex:1;">${field("Nom", input("f-lastname", u.lastName))}</div>
    </div>
    ${field("Email (fiche)", input("f-email", u.email, "email"))}
    ${field("Entreprise déclarée", input("f-company-hint", u.companyNameHint))}
    ${field("Rôle", `<select class="profile-input f-role" ${isMe ? "disabled" : ""}>
      ${Object.entries(ROLE_LABELS).filter(([v]) => canSetAdmin || v !== "admin").map(([v, l]) => `<option value="${v}" ${u.role === v ? "selected" : ""}>${l}</option>`).join("")}
      ${u.role ? "" : '<option value="" selected>— Sans rôle —</option>'}
    </select>`)}
    <div class="f-company-wrap">${field("Entreprise (pour le rôle Client Hiptown)", `<select class="profile-input f-company">
      <option value="">— Aucune —</option>
      ${adminCompaniesCache.map(c => `<option value="${escapeHtml(c.id)}" ${u.companyId === c.id ? "selected" : ""}>${escapeHtml(c.name)}</option>`).join("")}
    </select>`)}</div>
    ${field("Statut", `<select class="profile-input f-status" ${isMe ? "disabled" : ""}>
      ${Object.entries(STATUS_LABELS).map(([v, l]) => `<option value="${v}" ${u.status === v ? "selected" : ""}>${l}</option>`).join("")}
    </select>`)}
    <div class="f-access"></div>
    ${isMe ? '<p class="profile-help">Pour éviter de perdre ton accès, ton propre rôle et ton statut ne sont pas modifiables ici.</p>' : ""}
    <p class="profile-help f-message" role="status" hidden></p>
    <div style="display:flex;gap:6px;margin-top:12px;flex-wrap:wrap;">
      <button class="direct-btn f-save" type="button" style="margin-top:0;width:auto;padding:8px 14px;background:var(--navy);color:#fff;">Enregistrer</button>
      ${isMe ? "" : '<button class="direct-btn f-delete" type="button" style="margin-top:0;width:auto;padding:8px 14px;border-color:#dc2626;color:#dc2626;">Supprimer la fiche</button>'}
    </div>`;

  enableNewCompanyOption(form.querySelector(".f-company"), adminCompaniesCache, u.companyNameHint || "");
  const access = form.querySelector(".f-access");
  const renderAccess = () => {
    const role = form.querySelector(".f-role").value;
    if (isMe) {
      access.innerHTML = field("Accès", `<input type="text" class="profile-input" value="${escapeHtml(accountPlaceLabel(u))}" readonly/>`);
    } else {
      buildAccessFields(access, { ...u, role });
    }
  };
  // Pas d'entreprise coworking pour un administrateur Hiptown
  const toggleCompany = () => { form.querySelector(".f-company-wrap").hidden = form.querySelector(".f-role").value === "admin"; };
  form.querySelector(".f-role").addEventListener("change", () => { renderAccess(); toggleCompany(); });
  toggleCompany();
  renderAccess();
  const message = form.querySelector(".f-message");
  const showMessage = (text, isError) => {
    message.textContent = text;
    message.style.color = isError ? "#dc2626" : "#166534";
    message.hidden = false;
  };

  form.querySelector(".f-save").addEventListener("click", async () => {
    const role = form.querySelector(".f-role").value || null;
    const fields = {
      firstName: form.querySelector(".f-firstname").value.trim(),
      lastName: form.querySelector(".f-lastname").value.trim(),
      email: form.querySelector(".f-email").value.trim().toLowerCase(),
      companyNameHint: form.querySelector(".f-company-hint").value.trim() || (role === "admin" ? HIPTOWN_COMPANY : ""),
      companyId: role === "coworking" ? (form.querySelector(".f-company").value.replace("__new__", "") || null) : null
    };
    if (!isMe) {
      fields.role = role;
      fields.status = form.querySelector(".f-status").value;
    }
    if (!isMe) {
      const place = readAccessFields(access, role);
      if (place.error) { showMessage(place.error, true); return; }
      Object.assign(fields, place);
    }
    if (!fields.email) { showMessage("L'email est obligatoire.", true); return; }
    const myCity = session?.profile?.site || null;
    if (myCity && fields.site && fields.site !== myCity
        && !confirm(`${adminNameOf(u)} passera à ${cityLabel(fields.site)} : ce compte sortira de ta liste. Continuer ?`)) return;
    try {
      await updateUser(u.uid, fields);
      Object.assign(u, fields);
      if (isMe) Object.assign(session.profile, fields);
      showMessage("Modifications enregistrées ✓", false);
      setTimeout(() => { renderAdminPanel(); refreshNotifBadge(); }, 800);
    } catch (err) {
      console.error(err);
      showMessage("Enregistrement impossible (droits insuffisants ?).", true);
    }
  });

  form.querySelector(".f-delete")?.addEventListener("click", async () => {
    if (!confirm(`Supprimer la fiche de ${adminNameOf(u)} ? La personne n'aura plus accès à son espace.`)) return;
    try {
      await deleteUserDoc(u.uid);
      renderAdminPanel();
      refreshNotifBadge();
    } catch (err) {
      console.error(err);
      showMessage("Suppression impossible (droits insuffisants ?).", true);
    }
  });
}

// ── Comptes test (admin général) ──
// Repère les comptes qui ressemblent à des essais (« test », « essai », adresse jetable,
// adresse avec un « + »...) et les supprime en une fois, avec leurs clics des statistiques.
// Rien n'est coché d'office : l'admin choisit, puis confirme.
const TEST_WORDS = /(?<![a-z])test|essai|d[eé]mo\b|toto|tata|titi|bidon|fake|exemple|example|azerty|qwerty|yopmail|mailinator|tempmail|trashmail|guerrillamail|jetable/i;

function testReasonOf(u) {
  const email = (u.email || "").toLowerCase();
  const text = [email, u.firstName, u.lastName, u.nickname, u.companyNameHint].filter(Boolean).join(" ");
  if (TEST_WORDS.test(text)) return "mot « test » ou adresse jetable";
  if (/\+[^@]*@/.test(email)) return "adresse avec un « + »";
  if (email.endsWith("@hiptown.com") && u.role && u.role !== "admin") return "adresse Hiptown sur un compte client";
  return "";
}

let showAllForTest = false;

function renderTestAccountsTool() {
  const box = document.getElementById("admin-test-accounts");
  if (!box) return;
  box.hidden = myAdminLevel() !== "general";
  if (box.hidden) return;
  const me = session?.uid;
  const others = adminUsersCache.filter(u => u.uid !== me);
  const suspects = others.map(u => ({ u, reason: testReasonOf(u) })).filter(x => x.reason);
  const list = showAllForTest ? others.map(u => ({ u, reason: testReasonOf(u) })) : suspects;
  const rows = list.map(({ u, reason }) => `
    <label style="display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-top:1px solid #e2e8f0;cursor:pointer;">
      <input type="checkbox" class="test-pick" value="${escapeHtml(u.uid)}" style="margin-top:3px;">
      <span style="font-size:13px;"><b>${escapeHtml(adminNameOf(u))}</b> · ${escapeHtml(u.email || "")}<br>
        <span style="color:#64748b;">${escapeHtml([u.role === "admin" ? "Équipe Hiptown" : u.role, u.companyNameHint, cityLabel(u.site)].filter(Boolean).join(" · "))}${reason ? ` · <i>${escapeHtml(reason)}</i>` : ""}</span></span>
    </label>`).join("");
  box.innerHTML = `
    <p style="font-size:13px;margin-bottom:6px;"><b>🧪 Comptes test</b> : ${suspects.length} compte(s) qui ressemblent à des essais.
      Coche ceux à supprimer : leur fiche et leurs clics des statistiques seront effacés.</p>
    <button class="direct-btn test-toggle" type="button" style="margin:0 0 6px;width:auto;padding:6px 12px;">${showAllForTest ? "Ne montrer que les comptes test probables" : "Montrer tous les comptes"}</button>
    <div class="test-list" style="max-height:320px;overflow:auto;">${rows || '<p style="color:#94a3b8;font-size:13px;padding:6px 0;">Aucun compte test repéré.</p>'}</div>
    <button class="direct-btn test-delete" type="button" disabled style="margin-top:8px;width:auto;padding:8px 14px;color:#dc2626;">Supprimer les comptes cochés</button>
    <div class="test-done" hidden style="font-size:13px;margin-top:10px;"></div>`;

  const delBtn = box.querySelector(".test-delete");
  const picked = () => [...box.querySelectorAll(".test-pick:checked")].map(c => c.value);
  box.querySelectorAll(".test-pick").forEach(c => c.addEventListener("change", () => {
    const n = picked().length;
    delBtn.disabled = n === 0;
    delBtn.textContent = n ? `Supprimer les ${n} compte(s) coché(s)` : "Supprimer les comptes cochés";
  }));
  box.querySelector(".test-toggle").addEventListener("click", () => { showAllForTest = !showAllForTest; renderTestAccountsTool(); });

  delBtn.addEventListener("click", async () => {
    const uids = picked();
    const accounts = adminUsersCache.filter(u => uids.includes(u.uid));
    if (!accounts.length) return;
    const names = accounts.map(u => "• " + adminNameOf(u)).join("\n");
    if (!confirm(`Supprimer définitivement ces ${accounts.length} compte(s) et leurs clics ?\n\n${names}\n\nCette action ne peut pas être annulée.`)) return;
    delBtn.disabled = true;
    delBtn.textContent = "Suppression…";
    const done = [], failed = [];
    for (const u of accounts) {
      try { await deleteUserDoc(u.uid); done.push(u); }
      catch (err) { console.error(err); failed.push(u); }
    }
    adminUsersCache = adminUsersCache.filter(u => !done.includes(u));
    renderAllUsersList();
    renderTestAccountsTool();
    refreshNotifBadge();
    const report = box.querySelector(".test-done");
    const emails = done.map(u => u.email).filter(Boolean);
    report.hidden = false;
    report.innerHTML = `<p style="color:#166534;"><b>${done.length} compte(s) supprimé(s) ✓</b>${failed.length ? ` <span style="color:#dc2626;">(${failed.length} impossible(s) : ${escapeHtml(failed.map(adminNameOf).join(", "))})</span>` : ""}</p>`
      + (emails.length ? `<p style="margin-top:6px;">Dernière étape, pour pouvoir réutiliser ces adresses : dans la
        <a href="https://console.firebase.google.com/project/erp-hiptown/authentication/users" target="_blank" rel="noopener">console Firebase (Authentication)</a>,
        supprime ces adresses (⋮ au bout de la ligne, puis « Supprimer le compte ») :</p>
        <textarea readonly class="profile-input" style="width:100%;min-height:${Math.min(160, 24 + emails.length * 20)}px;margin-top:6px;font-size:12px;">${escapeHtml(emails.join("\n"))}</textarea>` : "");
  });
}

/** Super-admin : rattacher en une fois les comptes sans site (créés avant les sites) à un site. */
function renderUnassignedTool() {
  const box = document.getElementById("admin-unassigned");
  if (!box) return;
  const unassigned = myAdminLevel() === "site" ? [] : adminUsersCache.filter(u => !u.siteId && u.role !== "admin");
  box.hidden = unassigned.length === 0;
  if (box.hidden) return;
  box.innerHTML = `
    <p style="font-size:13px;margin-bottom:8px;">
      <b>${unassigned.length} compte(s) client sans site.</b> Rattache-les à un site pour que l'équipe de ce site les voie (tu pourras corriger au cas par cas avec « Modifier »).
    </p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <select class="profile-input unassigned-site" style="width:auto;margin:0;">${siteOptionsHtml("")}</select>
      <button class="direct-btn unassigned-btn" type="button" style="margin-top:0;width:auto;padding:8px 14px;background:var(--navy);color:#fff;">Rattacher</button>
    </div>`;
  box.querySelector(".unassigned-btn").addEventListener("click", async () => {
    const siteId = box.querySelector(".unassigned-site").value;
    if (!siteId) return;
    const site = cityOfSite(siteId);
    await Promise.all(unassigned.map(u => updateUser(u.uid, { site, siteId })));
    renderAdminPanel();
  });
}

/**
 * Cases de l'accueil visiteurs : une par entreprise, au nom à jour, dans la ville et le site de ses
 * salariés (parmi les comptes que l'admin voit : un admin de ville ne crée que les cases de sa ville).
 */
function syncAccueilCards(companies, users) {
  return Promise.all(companies.map(c => {
    const member = users.find(u => u.companyId === c.id && u.site);
    if (!member) return null;
    return ensureAccueilCard(c.id, { name: c.name || c.id, city: member.site, siteId: member.siteId || null }, { asAdmin: true })
      .catch(err => console.error("Case de l'accueil visiteurs non synchronisée", c.id, err));
  }));
}

// ── Gestion des entreprises coworking ──────────────────
// Une case par site : les clients coworking (fiches « companies ») d'un côté, les clients
// « salle de réunion » de l'autre (ils n'ont pas de fiche : regroupés par le nom d'entreprise
// donné à l'inscription). Données gardées pour filtrer sans tout relire.
let companiesCache = [];
let companyMembers = {};      // id d'entreprise → comptes rattachés
let companiesUsers = [];      // comptes visibles par l'admin
let accueilLogos = {};        // id d'entreprise → logo de sa case à l'accueil visiteurs

async function renderCompaniesPanel() {
  const companies = await listCompanies();
  companies.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id, "fr", { sensitivity: "base" }));
  // Comptes rattachés à chaque entreprise (parmi les comptes visibles par l'admin)
  const users = await listAllUsers(adminScope());
  const members = {};
  users.forEach(u => { if (u.companyId) (members[u.companyId] = members[u.companyId] || []).push(u); });
  syncAccueilCards(companies, users);
  await loadAccueilLogos();
  companiesCache = companies;
  companyMembers = members;
  companiesUsers = users;
  closeNewCompanyForm();
  renderCompaniesList();
}

/** Logos déjà choisis pour l'accueil visiteurs : affichés tant que la fiche n'a pas le sien. */
async function loadAccueilLogos() {
  const logos = {};
  await Promise.all(visibleCities().map(city => listAccueilCards(city)
    .then(cards => cards.forEach(card => { if (isSafeLogo(card.logo)) logos[card.id] = card.logo; }))
    .catch(() => null)));
  accueilLogos = logos;
}

/** Logo à afficher pour une entreprise : celui de sa fiche, sinon celui de l'accueil visiteurs. */
function companyLogoOf(c) {
  if (isSafeLogo(c.logo)) return c.logo;
  return accueilLogos[c.id] || "";
}

/** Cercle de l'entreprise : son logo s'il existe, sinon ses initiales sur sa couleur. */
function companyBadgeHtml(name, { logo = "", color, textColor, size = 40 } = {}) {
  const style = SPACE_STYLES.coworking;
  if (isSafeLogo(logo)) {
    return `<span class="company-badge company-badge-logo" style="width:${size}px;height:${size}px;"><img src="${escapeHtml(logo)}" alt=""/></span>`;
  }
  return `<span class="company-badge" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 3)}px;background-color:${escapeHtml(color || style.color)};color:${escapeHtml(textColor || style.textColor)};">${escapeHtml(initialsOf({ firstName: name }))}</span>`;
}

/** Entreprises rangées par site : une case par site, coworking d'un côté et salles de réunion de l'autre. */
function renderCompaniesList() {
  const list  = document.getElementById("companies-list");
  const count = document.getElementById("companies-count");
  const normalize = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const term = normalize(document.getElementById("companies-search")?.value.trim());
  const sortFr = (a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" });

  // Clients coworking : une fiche « companies », placée sur le site de ses salariés
  const coworking = companiesCache
    .filter(c => !term || [c.name, c.legalName, c.siret, c.id].some(v => normalize(v).includes(term)))
    .map(c => ({ company: c, name: c.name || c.id, sites: [...new Set((companyMembers[c.id] || []).map(u => u.siteId || ""))] }));

  // Clients salle de réunion : regroupés par site puis par nom d'entreprise donné à l'inscription
  const NO_COMPANY = "Entreprise non renseignée";
  const roomGroups = new Map();
  companiesUsers
    .filter(u => categoryOf(u) === "sdr" && u.status !== "rejected")
    .forEach(u => {
      const name = (u.companyNameHint || "").trim() || NO_COMPANY;
      const key = (u.siteId || "") + "|" + normalize(name);
      if (!roomGroups.has(key)) roomGroups.set(key, { name, site: u.siteId || "", accounts: [] });
      roomGroups.get(key).accounts.push(u);
    });
  const rooms = [...roomGroups.values()].filter(g => !term || normalize(g.name).includes(term)
    || g.accounts.some(u => normalize(adminNameOf(u) + " " + u.email).includes(term)));

  const total = coworking.length + rooms.length;
  if (count) count.textContent = `(${companiesCache.length} coworking · ${rooms.length} salle${rooms.length > 1 ? "s" : ""} de réunion)`;
  list.innerHTML = "";
  if (!total) {
    list.innerHTML = `<p style="color:#94a3b8;padding:12px;">${term ? "Aucune entreprise ne correspond à la recherche." : "Aucune entreprise pour le moment."}</p>`;
    return;
  }

  // Sites dans l'ordre de config.js (l'équipe de site ne voit que les siens), puis les sites inconnus
  const scope = adminScope();
  let sites = visibleCities().flatMap(city => Object.keys(PORTAIL.cities?.[city]?.sites || {}));
  if (scope && scope.siteIds) sites = sites.filter(id => scope.siteIds.includes(id));
  const used = new Set([...coworking.flatMap(x => x.sites), ...rooms.map(g => g.site)]);
  sites = sites.concat([...used].filter(id => id && !sites.includes(id)).sort());
  if (used.has("") || coworking.some(x => !x.sites.length)) sites.push("");

  sites.forEach(siteId => {
    const siteCoworking = coworking.filter(x => siteId ? x.sites.includes(siteId) : (!x.sites.length || x.sites.includes("")));
    const siteRooms = rooms.filter(g => g.site === siteId).sort(sortFr);
    const n = siteCoworking.length + siteRooms.length;
    if (!n) return;
    // Titre : nom de l'espace et entreprises qui l'occupent (Gestion : équipe Hiptown seulement)
    const title = siteId
      ? siteBoxTitle(siteId, siteCoworking.map(x => x.name))
      : "Sans site (aucun salarié rattaché à un site)";
    const box = accountBox("companies|" + siteId, title, n, !!term || sites.length === 1, "city");
    const body = box.querySelector(".account-box-body");
    // Parties de l'espace (voir siteParts) : coworking → clients en coworking et salles de
    // réunion ; NABO04 → une partie par entreprise ; sinon une seule partie « Clients »
    const items = [
      ...siteCoworking.map(x => ({ cat: "clients", name: x.name, el: () => createCompanyCard(x.company, (companyMembers[x.company.id] || []).length) })),
      ...siteRooms.map(g => ({ cat: "sdr", name: g.name, el: () => createRoomClientCard(g) })),
    ].sort(sortFr);
    const parts = siteParts(siteId, items, x => x.name, x => x.cat);
    const wrap = document.createElement("div");
    if (parts.length > 1) wrap.className = "companies-columns";
    parts.forEach(({ label, items: partItems }) => {
      const col = document.createElement("div");
      col.className = "companies-col";
      col.innerHTML = `<p class="account-company-title">${escapeHtml(label)} <span>${partItems.length}</span></p><div class="info-grid"></div>`;
      const colEl = col.querySelector(".info-grid");
      if (!partItems.length) colEl.innerHTML = '<p style="color:#94a3b8;padding:8px 12px;font-size:13px;">Aucun client.</p>';
      partItems.forEach(x => colEl.appendChild(x.el()));
      wrap.appendChild(col);
    });
    body.appendChild(wrap);
    list.appendChild(box);
  });
}

/** Client salle de réunion : pas de fiche entreprise, on montre ses comptes. */
function createRoomClientCard(g) {
  const card = document.createElement("div");
  card.className = "info-card";
  const names = g.accounts.map(adminNameOf).sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
  card.innerHTML = `
    <div class="info-item" style="gap:10px;">
      ${companyBadgeHtml(g.name, { color: "#1e1847", textColor: "#ffe700" })}
      <span style="flex:1;min-width:0;">
        <b>${escapeHtml(g.name)}</b><br>
        <span style="font-size:11px;color:#94a3b8;">${g.accounts.length} compte(s) · ${escapeHtml(names.join(", "))}</span>
      </span>
    </div>`;
  return card;
}

function openNewCompanyForm() {
  buildCompanyForm(document.getElementById("new-company-form"), null, renderCompaniesPanel);
  document.getElementById("new-company-box").hidden = false;
  document.getElementById("open-new-company").hidden = true;
  document.querySelector("#new-company-form .cf-name")?.focus();
}

function closeNewCompanyForm() {
  const box = document.getElementById("new-company-box");
  if (box) box.hidden = true;
  const btn = document.getElementById("open-new-company");
  if (btn) btn.hidden = false;
}

document.getElementById("open-new-company")?.addEventListener("click", openNewCompanyForm);
document.getElementById("close-new-company")?.addEventListener("click", closeNewCompanyForm);
document.getElementById("companies-search")?.addEventListener("input", renderCompaniesList);

// Champs de la fiche entreprise (en plus du nom, des crédits et des couleurs)
const COMPANY_TEXT_FIELDS = [
  { key: "legalName",      label: "Raison sociale",             type: "text",     max: 150 },
  { key: "legalRepName",   label: "Représentant légal",         type: "text",     max: 100 },
  { key: "legalRepEmail",  label: "Mail du représentant légal", type: "email",    max: 150 },
  { key: "billingAddress", label: "Adresse de facturation",     type: "textarea", max: 300 },
  { key: "country",        label: "Pays",                       type: "text",     max: 60, placeholder: "France" },
  { key: "siret",          label: "Numéro de SIRET",            type: "text",     max: 20, placeholder: "14 chiffres" },
  { key: "vatNumber",      label: "Numéro de TVA",              type: "text",     max: 30, placeholder: "FR…" }
];

/**
 * Formulaire de fiche entreprise, pour la création (c = null) et la modification.
 * Crédits : postes négociés × crédits par poste, sauf ajustement à la main.
 */
function buildCompanyForm(container, c, onSaved) {
  const style = SPACE_STYLES.coworking;
  const data = c || {};
  const perSeatDefault = Number(PORTAIL.creditsPerSeat) || 0;
  const num = v => (v === undefined || v === null || v === "") ? "" : String(v);
  const fieldHtml = f => {
    const value = escapeHtml(data[f.key] || "");
    const ph = f.placeholder ? `placeholder="${escapeHtml(f.placeholder)}"` : "";
    const input = f.type === "textarea"
      ? `<textarea class="profile-input cf-${f.key}" maxlength="${f.max}" rows="2" ${ph}>${value}</textarea>`
      : `<input type="${f.type}" class="profile-input cf-${f.key}" maxlength="${f.max}" value="${value}" ${ph}/>`;
    return `<label class="profile-label">${f.label}</label>${input}`;
  };

  container.innerHTML = `
    <label class="profile-label">Nom de l'entreprise *</label>
    <input type="text" class="profile-input cf-name" maxlength="100" value="${escapeHtml(data.name || "")}"/>
    <label class="profile-label">Logo (affiché dans le cercle)</label>
    <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
      <span class="cf-logo-preview"></span>
      <label class="direct-btn" style="margin-top:0;width:auto;padding:8px 14px;cursor:pointer;">🖼️ Choisir le logo
        <input type="file" class="cf-logo-input" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden/></label>
      <button class="profile-link cf-logo-remove" type="button">Retirer le logo</button>
    </div>
    ${COMPANY_TEXT_FIELDS.map(fieldHtml).join("")}

    <h4 style="font-size:13px;font-weight:700;margin:18px 0 0;">Contrat et crédits</h4>
    <div style="display:flex;gap:8px;">
      <div style="flex:1;"><label class="profile-label">Postes négociés</label>
        <input type="number" min="0" step="1" class="profile-input cf-seats" value="${num(data.seats)}"/></div>
      <div style="flex:1;"><label class="profile-label">Crédits par poste</label>
        <input type="number" min="0" step="1" class="profile-input cf-per-seat" value="${num(data.creditsPerSeat ?? perSeatDefault)}"/></div>
    </div>
    <label class="profile-label">Nombre de crédits</label>
    <input type="number" min="0" step="1" class="profile-input cf-credits" value="${num(data.credits)}"/>
    <label style="display:flex;gap:8px;align-items:center;font-size:12px;margin-top:6px;">
      <input type="checkbox" class="cf-manual" ${data.creditsManual ? "checked" : ""}/> Ajuster les crédits à la main (sinon postes × crédits par poste)
    </label>

    <div style="display:flex;gap:8px;">
      <div style="flex:1;"><label class="profile-label">Couleur du badge</label>
        <input type="color" class="profile-input cf-color" style="padding:4px;height:44px;" value="${escapeHtml(data.color || style.color)}"/></div>
      <div style="flex:1;"><label class="profile-label">Couleur du texte</label>
        <input type="color" class="profile-input cf-text-color" style="padding:4px;height:44px;" value="${escapeHtml(data.textColor || style.textColor)}"/></div>
    </div>
    <p class="profile-help cf-message" role="status" hidden></p>
    <button class="direct-btn cf-save" type="button" style="margin-top:12px;width:auto;padding:8px 14px;background:var(--navy);color:#fff;">${c ? "Enregistrer" : "Ajouter l'entreprise"}</button>`;

  const $ = sel => container.querySelector(sel);
  const creditsInput = $(".cf-credits");
  const manual = $(".cf-manual");
  const toInt = v => { const n = parseInt(v, 10); return Number.isFinite(n) && n >= 0 ? n : null; };
  function recomputeCredits() {
    creditsInput.readOnly = !manual.checked;
    if (manual.checked) return;
    const seats = toInt($(".cf-seats").value);
    const perSeat = toInt($(".cf-per-seat").value);
    creditsInput.value = seats !== null && perSeat !== null ? seats * perSeat : "";
  }
  $(".cf-seats").addEventListener("input", recomputeCredits);
  $(".cf-per-seat").addEventListener("input", recomputeCredits);
  manual.addEventListener("change", recomputeCredits);
  recomputeCredits();

  // Logo : réduit dans le navigateur, enregistré sur la fiche ; sans logo, les initiales
  let logo = isSafeLogo(data.logo) ? data.logo : "";
  const drawLogo = () => {
    const name = $(".cf-name").value.trim() || "?";
    $(".cf-logo-preview").innerHTML = companyBadgeHtml(name, {
      logo: logo || (c ? accueilLogos[c.id] : ""), color: $(".cf-color").value, textColor: $(".cf-text-color").value, size: 56 });
    $(".cf-logo-remove").hidden = !logo;
  };
  $(".cf-logo-input").addEventListener("change", async e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      logo = await resizeLogo(file);
      drawLogo();
    } catch (err) {
      showMessage(err.message || "Logo illisible.", true);
    }
  });
  $(".cf-logo-remove").addEventListener("click", () => { logo = ""; drawLogo(); });
  ["input", "change"].forEach(ev => {
    $(".cf-name").addEventListener(ev, drawLogo);
    $(".cf-color").addEventListener(ev, drawLogo);
    $(".cf-text-color").addEventListener(ev, drawLogo);
  });

  const showMessage = (text, isError) => {
    const m = $(".cf-message");
    m.textContent = text;
    m.style.color = isError ? "#dc2626" : "#166534";
    m.hidden = false;
  };
  drawLogo();

  $(".cf-save").addEventListener("click", async () => {
    const fields = { name: $(".cf-name").value.trim() };
    COMPANY_TEXT_FIELDS.forEach(f => { fields[f.key] = $(".cf-" + f.key).value.trim(); });
    fields.siret = fields.siret.replace(/\s+/g, "");
    fields.vatNumber = fields.vatNumber.replace(/\s+/g, "").toUpperCase();
    fields.seats = toInt($(".cf-seats").value);
    fields.creditsPerSeat = toInt($(".cf-per-seat").value);
    fields.credits = toInt(creditsInput.value);
    fields.creditsManual = manual.checked;
    fields.color = $(".cf-color").value;
    fields.textColor = $(".cf-text-color").value;
    fields.logo = logo;

    if (!fields.name) { showMessage("Le nom de l'entreprise est obligatoire.", true); return; }
    if (fields.siret && !/^\d{14}$/.test(fields.siret)) { showMessage("Le SIRET doit contenir 14 chiffres.", true); return; }
    if (fields.legalRepEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.legalRepEmail)) { showMessage("Le mail du représentant légal n'est pas valide.", true); return; }

    try {
      if (c) {
        await updateCompany(c.id, fields);
      } else {
        const companies = await listCompanies();
        if (companies.some(x => (x.name || "").toLowerCase() === fields.name.toLowerCase())) {
          showMessage("Cette entreprise existe déjà.", true);
          return;
        }
        let id = companyIdFrom(fields.name);
        if (companies.some(x => x.id === id)) id += "-" + Date.now();
        await createCompany(id, fields);
      }
      onSaved();
    } catch (err) {
      console.error(err);
      showMessage("Enregistrement impossible.", true);
    }
  });
}

function createCompanyCard(c, memberCount) {
  const details = [
    c.legalName,
    c.seats != null ? `${c.seats} poste(s)` : "",
    c.credits != null ? `${c.credits} crédit(s)` : "",
    `${memberCount} compte(s)`
  ].filter(Boolean).join(" · ");
  const card = document.createElement("div");
  card.className = "info-card";
  card.innerHTML = `
    <div class="info-item" style="gap:10px;">
      ${companyBadgeHtml(c.name || c.id, { logo: companyLogoOf(c), color: c.color, textColor: c.textColor })}
      <span style="flex:1;min-width:0;">
        <b>${escapeHtml(c.name || c.id)}</b><br>
        <span style="font-size:11px;color:#94a3b8;">${escapeHtml(details)}</span>
      </span>
      <button class="direct-btn edit-company-btn" type="button" style="margin-top:0;width:auto;padding:6px 12px;font-size:12px;">Modifier</button>
    </div>
    <div class="edit-company-form" hidden style="padding:4px 18px 16px;"></div>`;

  const form = card.querySelector(".edit-company-form");
  card.querySelector(".edit-company-btn").addEventListener("click", () => {
    if (form.hidden) buildCompanyForm(form, c, renderCompaniesPanel);
    form.hidden = !form.hidden;
  });
  return card;
}

// ── Cloche de notifications ────────────────────────────
// Les comptes « salle de réunion » se valident tout seuls après vérification de leur
// e-mail : la cloche ne montre que les demandes qui attendent vraiment l'équipe.
function needsTeamApproval(u) {
  return u.requestedRole !== "salle";
}

const notifBellWrap = document.getElementById("notif-bell-wrap");
const notifBellBtn  = document.getElementById("notif-bell-btn");
const notifBadge    = document.getElementById("notif-badge");
const notifDropdown = document.getElementById("notif-dropdown");

async function refreshNotifBadge() {
  if (!notifBadge) return;
  const pending = (await listPendingUsers(adminScope())).filter(needsTeamApproval);
  const orders  = await listUnseenBreakfastOrders();
  const total = pending.length + orders.length;
  if (total > 0) {
    notifBadge.textContent = total;
    notifBadge.style.display = "block";
  } else {
    notifBadge.style.display = "none";
  }
}

async function renderNotifDropdown() {
  const companies = await listCompanies();
  const pending = (await listPendingUsers(adminScope())).filter(needsTeamApproval);
  const orders  = await listUnseenBreakfastOrders();
  notifDropdown.innerHTML = "";

  if (pending.length === 0 && orders.length === 0) {
    notifDropdown.innerHTML = '<p style="padding:12px;font-size:13px;color:#94a3b8;">Aucune notification.</p>';
    return;
  }

  if (pending.length > 0) {
    const header = document.createElement("p");
    header.textContent = "🔑 Comptes en attente";
    header.style.cssText = "font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;padding:6px 8px 4px;";
    notifDropdown.appendChild(header);
    pending.forEach(u => {
      notifDropdown.appendChild(createPendingCard(u, companies, async () => {
        await refreshNotifBadge();
        await renderNotifDropdown();
        const stepAdminEl = document.getElementById("step-admin");
        if (stepAdminEl && !stepAdminEl.hidden) renderAdminPanel();
      }));
    });
  }

  if (orders.length > 0) {
    const header = document.createElement("p");
    header.textContent = "🥐 Commandes petit-déjeuner";
    header.style.cssText = "font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.5px;padding:10px 8px 4px;";
    notifDropdown.appendChild(header);
    orders.forEach(o => {
      const card = document.createElement("div");
      card.className = "info-card";
      const dateFmt = o.date
        ? new Date(o.date + "T00:00:00").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" })
        : "";
      card.innerHTML = `
        <div style="padding:10px 14px;">
          <p style="font-weight:600;font-size:13px;">${escapeHtml(o.name || o.email)}${o.companyName ? " — " + escapeHtml(o.companyName) : ""}</p>
          <p style="font-size:12px;color:#64748b;">${dateFmt} · ${escapeHtml(o.people)} pers. · ${escapeHtml(o.price)} €</p>
        </div>`;
      notifDropdown.appendChild(card);
    });
    // Marque ces commandes comme vues dès qu'elles s'affichent dans la cloche
    await Promise.all(orders.map(o => markBreakfastOrderSeen(o.id)));
    refreshNotifBadge();
  }
}

notifBellBtn?.addEventListener("click", async (e) => {
  e.stopPropagation();
  const isOpen = notifDropdown.style.display === "block";
  notifDropdown.style.display = isOpen ? "none" : "block";
  if (!isOpen) await renderNotifDropdown();
});

document.addEventListener("click", (e) => {
  if (notifDropdown && notifBellWrap && notifDropdown.style.display === "block" && !notifBellWrap.contains(e.target)) {
    notifDropdown.style.display = "none";
  }
});

/**
 * Page « Mon contrat » du client coworking, en lecture seule, en deux cases :
 * - Contrat : fiche de l'entreprise (companies/{id}) + lien du contrat signé si companies/{id}.contractUrl existe
 * - Avenants : liste companies/{id}.amendments = [{ title, date, url }], vide tant que Hiptown n'en a pas ajouté
 */
const safeUrl = u => /^https:\/\//i.test(String(u || "")) ? u : "";

function renderMyContract(tab = "contrat") {
  const box = document.getElementById("contrat-content");
  if (!box || !session) return;
  document.querySelectorAll(".contrat-tab").forEach(t => t.classList.toggle("active", t.dataset.tab === tab));
  const c = session.company;
  const empty = text => `<p style="color:#94a3b8;padding:12px;">${text}</p>`;
  if (!c) {
    box.innerHTML = empty("Aucun contrat rattaché à votre compte pour le moment. Contactez l'équipe Hiptown.");
    return;
  }
  const row = (label, value) => (value === undefined || value === null || value === "") ? "" :
    `<div style="display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--border);">
       <span style="color:var(--text-soft);font-size:13px;">${label}</span>
       <span style="font-weight:600;font-size:13px;text-align:right;white-space:pre-line;">${escapeHtml(value)}</span></div>`;
  const card = (title, rows) => rows ? `<div class="info-card" style="padding:12px 18px;margin-bottom:12px;">
       <div class="info-card-title" style="margin-bottom:4px;">${title}</div>${rows}</div>` : "";
  const docLink = (url, label) => `<a class="info-item" href="${escapeHtml(url)}" target="_blank" rel="noopener">🔗 ${escapeHtml(label)}</a>`;
  const footer = `<p style="font-size:12px;color:var(--text-pale);margin-top:6px;">Une information à corriger ? Contactez l'équipe Hiptown.</p>`;

  if (tab === "avenants") {
    const list = (Array.isArray(c.amendments) ? c.amendments : []).filter(a => a && (a.title || a.url));
    box.innerHTML = list.length
      ? card("Avenants", list.map(a => {
          const label = (a.title || "Avenant") + (a.date ? " · " + a.date : "");
          return safeUrl(a.url) ? docLink(a.url, label) : row(label, " ");
        }).join("")) + footer
      : empty("Aucun avenant à votre contrat pour le moment.");
    return;
  }

  const contractUrl = safeUrl(c.contractUrl);
  box.innerHTML =
    card("Contrat", row("Entreprise", c.name) + row("Postes", c.seats) +
      row("Crédits par mois", c.credits != null ? c.credits + " crédit(s)" : "") +
      (contractUrl ? docLink(contractUrl, "Voir le contrat signé") : "")) +
    card("Facturation", row("Raison sociale", c.legalName) + row("Représentant légal", c.legalRepName) +
      row("Mail du représentant", c.legalRepEmail) + row("Adresse de facturation", c.billingAddress) +
      row("Pays", c.country) + row("SIRET", c.siret) + row("N° de TVA", c.vatNumber)) +
    footer;
}

document.querySelectorAll(".contrat-tab").forEach(t => t.addEventListener("click", e => {
  e.preventDefault();
  renderMyContract(t.dataset.tab);
}));

// Déclenché par app.js via : document.dispatchEvent(new CustomEvent("hiptown-tile-action", { detail: tile.action }))
document.addEventListener("hiptown-tile-action", (e) => {
  if (e.detail === "gestion") openGestionMenu();
  if (e.detail === "contrat") renderMyContract();
  if (e.detail === "admin") {
    hideAllAuth();
    stepAdmin.hidden = false;
    renderAdminPanel();
  }
});

document.getElementById("create-admin-btn")?.addEventListener("click", async () => {
  const email = document.getElementById("new-admin-email").value.trim();
  const password = document.getElementById("new-admin-password").value;
  const firstName = document.getElementById("new-admin-firstname").value.trim();
  const lastName = document.getElementById("new-admin-lastname").value.trim();
  if (!email) { alert("Email requis."); return; }
  const weak = passwordProblem(password);
  if (weak) { alert(weak); return; }
  // Niveau, ville et sites du nouveau compte (voir buildAccessFields)
  const place = readAccessFields(document.getElementById("new-admin-access"), "admin");
  if (place.error) { alert(place.error); return; }
  const { site, ...extra } = place;
  try {
    await adminCreateAccount(email, password, "admin", null, firstName, lastName, site,
      { ...extra, companyNameHint: HIPTOWN_COMPANY });
  } catch (err) {
    alert(friendlyError(err));
    return;
  }
  document.getElementById("new-admin-email").value = "";
  document.getElementById("new-admin-password").value = "";
  document.getElementById("new-admin-password").dispatchEvent(new Event("input"));
  document.getElementById("new-admin-firstname").value = "";
  document.getElementById("new-admin-lastname").value = "";
  renderAdminPanel();
});

// Choix de la ville puis du site à l'inscription
const signupCity = document.getElementById("signup-city");
const signupSite = document.getElementById("signup-site");
if (signupCity && signupSite) {
  signupCity.innerHTML = cityOptionsHtml(PORTAIL.defaultSite);
  wireCitySite(signupCity, signupSite, "", "— Votre site Hiptown —");
  // Une carte par site : « NABO06 - Émergence » puis l'adresse en dessous ; un clic ouvre le formulaire
  const siteList = document.getElementById("signup-site-list");
  const siteName = id => {
    const publicName = PORTAIL.sitePublicNames?.[id];
    if (publicName) return id.toUpperCase() + " - " + publicName;
    const [code, ...rest] = (PORTAIL.cities?.[signupCity.value]?.sites?.[id] || id).split(" — ");
    return rest.length ? code + " - " + rest.join(" — ") : code;
  };
  const drawSiteCards = () => {
    const ids = Object.keys(PORTAIL.cities?.[signupCity.value]?.sites || {});
    siteList.innerHTML = ids.length ? ids.map(id => {
      const address = PORTAIL.siteAddresses?.[id] || "";
      return `<button type="button" class="choice-card signup-site-card" data-site="${escapeHtml(id)}">
          <span class="choice-content"><span class="choice-title">${escapeHtml(siteName(id))}</span>
          ${address ? `<span class="choice-desc">${escapeHtml(address)}</span>` : ""}</span>
          <span class="choice-arrow">→</span>
        </button>`;
    }).join("") : `<p class="profile-help">Aucun site configuré pour cette ville pour le moment.</p>
      <button type="button" class="direct-btn signup-site-skip" style="background:var(--navy);color:#fff;">Continuer</button>`;
    siteList.querySelectorAll(".signup-site-card").forEach(card => card.addEventListener("click", () => window.pickSignupSite(card.dataset.site)));
    siteList.querySelector(".signup-site-skip")?.addEventListener("click", () => {
      signupSite.value = "";
      document.getElementById("signup-site-label").textContent = cityLabel(signupCity.value);
      showAuthStep("signup");
    });
  };
  // Retient le site choisi (ville comprise) et ouvre le formulaire d'inscription
  window.pickSignupSite = siteId => {
    const city = cityOfSite(siteId);
    if (city && signupCity.value !== city) { signupCity.value = city; signupCity.dispatchEvent(new Event("change")); }
    signupSite.value = siteId;
    document.getElementById("signup-site-label").textContent = siteName(siteId);
    document.getElementById("signup-site-chip").hidden = false;
    showAuthStep("signup");
  };
  signupCity.addEventListener("change", drawSiteCards);
  document.addEventListener("hiptown-sites-changed", drawSiteCards);
  drawSiteCards();
}

// ═══════════════════════════════════════════════════════
//  APERÇU « VOIR COMME UNE VILLE OU UN CLIENT » (admin général)
// ═══════════════════════════════════════════════════════
// L'admin général choisit une ville, puis l'équipe de cette ville ou un compte client :
// le portail s'affiche comme pour eux, sans créer de compte de test.
//  - Équipe de la ville : il garde son propre compte, mais le portail se limite à cette ville
//    (comme pour un admin de ville). Ce qu'il fait reste réellement fait, avec ses droits.
//  - Compte client : lecture seule. Rien n'est enregistré (profil, paramètres, réservations,
//    messagerie) ; les crédits et réservations viennent de l'outil de réservation (viewAsUid).
// Un bandeau jaune reste en haut de l'écran tant que l'aperçu est actif.

const PREVIEW_READONLY_MESSAGE = "Mode aperçu : vous voyez ce compte en lecture seule, rien n'est enregistré.";
let realSession = null;     // session de l'admin général pendant un aperçu
let previewAccounts = [];   // comptes proposés sur la page de l'aperçu

/** Vrai pour l'admin général connecté, même pendant un aperçu. */
function isRealGeneralAdmin() {
  return levelOf((realSession || session)?.profile) === "general";
}

function isReadOnlyPreview() {
  return !!session?.preview?.readOnly;
}

/** Arrête un enregistrement pendant l'aperçu d'un compte client (message affiché tel quel). */
function blockInPreview() {
  if (isReadOnlyPreview()) throw new Error(PREVIEW_READONLY_MESSAGE);
}

/** Oublie l'aperçu en cours (déconnexion, nouvelle connexion). */
function clearPreview() {
  realSession = null;
  window.hiptownPreview = null;
  const banner = document.getElementById("preview-banner");
  if (banner) banner.hidden = true;
}

function renderPreviewBanner() {
  const banner = document.getElementById("preview-banner");
  if (!banner) return;
  const preview = session?.preview;
  banner.hidden = !preview;
  if (!preview) return;
  document.getElementById("preview-banner-who").textContent = preview.label;
  document.getElementById("preview-banner-note").textContent = preview.readOnly
    ? "Lecture seule : rien n'est enregistré (réservations, profil, messagerie)."
    : "Vos actions restent réelles, limitées à cette ville.";
}

/** Ouvre la page de choix de l'aperçu (admin général seulement). */
async function openPreviewPage() {
  if (!isRealGeneralAdmin()) return;
  hideAllAuth();
  stepGestionApercu.hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
  const citySelect = document.getElementById("apercu-city");
  const current = session.preview?.city || citySelect.value || PORTAIL.defaultSite;
  citySelect.innerHTML = Object.keys(PORTAIL.cities || {})
    .map(id => `<option value="${escapeHtml(id)}">${escapeHtml(cityLabel(id))}</option>`).join("");
  citySelect.value = current;
  if (session.preview?.kind) document.getElementById("apercu-kind").value = session.preview.kind;
  showPreviewMessage("");
  previewAccounts = [];
  renderPreviewAccounts("Chargement des comptes...");
  try {
    const [users, companies] = await Promise.all([listAllUsers(null), listCompanies().catch(() => [])]);
    const names = Object.fromEntries(companies.map(c => [c.id, c.name]));
    previewAccounts = users
      .filter(u => u.status === "approved" && (u.role === "coworking" || u.role === "salle"))
      .map(u => ({ ...u, companyLabel: (u.companyId && names[u.companyId]) || u.companyNameHint || "Entreprise non renseignée" }))
      .sort((a, b) => a.companyLabel.localeCompare(b.companyLabel, "fr") || adminNameOf(a).localeCompare(adminNameOf(b), "fr"));
    renderPreviewAccounts();
  } catch (err) {
    console.error("Comptes de l'aperçu non chargés", err);
    renderPreviewAccounts("Comptes indisponibles pour le moment.");
  }
}

function showPreviewMessage(text) {
  const box = document.getElementById("apercu-message");
  box.textContent = text;
  box.hidden = !text;
}

/** Liste « Entreprise — Prénom Nom » des comptes du type et de la ville choisis. */
function renderPreviewAccounts(placeholder) {
  const city = document.getElementById("apercu-city").value;
  const kind = document.getElementById("apercu-kind").value;
  const wrap = document.getElementById("apercu-account-wrap");
  const select = document.getElementById("apercu-account");
  const note = document.getElementById("apercu-note");
  const goBtn = document.getElementById("apercu-go");
  wrap.hidden = kind === "team";
  if (kind === "team") {
    note.textContent = "Le portail s'affiche comme pour un admin de cette ville. Vos actions restent réelles.";
    goBtn.disabled = false;
    return;
  }
  note.textContent = "Lecture seule : vous voyez ce que voit ce compte, sans rien pouvoir enregistrer ni réserver.";
  const accounts = previewAccounts.filter(u => u.role === kind && u.site === city);
  if (placeholder || !accounts.length) {
    select.innerHTML = `<option value="">${escapeHtml(placeholder || "Aucun compte validé de ce type dans cette ville.")}</option>`;
    goBtn.disabled = true;
    return;
  }
  const previous = session.preview?.uid;
  select.innerHTML = accounts.map(u => `<option value="${escapeHtml(u.uid)}">${escapeHtml(u.companyLabel)} — ${escapeHtml(adminNameOf(u))}${u.siteId ? " (" + escapeHtml(siteLabel(u.siteId)) + ")" : ""}</option>`).join("");
  if (previous && accounts.some(u => u.uid === previous)) select.value = previous;
  goBtn.disabled = false;
}

/** Affiche le portail comme l'équipe d'une ville ou comme un compte client. */
async function startPreview() {
  if (!isRealGeneralAdmin()) return;
  const base = realSession || session;
  const city = document.getElementById("apercu-city").value;
  const kind = document.getElementById("apercu-kind").value;
  let next;
  if (kind === "team") {
    next = {
      uid: base.uid,
      profile: { ...base.profile, site: city, adminLevel: "city", siteIds: [] },
      space: "hiptown",
      company: null,
      preview: { kind, city, readOnly: false, label: "équipe Hiptown de " + cityLabel(city) }
    };
  } else {
    const u = previewAccounts.find(a => a.uid === document.getElementById("apercu-account").value);
    if (!u) return showPreviewMessage("Choisissez un compte.");
    let company = null;
    if (u.role === "coworking" && u.companyId) company = await getCompany(u.companyId).catch(() => null);
    next = {
      uid: u.uid,
      profile: { ...u },
      space: u.role,
      company,
      preview: {
        kind, city, readOnly: true, uid: u.uid,
        label: `${adminNameOf(u)} · ${u.companyLabel} · ${u.role === "coworking" ? "coworking" : "salle de réunion"} · ${cityLabel(city)}`
      }
    };
  }
  realSession = base;
  session = next;
  // Lu par les autres modules (réservations, messagerie...) : compte regardé et lecture seule
  window.hiptownPreview = { readOnly: next.preview.readOnly, uid: next.preview.readOnly ? next.uid : null };
  applyUserSettings(session.uid, session.profile);
  renderPreviewBanner();
  routeToDashboard(buildClient(), session.space);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/** Revient à son propre compte d'admin général. */
function stopPreview() {
  if (!realSession) return;
  session = realSession;
  clearPreview();
  applyUserSettings(session.uid, session.profile);
  routeToDashboard(buildClient(), session.space);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.getElementById("open-gestion-apercu")?.addEventListener("click", (e) => { e.preventDefault(); openPreviewPage(); });
document.getElementById("preview-change")?.addEventListener("click", openPreviewPage);
document.getElementById("preview-exit")?.addEventListener("click", stopPreview);
document.getElementById("apercu-city")?.addEventListener("change", () => renderPreviewAccounts());
document.getElementById("apercu-kind")?.addEventListener("change", () => renderPreviewAccounts());
document.getElementById("apercu-go")?.addEventListener("click", startPreview);
