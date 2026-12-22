// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — app.js v9 — comptes Firebase (PIN supprimé)
// ═══════════════════════════════════════════════════════

(function () {
  "use strict";

  // ── DOM ───────────────────────────────────────────────
  const eventsBanner       = document.getElementById("events-banner");
  const stepWelcome        = document.getElementById("step-welcome");
  const welcomeConnexionBtn = document.getElementById("welcome-connexion-btn");
  const welcomeInscriptionBtn = document.getElementById("welcome-inscription-btn");
  const backFromChoice     = document.getElementById("back-from-choice");
  const stepChoice         = document.getElementById("step-choice");
  const stepDashboard      = document.getElementById("step-dashboard");
  const stepInfo           = document.getElementById("step-info");
  const stepServices       = document.getElementById("step-services");
  const stepMesInfos       = document.getElementById("step-mes-infos");
  const stepContrat        = document.getElementById("step-contrat");
  const stepInfoCowork     = document.getElementById("step-info-cowork");
  const stepSalleInfo      = document.getElementById("step-salle-info");
  const stepHiptownOutils  = document.getElementById("step-hiptown-outils");
  const stepHiptownEspaces = document.getElementById("step-hiptown-espaces");
  const stepSiteDetail     = document.getElementById("step-site-detail");
  const stepResaCowork     = document.getElementById("step-resa-cowork");
  const stepMesResa        = document.getElementById("step-mes-resa");
  const stepResaSalle      = document.getElementById("step-resa-salle");
  const stepSalles         = document.getElementById("step-salles");
  const stepMessagerie     = document.getElementById("step-messagerie");

  const welcomeTitle   = document.getElementById("welcome-title");
  const welcomeSub     = document.getElementById("welcome-sub");
  const welcomeNickname = document.getElementById("welcome-nickname");
  const companyBadge   = document.getElementById("company-badge");
  const logoutBtn      = document.getElementById("logout-btn");
  const tilesGrid      = document.getElementById("tiles-grid");

  const backFromInfo        = document.getElementById("back-from-info");
  const backFromServ        = document.getElementById("back-from-services");
  const backFromSalleInfo   = document.getElementById("back-from-salle-info");
  const backFromHipOutils   = document.getElementById("back-from-hiptown-outils");
  const backFromHipEspaces  = document.getElementById("back-from-hiptown-espaces");
  const backFromSiteDetail  = document.getElementById("back-from-site-detail");
  const backFromResaCowork  = document.getElementById("back-from-resa-cowork");
  const siteDetailTitle     = document.getElementById("site-detail-title");
  const siteDetailTools     = document.getElementById("site-detail-tools");

  const choiceSalle     = document.getElementById("choice-salle");
  const choiceCoworking = document.getElementById("choice-coworking");

  document.getElementById("year").textContent = new Date().getFullYear();

  // ── Animation header ──────────────────────────────────
  const taglines = ["Votre espace client", "Vos services en un clic", "Bienvenue chez Hiptown"];
  let taglineIndex = 0;
  const taglineEl = document.getElementById("header-tagline");
  setInterval(function () {
    taglineIndex = (taglineIndex + 1) % taglines.length;
    taglineEl.style.opacity = "0";
    setTimeout(function () { taglineEl.textContent = taglines[taglineIndex]; taglineEl.style.opacity = "1"; }, 300);
  }, 2500);

  // ── Tuiles ────────────────────────────────────────────
  const TILE_DEFS = {
    accueil:   { title: "Accueil visiteurs",        desc: "Prévenez-nous de votre arrivée",         icon: "🔔", bg: "#e8faf7", color: "#085041", url: "https://cosme75-85.github.io/Hiptown-Accueil-1/" },
    marcel:    { title: "Marcel BY Hiptown",         desc: "Accédez à vos services",                 icon: "<img src='H.png' style='width:40px;height:40px;object-fit:contain;'/>", bg: "#fef3c7", color: "#92400e", url: "https://marcel.hiptown.co/auth/login" },
    resasalle: { title: "Réserver une salle",        desc: "Disponibilités et réservation",          icon: "🗓️", bg: "#e8faf7", color: "#085041", url: null, action: "resasalle" },
    resacowork:{ title: "Réserver une salle de réunion", desc: "Salles de réunion, sans paiement", icon: "📅", bg: "#e8faf7", color: "#085041", url: null, action: "resacowork" },
    salles:    { title: "Salle de réunion",          desc: "Réserver et mes réservations",           icon: "📅", bg: "#e8faf7", color: "#085041", url: null, action: "salles" },
    messages:  { title: "Messagerie",                desc: "Équipe Hiptown et collègues",            icon: "💬", bg: "#eef2ff", color: "#4338ca", url: null, action: "messages" },
    msgteam:   { title: "Messagerie",                desc: "Équipe et clients",                      icon: "💬", bg: "#eef2ff", color: "#4338ca", url: null, action: "messages" },
    mesresa:   { title: "Mes réservations",            desc: "Ce mois-ci et à venir",          icon: "📅", bg: "#e0f2fe", color: "#0369a1", url: null, action: "mesresa" },
    factures:  { title: "Mes factures",              desc: "Consultez vos factures",                 icon: "📄", bg: "#e0f2fe", color: "#0369a1", url: "https://billing.stripe.com/p/login/00gg13amLdHUgIUcMM" },
    mesinfos:  { title: "Mes informations",          desc: "Mon contrat, mes factures",              icon: "👤", bg: "#e0f2fe", color: "#0369a1", url: null, action: "mesinfos" },
    infocowork:{ title: "Informations du coworking", desc: "Équipements, espaces et services",       icon: "🏢", bg: "#f0f0ff", color: "#4338ca", url: null, action: "infocowork" },
    incident:  { title: "Signaler un incident",      desc: "Signalez un dysfonctionnement",          icon: "⚠️", bg: "#fee2e2", color: "#dc2626", url: "https://noteforms.com/forms/nabo0609-emergence-cw-dcepd5" },
    info:      { title: "Informations",              desc: "Guides pratiques & équipements",         icon: "ℹ️", bg: "#f0f0ff", color: "#4338ca", url: null, action: "info" },
    salleinfo: { title: "Utilisation des salles",    desc: "Internet, écran, sortie...",             icon: "🗓️", bg: "#e0f2fe", color: "#0369a1", url: null, action: "salleinfo" },
    services:  { title: "Mes services",              desc: "Inclus et en option",                    icon: "✨", bg: "#f0fdf4", color: "#166534", url: null, action: "services" },
    complem:   { title: "Services en option",        desc: "Parking, espace commun...",              icon: "➕", bg: "#fff7ed", color: "#c2410c", url: null, action: "complem" },
    adresses:  { title: "Les bonnes adresses",       desc: "Restaurants, cafés, services...",        icon: "📍", bg: "#fce7f3", color: "#be185d", url: "https://www.google.com/maps/d/edit?mid=1qkXCeH3ESbRKg0VrPkCHDOGk9paZ4d8&usp=sharing" },
    avis:      { title: "⭐ Laisser un avis Google", desc: "Partagez votre expérience !",            icon: "⭐", bg: "#fef9c3", color: "#854d0e", url: "https://g.page/r/CU4ouN9TY1R8EBM/review", wide: true },
    hiptools:  { title: "Outils Hiptown",            desc: "Facturation, organisation, plateformes", icon: "🛠️", bg: "#1e1847", color: "#ffe700", url: null, action: "hiptools" },
    hipespaces:{ title: "Sites",                     desc: "NABO02 à NABO08",                        icon: "🏢", bg: "#f0f0ff", color: "#4338ca", url: null, action: "hipespaces" },
    gestion:   { title: "Gestion",                   desc: "Comptes, salles, services et devis",         icon: "🔑", bg: "#fee2e2", color: "#dc2626", url: null, action: "gestion" },
    suivitaches: { title: "Suivi des tâches",        desc: "Point hebdo",                            icon: "✅", bg: "#eef2ff", color: "#4338ca", url: "https://app.notion.com/p/Point-hebdo-C-me-218924b0918980778b0ce7b69863b061" },
  };

  // Grilles tarifaires (tuile « Tarifs » de la page « Salle de réunion »)
  const TARIFS_IMAGES = [
    { title: "Tarifs salles de réunion", src: "https://drive.google.com/thumbnail?id=13iZvHQuzoO4M7Za6OEEtyJUBF-1Tv6ho&sz=w2000" },
    { title: "Tarifs Coworking",         src: "https://drive.google.com/thumbnail?id=1_3o3qzOX8H569Vudn1cZs06z7WqVkQM7&sz=w2000" },
  ];

  // Affiche des crédits coworking (tuile « Utilisation des crédits » de la page « Salle de réunion »)
  const CREDITS_IMAGES = [
    { title: "Utilisation des crédits", src: "https://drive.google.com/thumbnail?id=1Y-x7rwfUIdR1HAjPNYy_tHBgykkqkFD3&sz=w2000" },
  ];

  const SPACE_TILES = {
    salle:     ["accueil", "salles", "messages", "adresses", "services", "avis"],
    coworking: ["salles", "messages", "accueil", "mesinfos", "infocowork", "marcel", "incident", "adresses", "avis"],
    hiptown:   ["hiptools", "hipespaces", "gestion", "msgteam", "salles", "mesresa", "accueil", "incident"],
  };

  // Tuiles réservées au personnel Hiptown (jamais affichées à un client, même ajoutées à la main)
  const STAFF_ONLY_TILES = ["gestion"];
  // Anciennes cases de réservation, en double avec « Salle de réunion » chez les clients
  const RESA_DUPLICATES = ["resasalle", "resacowork", "mesresa"];

  // Titre d'une tuile, pour la page Gestion > Statistiques (statistiques.js)
  window.tileTitle = function (id) { return TILE_DEFS[id] ? TILE_DEFS[id].title : ""; };

  // Liste des cases et cases par défaut, pour Gestion > Cases de l'accueil (cases-ville.js)
  window.tileCatalog = function () {
    return Object.keys(TILE_DEFS).map(function (id) { return { id: id, title: TILE_DEFS[id].title, desc: TILE_DEFS[id].desc }; });
  };
  window.defaultTiles = function (space) { return (SPACE_TILES[space] || []).slice(); };

  // ── Données des sites ─────────────────────────────────
  const SITES = {
    nabo02: { name: "NABO02 — Place de la Bourse CCI Tetris", tools: [
      { cat: "❤️ Ticketing", items: [
        { label: "Ticketing", url: "https://app.notion.com/p/2c3924b0918981069b78f7e7ab4f2c20?v=2c3924b0918981f381f4000c9b409a27" },
      ]},
      { cat: "⚠️ Incident", items: [
        { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo02-tetris-jll-fevbuf" },
      ]},
      { cat: "☕ Services", items: [
        { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
      ]},
    ] },
    nabo03: { name: "NABO03 — Ferrere", tools: [
      { cat: "❤️ Ticketing", items: [
        { label: "Ticketing", url: "https://app.notion.com/p/2c3924b091898107b833c9fc721d719c?v=32d924b0918980b2b2d7000cce3faf90" },
      ]},
      { cat: "⚠️ Incident", items: [
        { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo03-arago-consulting-6nazps" },
      ]},
      { cat: "☕ Services", items: [
        { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
      ]},
    ] },
    nabo04: { name: "NABO04 — Chartrons", tools: [
      { cat: "❤️ Ticketing", items: [
        { label: "Mano Mano", url: "https://app.notion.com/p/2c3924b0918981498988f55f27fbaf57?v=310924b0918980dbbcb4000c165c81f2" },
        { label: "Asphalte",  url: "https://app.notion.com/p/2c3924b09189810bb139e0a88e28720b?v=36d924b091898069b2e0000c9e89cff2" },
      ]},
      { cat: "⚠️ Incident", items: [
        { label: "Mano Mano", url: "https://noteforms.com/forms/nabo04-mano-mano-pojfed" },
        { label: "Asphalte",  url: "https://noteforms.com/forms/nabo04-asphalte-1b81x7" },
      ]},
      { cat: "☕ Services", items: [
        { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
      ]},
    ] },
    nabo05: { name: "NABO05 — Place de la Bourse CCI KBRW", tools: [
      { cat: "❤️ Ticketing", items: [
        { label: "Ticketing", url: "https://app.notion.com/p/2c3924b0918981b3b15fecf4aa81dd58?v=2c3924b0918981eeb057000cca807c25" },
      ]},
      { cat: "⚠️ Incident", items: [
        { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo05-kbrw-wz2oyz" },
      ]},
      { cat: "☕ Services", items: [
        { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
      ]},
    ] },
    nabo06: {
      name: "NABO06 — Émergence",
      tools: [
        { cat: "🏗️ Gestion du site", items: [
          { label: "SOONE",     url: "https://gestion.soone.io/#/site/13255/mode/0/bat/17640" },
          { label: "Equans",    url: "https://axicontact.equans.fr/fr" },
        { label: "Ticketing Mail", url: "https://docs.google.com/email-layouts/d/1YRtE7mRD0MEx6Ppy_ZVJJFQ5oKTL65MnKjC-f_Cx6Po/edit" },
        { label: "Ticketing",      url: "https://app.notion.com/p/2c3924b0918981b3b238f0caae907739?v=380924b0918980cc9ff1000c09a3e59e" },
        { label: "Gestion des tickets clients", url: "https://app.notion.com/p/2c3924b0918981b3b238f0caae907739?v=380924b0918980cc9ff1000c09a3e59e&pvs=28" },
        ]},
        { cat: "❤️ Ticketing", items: [
          { label: "Ticketing", url: "https://app.notion.com/p/2c3924b0918981b3b238f0caae907739?v=380924b0918980cc9ff1000c09a3e59e" },
        ]},
        { cat: "⚠️ Incident", items: [
          { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo0609-emergence-cw-dcepd5" },
        ]},
        { cat: "🪪 Badges", items: [
          { label: "Scaleway",  url: "https://docs.google.com/spreadsheets/d/1ABaAxGiDw2IT9CcrVjlalasT3DszaVrQ0IYWUT7q28g/edit?gid=0#gid=0" },
          { label: "Coworking", url: "https://docs.google.com/spreadsheets/d/1inKYBGIAUy2B8HWuBZgRIKz1u8CtEYzasQExHmBgyJE/edit?gid=0#gid=0" },
        ]},
        { cat: "💰 Commercial", items: [
          { label: "Créer un devis", url: "https://docs.google.com/spreadsheets/d/18w1TEuTH3PgPQiS93DUVZ3j-67dOGzMOC3cKp0fzgGI/edit?gid=382742302#gid=382742302" },
          { label: "Facture DG",    url: "https://docs.google.com/spreadsheets/d/1cGdu68qtmZLC0ez3a56RKh0sq2GtytA896TcALCeopg/edit?gid=11173933#gid=11173933" },
          { label: "CRM",           url: "https://hiptown.nocrm.io/login" },
          { label: "Compte",        url: "https://docs.google.com/spreadsheets/d/1XKVAcpBn54BIh2q-jH8ApQXHPIKWx0Vlhz-yf4Xvr3Y/edit?gid=0#gid=0" },
        ]},
        { cat: "☕ Services", items: [
          { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
        ]},
      ]
    },
    nabo07: { name: "NABO07 — Tourny", tools: [
      { cat: "❤️ Ticketing", items: [
        { label: "Ticketing", url: "https://app.notion.com/p/2c3924b0918981cc9e3af1836016a6d5?v=2c3924b0918981c9ad6c000c1f7dede5" },
      ]},
      { cat: "⚠️ Incident", items: [
        { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo07-exalt-ej4cok" },
      ]},
      { cat: "☕ Services", items: [
        { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
      ]},
    ] },
    nabo08: {
      name: "NABO08 — Madéra",
      tools: [
        { cat: "❤️ Ticketing", items: [
          { label: "Ticketing", url: "https://app.notion.com/p/2c3924b0918981ee8c48fa270b982535?v=2c3924b09189817f9084000c3192e0f3" },
        ]},
        { cat: "⚠️ Incident", items: [
          { label: "Signaler un incident", url: "https://noteforms.com/forms/nabo08-madera-8kb3kh" },
        ]},
        { cat: "☕ Services", items: [
          { label: "Café et thé", url: "https://docs.google.com/spreadsheets/d/1Ep0WrXIHGhrn6wZ845F7h3KL7jCHwgbqdlMpZ9a82Y4/edit?gid=1103668669#gid=1103668669" },
        ]},
      ]
    },
    // Marseille : outils à ajouter site par site (comme Bordeaux)
    pama01: { name: "PAMA01", tools: [] },
    pama02: { name: "PAMA02 — Coworking", tools: [] },
    pama03: { name: "PAMA03", tools: [] },
    pama04: { name: "PAMA04", tools: [] },
    pama05: { name: "PAMA05", tools: [] },
    pama06: { name: "PAMA06", tools: [] },
    pama07: { name: "PAMA07", tools: [] },
    pama08: { name: "PAMA08", tools: [] },
    pama09: { name: "PAMA09", tools: [] },
    pama10: { name: "PAMA10", tools: [] },
    pama11: { name: "PAMA11", tools: [] },
    pama12: { name: "PAMA12", tools: [] },
    pama13: { name: "PAMA13", tools: [] },
  };

  // ── État ──────────────────────────────────────────────
  let currentSpace       = null;
  let currentClientId    = null;
  let currentCity        = null; // ville du compte (PORTAIL.cities), null pour l'admin général
  let currentExtraTiles  = [];
  let currentHiddenTiles = [];
  let dragSrc            = null;

  // ── Helpers ───────────────────────────────────────────
  function hideAll() {
    [stepWelcome, stepChoice, stepDashboard, stepInfo, stepServices, stepMesInfos, stepContrat, stepInfoCowork,
     stepSalleInfo, stepHiptownOutils, stepHiptownEspaces, stepSiteDetail, stepResaCowork, stepMesResa, stepResaSalle, stepSalles, stepMessagerie,
     document.getElementById("step-contacts")]
    .forEach(function(s) { if (s) s.hidden = true; });
    eventsBanner.hidden = true;
  }

  // ── Accueil : Connexion ou Inscription ────────────────
  // Connexion : e-mail + mot de passe, l'espace s'ouvre selon le compte (app-auth.js).
  // Inscription : on choisit d'abord le type de compte (step-choice).
  welcomeConnexionBtn.addEventListener("click", function () { window.openLoginScreen(); });
  welcomeInscriptionBtn.addEventListener("click", function () { window.openSignupChoice(); });

  backFromChoice.addEventListener("click", function () {
    hideAll(); stepWelcome.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ── Inscription : type de compte ──────────────────────
  choiceSalle.addEventListener("click", function () { window.openSignupScreen("salle"); });
  choiceCoworking.addEventListener("click", function () { window.openSignupScreen("coworking"); });
  // L'équipe ne s'inscrit pas elle-même : une phrase sous les cartes renvoie vers la connexion
  document.getElementById("choice-team-login").addEventListener("click", function () { window.openLoginScreen(); });

  // ── Dashboard ─────────────────────────────────────────
  /**
   * En-tête du tableau de bord : photo (ou initiales), nom de la personne,
   * entreprise et espace. Rappelée par app-auth.js après une modification du profil.
   * client.photo est déjà vérifiée (isSafePhoto) par app-auth.js.
   */
  function renderIdentity(client) {
    companyBadge.style.backgroundColor = client.color;
    companyBadge.style.color           = client.textColor;
    companyBadge.style.backgroundImage = client.photo ? 'url("' + client.photo + '")' : "";
    companyBadge.textContent           = client.photo ? "" : client.initials;
    welcomeTitle.textContent           = client.displayName;
    welcomeNickname.textContent        = client.nickname || "";
    welcomeNickname.hidden             = !client.nickname;
    welcomeSub.textContent             = client.subtitle;
  }

  function showDashboard(client) {
    currentClientId = client.id;
    currentCity = client.city || null;
    renderIdentity(client);
    buildTiles(currentSpace, client.id);
    // La barre de communication suit le tableau de bord (communications.js)
    hideAll(); stepDashboard.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  logoutBtn.addEventListener("click", function () {
    currentSpace = null; currentClientId = null; currentCity = null;
    hideAll(); stepWelcome.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ── Tuiles ────────────────────────────────────────────
  function getSavedOrder(clientId, tileIds) {
    try {
      const saved = localStorage.getItem("tiles_" + clientId);
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return tileIds;
  }

  function saveOrder(clientId) {
    const order = Array.from(tilesGrid.querySelectorAll(".tile")).map(function(c) { return c.getAttribute("data-id"); });
    localStorage.setItem("tiles_" + clientId, JSON.stringify(order));
  }

  // ── Affichage d'images en plein écran (lightbox) ───────
  // Les grilles s'affichent les unes sous les autres, on fait défiler.
  function openImageModal(images) {
    let modal = document.getElementById("image-modal-overlay");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "image-modal-overlay";
      modal.style.cssText = "position:fixed;inset:0;background:rgba(21,15,51,0.9);overflow-y:auto;z-index:1000;padding:56px 16px 24px;";
      modal.innerHTML =
        '<button id="image-modal-close" aria-label="Fermer" style="position:fixed;top:12px;right:16px;background:none;border:none;color:#fff;font-size:28px;cursor:pointer;">✕</button>' +
        '<div id="image-modal-list" style="max-width:900px;margin:0 auto;"></div>';
      document.body.appendChild(modal);
      modal.addEventListener("click", function (e) { if (e.target === modal) modal.style.display = "none"; });
      document.getElementById("image-modal-close").addEventListener("click", function () { modal.style.display = "none"; });
    }
    document.getElementById("image-modal-list").innerHTML = images.map(function (img) {
      return '<h3 style="color:#fff;margin:0 0 10px;font-size:18px;">' + img.title + '</h3>' +
        '<img src="' + img.src + '" alt="' + img.title + '" style="width:100%;height:auto;border-radius:8px;display:block;margin-bottom:24px;"/>';
    }).join("");
    modal.scrollTop = 0;
    modal.style.display = "block";
  }

  /** Page « Salle de réunion » : « Utilisation » et « Tarifs » réservées aux clients salle de réunion,
   *  « Utilisation des crédits » aux coworkers et à l'équipe. */
  function openSalles() {
    const isSalle = currentSpace === "salle";
    document.getElementById("salles-usage").hidden   = !isSalle;
    document.getElementById("salles-tarifs").hidden  = !isSalle;
    document.getElementById("salles-credits").hidden = isSalle;
    stepSalles.hidden = false;
  }

  /** Ouvre la page d'une tuile (ou d'un bouton de la page « Salle de réunion »). */
  function openTileAction(action) {
    hideAll();
    if (action === "info")       stepInfo.hidden           = false;
    if (action === "services")   openServices(false);
    if (action === "complem")    openServices(true);
    if (action === "mesinfos")   stepMesInfos.hidden       = false;
    if (action === "infocowork") stepInfoCowork.hidden     = false;
    if (action === "salleinfo")  stepSalleInfo.hidden      = false;
    if (action === "hiptools")   stepHiptownOutils.hidden  = false;
    if (action === "hipespaces") stepHiptownEspaces.hidden = false;
    if (action === "resacowork") stepResaCowork.hidden     = false;
    if (action === "mesresa")    stepMesResa.hidden        = false;
    if (action === "resasalle")  stepResaSalle.hidden      = false;
    if (action === "salles")     openSalles();
    if (action === "messages")   stepMessagerie.hidden     = false;
    document.dispatchEvent(new CustomEvent("hiptown-tile-action", { detail: action }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Texte de la tuile « Sites » : les sites de la ville du compte (ex. « PAMA01 à PAMA13 »). */
  function sitesTileDesc() {
    const cities = currentCity ? [currentCity] : Object.keys(PORTAIL.cities || {});
    const ranges = cities.map(function (c) {
      const ids = Object.keys((PORTAIL.cities[c] || {}).sites || {});
      return ids.length ? ids[0].toUpperCase() + " à " + ids[ids.length - 1].toUpperCase() : "";
    }).filter(Boolean);
    return ranges.join(", ") || TILE_DEFS.hipespaces.desc;
  }

  function buildTiles(space, clientId) {
    tilesGrid.innerHTML = "";
    // Cases choisies par l'admin de la ville (Gestion > Cases de l'accueil, cases-ville.js) ;
    // sans réglage pour la ville, les cases par défaut ci-dessus
    const cityIds = window.cityTilesFor ? window.cityTilesFor(currentCity, space) : null;
    const baseIds = (cityIds || SPACE_TILES[space] || []).filter(function (id) { return TILE_DEFS[id]; });
    // La case Gestion reste toujours affichée pour l'équipe
    if (space === "hiptown" && !baseIds.includes("gestion")) baseIds.push("gestion");

    // Personnalisation par utilisateur (définie dans sa fiche Firestore)
    const extra  = currentExtraTiles  || [];
    const hidden = currentHiddenTiles || [];

    let tileIds = baseIds.slice();
    // Une tuile réservée au personnel Hiptown n'est jamais ajoutée à un compte client
    extra.forEach(function(id) {
      if (tileIds.includes(id)) return;
      if (space !== "hiptown" && STAFF_ONLY_TILES.includes(id)) return;
      tileIds.push(id);
    });
    tileIds = tileIds.filter(function(id) { return !hidden.includes(id); });
    // Clients : une seule case pour réserver. « Salle de réunion » (réserver + prochaine réunion,
    // crédits, mes réservations) remplace les anciennes cases de réservation ajoutées en plus.
    if (space !== "hiptown" && tileIds.includes("salles")) {
      tileIds = tileIds.filter(function(id) { return !RESA_DUPLICATES.includes(id); });
    }

    const order   = getSavedOrder(clientId, tileIds);
    const sorted  = order.filter(function(id) { return tileIds.includes(id); });
    tileIds.forEach(function(id) { if (!sorted.includes(id)) sorted.push(id); });

    sorted.forEach(function (id) {
      let tile = TILE_DEFS[id];
      if (!tile) return;
      // Accueil visiteurs : la page de la ville du compte (Bordeaux pour l'admin général) ;
      // pas de tuile pour une ville qui n'a pas encore de page
      if (id === "accueil") {
        const url = (PORTAIL.accueilPages || {})[currentCity || PORTAIL.defaultSite];
        if (!url) return;
        tile = Object.assign({}, tile, { url: url });
      }
      // Équipe Hiptown : « Mes réservations » devient « Salle de réunion » (taux d'occupation,
      // réservations de toutes les salles et gestion des salles, mes-reservations.js)
      if (id === "mesresa" && space === "hiptown") {
        tile = Object.assign({}, tile, { title: "Salle de réunion", desc: "Occupation, réservations et salles" });
      }

      const el = document.createElement("a");
      el.className = "tile" + (tile.wide ? " tile-wide" : "");
      el.href      = tile.url || "#";
      el.setAttribute("data-id", id);
      el.setAttribute("data-stat", id); // clic compté pour le compte connecté (statistiques.js)
      el.draggable = true;
      if (tile.url) el.target = "_blank";

      el.innerHTML =
        '<div class="tile-drag-hint">⠿</div>' +
        '<div class="tile-icon" style="background:' + tile.bg + ';color:' + tile.color + ';">' + tile.icon + '</div>' +
        '<div class="tile-title">' + tile.title + '</div>' +
        '<div class="tile-desc">' + (id === "hipespaces" ? sitesTileDesc() : tile.desc) + '</div>';

      if (tile.action) {
        el.addEventListener("click", function (e) {
          e.preventDefault();
          openTileAction(tile.action);
        });
      }

      // Desktop drag
      el.addEventListener("dragstart", function (e) { dragSrc = this; this.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; });
      el.addEventListener("dragend",   function ()  { this.classList.remove("dragging"); tilesGrid.querySelectorAll(".tile").forEach(function(c) { c.classList.remove("drag-over"); }); saveOrder(currentClientId); });
      el.addEventListener("dragover",  function (e) { e.preventDefault(); if (this !== dragSrc) { tilesGrid.querySelectorAll(".tile").forEach(function(c) { c.classList.remove("drag-over"); }); this.classList.add("drag-over"); } });
      el.addEventListener("drop",      function (e) {
        e.preventDefault();
        if (this !== dragSrc) {
          const all = Array.from(tilesGrid.querySelectorAll(".tile"));
          if (all.indexOf(dragSrc) < all.indexOf(this)) tilesGrid.insertBefore(dragSrc, this.nextSibling);
          else tilesGrid.insertBefore(dragSrc, this);
        }
      });

      // Mobile long press
      var longPressTimer, clone, isDragging = false;
      el.addEventListener("touchstart", function (e) {
        if (e.touches.length !== 1) return;
        var t = e.touches[0]; var self = this;
        longPressTimer = setTimeout(function () {
          isDragging = true; dragSrc = self;
          clone = self.cloneNode(true);
          clone.style.cssText = "position:fixed;opacity:0.7;pointer-events:none;z-index:9999;width:" + self.offsetWidth + "px;left:" + (t.clientX - self.offsetWidth/2) + "px;top:" + (t.clientY - self.offsetHeight/2) + "px;border-radius:14px;";
          document.body.appendChild(clone);
          self.classList.add("dragging");
          if (navigator.vibrate) navigator.vibrate(50);
        }, 500);
      }, { passive: true });
      el.addEventListener("touchmove", function (e) {
        if (!isDragging) { clearTimeout(longPressTimer); return; }
        e.preventDefault();
        var t = e.touches[0];
        clone.style.left = (t.clientX - dragSrc.offsetWidth/2) + "px";
        clone.style.top  = (t.clientY - dragSrc.offsetHeight/2) + "px";
        var tgt = document.elementFromPoint(t.clientX, t.clientY);
        var tileTgt = tgt ? tgt.closest(".tile") : null;
        tilesGrid.querySelectorAll(".tile").forEach(function(c) { c.classList.remove("drag-over"); });
        if (tileTgt && tileTgt !== dragSrc) tileTgt.classList.add("drag-over");
      }, { passive: false });
      el.addEventListener("touchend", function (e) {
        clearTimeout(longPressTimer);
        if (!isDragging) return;
        var t = e.changedTouches[0];
        var tgt = document.elementFromPoint(t.clientX, t.clientY);
        var tileTgt = tgt ? tgt.closest(".tile") : null;
        if (tileTgt && tileTgt !== dragSrc) {
          var all = Array.from(tilesGrid.querySelectorAll(".tile"));
          if (all.indexOf(dragSrc) < all.indexOf(tileTgt)) tilesGrid.insertBefore(dragSrc, tileTgt.nextSibling);
          else tilesGrid.insertBefore(dragSrc, tileTgt);
        }
        if (clone) { clone.remove(); clone = null; }
        dragSrc.classList.remove("dragging");
        tilesGrid.querySelectorAll(".tile").forEach(function(c) { c.classList.remove("drag-over"); });
        saveOrder(currentClientId);
        isDragging = false;
      }, { passive: true });
      el.addEventListener("touchcancel", function () {
        clearTimeout(longPressTimer);
        if (clone) { clone.remove(); clone = null; }
        if (dragSrc) dragSrc.classList.remove("dragging");
        tilesGrid.querySelectorAll(".tile").forEach(function(c) { c.classList.remove("drag-over"); });
        isDragging = false;
      }, { passive: true });

      tilesGrid.appendChild(el);
    });
  }

  // ── Mes services : une page, partie « inclus » puis partie « en option » ──
  function openServices(scrollToOptions) {
    hideAll(); stepServices.hidden = false;
    // Les repas avec une réunion ne concernent que la réservation coworking
    document.getElementById("option-repas-reunion").hidden = currentSpace !== "coworking";
    // La corbeille de fruits est réservée aux coworkers (pas aux clients salle de réunion)
    document.getElementById("service-fruits").hidden = currentSpace === "salle";
    if (scrollToOptions) document.getElementById("services-options").scrollIntoView({ behavior: "smooth" });
  }

  // ── Cases regroupées (espace coworking) ────────────────
  function showStep(step) {
    hideAll(); step.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  document.getElementById("open-info-equipements").addEventListener("click", function (e) { e.preventDefault(); showStep(stepInfo); });
  document.getElementById("open-mes-services").addEventListener("click", function (e) { e.preventDefault(); openServices(false); window.scrollTo({ top: 0, behavior: "smooth" }); });
  // « Mon contrat » : rempli par app-auth.js (données de l'entreprise)
  document.getElementById("open-mon-contrat").addEventListener("click", function (e) {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent("hiptown-tile-action", { detail: "contrat" }));
    showStep(stepContrat);
  });
  document.getElementById("back-from-contrat").addEventListener("click", function () { showStep(stepMesInfos); });

  // ── Retours ───────────────────────────────────────────
  [backFromHipOutils, backFromHipEspaces,
   document.getElementById("back-from-mes-infos"), document.getElementById("back-from-info-cowork"),
   document.getElementById("back-from-salles")].forEach(function (btn) {
    btn.addEventListener("click", function () { showStep(stepDashboard); });
  });
  // Réserver, « Mes prochaines réservations » et « Utilisation des salles » : retour à la page « Salle de réunion »
  [backFromResaCowork, backFromSalleInfo, document.getElementById("back-from-mes-resa"), document.getElementById("back-from-resa-salle")].forEach(function (btn) {
    btn.addEventListener("click", function () { openTileAction("salles"); });
  });
  // Page « Salle de réunion » : clients salle -> outil de réservation ; coworkers et équipe -> réservation sans paiement
  document.getElementById("salles-book").addEventListener("click", function (e) {
    e.preventDefault();
    openTileAction(currentSpace === "salle" ? "resasalle" : "resacowork");
  });
  document.getElementById("salles-mine").addEventListener("click", function (e) {
    e.preventDefault();
    openTileAction("mesresa");
  });
  document.getElementById("salles-usage").addEventListener("click", function (e) {
    e.preventDefault();
    openTileAction("salleinfo");
  });
  document.getElementById("salles-tarifs").addEventListener("click", function (e) {
    e.preventDefault();
    openImageModal(TARIFS_IMAGES);
  });
  document.getElementById("salles-credits").addEventListener("click", function (e) {
    e.preventDefault();
    openImageModal(CREDITS_IMAGES);
  });
  // En coworking, « Informations » et « Mes services » sont rangées dans « Informations du coworking »
  [backFromInfo, backFromServ].forEach(function (btn) {
    btn.addEventListener("click", function () { showStep(currentSpace === "coworking" ? stepInfoCowork : stepDashboard); });
  });

  backFromSiteDetail.addEventListener("click", function () {
    hideAll(); stepHiptownEspaces.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // ── Sites ─────────────────────────────────────────────
  // Une rubrique par ville et une carte par site, d'après PORTAIL.cities (config.js) :
  // pour ajouter un site (IFPA01, ARLY01...), il suffit de l'ajouter dans config.js.
  // Reconstruite aussi quand les sites enregistrés par les admins de ville arrivent (sites.js).
  var SUIVI_SITES_URL = "https://docs.google.com/spreadsheets/d/1kSqZlOv1uvlL-8Q4PtGjqLOTz0-_iMezAPrrHnNjOr4/edit?gid=2091960551#gid=2091960551";
  window.rebuildSitesPage = function buildSitesPage() {
    var holder = document.getElementById("sites-by-city");
    var filter = document.getElementById("sites-city-filter");
    // On garde la ville affichée (sinon, après un ajout de site, la page revenait à Bordeaux)
    var activeBtn = filter.querySelector(".sites-city-btn.active");
    var keepCity = activeBtn ? activeBtn.getAttribute("data-city") : null;
    holder.innerHTML = ""; filter.innerHTML = "";
    var esc = function (t) { var d = document.createElement("div"); d.textContent = t; return d.innerHTML; };
    // Une couleur par ville (pastille du bouton de ville)
    var COLORS = ["#e6c800", "#3cc4ad", "#8b7be0", "#5b9cf0", "#f08a5d", "#e66a9f"];
    var addresses = PORTAIL.siteAddresses || {};
    Object.keys(PORTAIL.cities || {}).forEach(function (cityId, i) {
      var city = PORTAIL.cities[cityId];
      var ids = Object.keys(city.sites || {});
      var color = COLORS[i % COLORS.length];
      // Une ville sans site garde sa rubrique (vide) : son admin peut y ajouter le premier site.
      // En tête : bandeau marine de la ville (nom, nombre de sites, Contacts, Suivi des sites, Gérer).
      holder.insertAdjacentHTML("beforeend",
        '<div class="sites-city" data-city="' + esc(cityId) + '">' +
          '<div class="sites-hero' + (city.image ? ' has-img' : '') + '">' +
            (city.image ? '<img class="sites-hero-img" src="' + esc(city.image) + '" alt="" loading="lazy">' : '') +
            '<h3 class="sites-city-title">' + esc(city.name) + '</h3>' +
            '<p class="sites-hero-count"></p>' +
            '<div class="sites-hero-actions">' +
              '<a class="sites-hero-btn" href="' + SUIVI_SITES_URL + '" target="_blank" rel="noopener">📊 Suivi des sites</a>' +
            '</div>' +
          '</div>' +
          (ids.length ? '' : '<p class="profile-help">Aucun site pour l\'instant.</p>') +
          '<div class="sites-grid">' + ids.map(function (id) {
            var parts = city.sites[id].split(" — ");
            var code = parts[0];
            var name = parts.slice(1).join(" — ");
            var sub = [code, addresses[id]].filter(Boolean).join(" · ");
            return '<button type="button" class="site-card" data-site="' + esc(id) + '">' +
              '<span class="site-num">' + esc(code.slice(-2)) + '</span>' +
              '<span class="site-text"><span class="site-code">' + esc(name || code) + '</span>' +
              '<span class="site-name">' + esc(name ? sub : (addresses[id] || "")) + '</span></span>' +
              '<span class="site-chev" aria-hidden="true">›</span></button>';
          }).join("") + '</div>' +
        '</div>');
      filter.insertAdjacentHTML("beforeend",
        '<button type="button" class="sites-city-btn" data-city="' + esc(cityId) + '">' +
          '<i style="background:' + color + '"></i>' + esc(city.name) + ' <small>' + ids.length + '</small></button>');
    });
    if (keepCity && holder.querySelector('.sites-city[data-city="' + keepCity + '"]')) window.showSitesCity(keepCity);
  };
  window.rebuildSitesPage();

  // Page « Sites » : affiche une seule ville (boutons en haut quand on voit plusieurs villes).
  // Appelée par app-auth.js avec la liste des villes visibles par le compte connecté.
  window.showSitesCity = function (cityId) {
    document.querySelectorAll("#step-hiptown-espaces .sites-city").forEach(function (g) {
      g.classList.toggle("sites-city-off", g.getAttribute("data-city") !== cityId);
    });
    document.querySelectorAll("#sites-city-filter .sites-city-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-city") === cityId);
    });
    // Nombre de sites visibles par le compte (l'équipe d'un site n'en voit qu'une partie)
    document.querySelectorAll("#step-hiptown-espaces .sites-city").forEach(function (g) {
      var n = g.querySelectorAll(".site-card:not([hidden])").length;
      g.querySelector(".sites-hero-count").textContent = n + (n > 1 ? " sites" : " site");
    });
    // Bouton « Gérer les sites » de la ville affichée (sites.js)
    document.dispatchEvent(new CustomEvent("hiptown-sites-city", { detail: cityId }));
  };
  document.getElementById("sites-city-filter").addEventListener("click", function (e) {
    var btn = e.target.closest(".sites-city-btn");
    if (btn) window.showSitesCity(btn.getAttribute("data-city"));
  });

  document.getElementById("sites-by-city").addEventListener("click", function (e) {
    var card = e.target.closest(".site-card");
    if (!card) return;
    (function () {
      var siteId = card.getAttribute("data-site");
      var cityOf = Object.keys(PORTAIL.cities || {}).find(function (c) { return (PORTAIL.cities[c].sites || {})[siteId]; });
      // Nom : celui de la liste des sites (modifiable par l'admin de ville) ; outils : SITES ci-dessus
      var site   = cityOf ? { name: PORTAIL.cities[cityOf].sites[siteId], tools: (SITES[siteId] || {}).tools || [] } : SITES[siteId];
      if (!site) return;
      siteDetailTitle.textContent = site.name;
      siteDetailTools.innerHTML   = "";

      if (site.tools.length === 0) {
        siteDetailTools.innerHTML = '<p style="color:#94a3b8;text-align:center;padding:20px;">Outils à venir...</p>';
      } else {
        site.tools.forEach(function (cat) {
          var div = document.createElement("div");
          div.className = "info-card";
          var bodyHtml = cat.items.map(function (item) {
            return '<a class="info-item" href="' + item.url + '" target="_blank">🔗 ' + item.label + '</a>';
          }).join("");
          div.innerHTML =
            '<div class="info-card-header">' +
            '<span class="info-card-title">' + cat.cat + '</span>' +
            '<span class="info-chevron">▼</span>' +
            '</div>' +
            '<div class="info-card-body" hidden>' + bodyHtml + '</div>';
          div.querySelector(".info-card-header").addEventListener("click", function() {
            var body = this.nextElementSibling;
            var chev = this.querySelector(".info-chevron");
            body.hidden = !body.hidden;
            chev.textContent = body.hidden ? "▼" : "▲";
          });
          siteDetailTools.appendChild(div);
        });
      }

      hideAll(); stepSiteDetail.hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    })();
  });

  // ── Recherche outils Hiptown ──────────────────────────
  var outilsSearch = document.getElementById("outils-search");
  if (outilsSearch) {
    outilsSearch.addEventListener("input", function () {
      var q = this.value.trim().toLowerCase();
      var cards = document.querySelectorAll(".outil-card");
      cards.forEach(function (card) {
        var name = (card.getAttribute("data-name") || "") + " " + card.textContent.toLowerCase();
        card.style.display = (!q || name.includes(q)) ? "" : "none";
      });
      document.querySelectorAll(".outils-category").forEach(function (cat) {
        var visible = Array.from(cat.querySelectorAll(".outil-card")).some(function(c) { return c.style.display !== "none"; });
        cat.style.display = visible ? "" : "none";
      });
      var vide = document.getElementById("outils-vide");
      if (vide) vide.hidden = Array.from(cards).some(function (c) { return c.style.display !== "none"; });
    });
  }

  // ── Accordéons statiques ──────────────────────────────
  document.querySelectorAll(".info-card-header").forEach(function (header) {
    header.addEventListener("click", function () {
      var body = this.parentElement.querySelector(".info-card-body");
      var chev = this.querySelector(".info-chevron");
      body.hidden = !body.hidden;
      chev.textContent = body.hidden ? "▼" : "▲";
    });
  });

  // ── Pont vers app-auth.js ──────────────────────────────
  window.hideAll = hideAll;
  // Reconstruit les cases de l'accueil (réglage de la ville arrivé ou modifié, cases-ville.js)
  window.rebuildTiles = function () { if (currentSpace && currentClientId) buildTiles(currentSpace, currentClientId); };
  window.openTileAction = openTileAction;
  window.renderIdentity = renderIdentity;
  window.showDashboardFromAuth = function (client, space) {
    currentSpace       = space;
    // En coworking, « Informations » et « Mes services » reviennent à « Informations du coworking »
    backFromInfo.textContent = backFromServ.textContent = space === "coworking" ? "Coworking" : "Accueil";
    currentExtraTiles  = client.extraTiles  || [];
    currentHiddenTiles = client.hiddenTiles || [];
    showDashboard(client);
  };

})();
