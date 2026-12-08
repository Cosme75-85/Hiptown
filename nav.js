// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Navigation : onglets en bas (téléphone), menu à gauche (ordinateur)
// ═══════════════════════════════════════════════════════
// Le menu reprend les cases de l'accueil du compte connecté (#tiles-grid, construites par app.js) :
//  - ordinateur (900 px et plus) : menu fixe à gauche avec l'accueil, toutes les cases et « Mon compte » ;
//  - téléphone : barre d'onglets en bas avec Accueil, Réserver, Messages, Gestion (équipe) et Mon compte.
// Un clic sur un élément du menu fait exactement ce que fait la case correspondante.
// Aucun autre fichier n'a besoin d'appeler ce module : il observe les cases et l'écran affiché.

(function () {
  "use strict";
  if (!window.MutationObserver) return;

  const main = document.querySelector("main");
  const grid = document.getElementById("tiles-grid");
  if (!main || !grid) return;

  // Écrans visibles sans être connecté : pas de menu
  const PUBLIC_STEPS = ["step-welcome", "step-choice", "step-auth", "step-pending", "step-site"];

  // Icônes au trait (24 × 24), une par type de case
  const ICONS = {
    home:  '<path d="M3 10.5 12 3l9 7.5V21H3Z"/><path d="M9 21v-7h6v7"/>',
    cal:   '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    list:  '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 15h8M8 18h5"/>',
    msg:   '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
    bell:  '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
    user:  '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    bld:   '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h16.9a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
    pin:   '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
    star:  '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z"/>',
    doc:   '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    info:  '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    spark: '<path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2Z"/><path d="M19 17v4M17 19h4"/>',
    plus:  '<circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/>',
    tools: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9Z"/>',
    key:   '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    check: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m9 12 2 2 4-4"/>',
    link:  '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    gear:  '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    out:   '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  };
  const TILE_ICON = {
    accueil: "bell", marcel: "link", resasalle: "cal", resacowork: "cal", salles: "cal", messages: "msg",
    msgteam: "msg", mesresa: "list", factures: "doc", mesinfos: "user", infocowork: "bld", incident: "alert",
    info: "info", salleinfo: "info", services: "spark", complem: "plus", adresses: "pin", avis: "star",
    hiptools: "tools", hipespaces: "bld", gestion: "key", suivitaches: "check",
  };

  // Écran affiché → case qui l'ouvre (pour mettre l'élément du menu en surbrillance)
  const STEP_TILES = {
    "step-salles": ["salles"], "step-resa-salle": ["resasalle", "salles"], "step-resa-cowork": ["resacowork", "salles"],
    "step-mes-resa": ["mesresa", "salles"], "step-messagerie": ["messages", "msgteam"],
    "step-mes-infos": ["mesinfos"], "step-contrat": ["mesinfos"], "step-info-cowork": ["infocowork"],
    "step-info": ["info", "infocowork"], "step-services": ["services", "infocowork"], "step-salle-info": ["salleinfo", "salles"],
    "step-hiptown-outils": ["hiptools"], "step-hiptown-espaces": ["hipespaces"], "step-site-detail": ["hipespaces"],
    "step-contacts": ["hipespaces"],
  };
  const GESTION_STEPS = /^step-(gestion|admin|companies|reductions|communications)/;
  const ACCOUNT_STEPS = ["step-profile", "step-settings"];

  // Onglets du téléphone : la première case de chaque groupe, avec un nom court
  const MOBILE_GROUPS = [
    { ids: ["salles", "resasalle", "resacowork", "mesresa"], label: "Réserver" },
    { ids: ["messages", "msgteam"], label: "Messages" },
    { ids: ["gestion"], label: "Gestion" },
  ];

  // Menu de l'ordinateur : rubrique de chaque case (les autres restent en haut) et nom court
  const DESKTOP_SECTION = {
    infocowork: "Infos pratiques", info: "Infos pratiques", salleinfo: "Infos pratiques", services: "Infos pratiques",
    complem: "Infos pratiques", adresses: "Infos pratiques", incident: "Infos pratiques", avis: "Infos pratiques",
    marcel: "Infos pratiques", mesinfos: "Mon compte", factures: "Mon compte", mesresa: "Mon compte",
  };
  const SECTIONS = ["", "Infos pratiques", "Mon compte"];
  const DESKTOP_LABEL = {
    salles: "Réserver", resasalle: "Réserver", resacowork: "Réserver", messages: "Messages", msgteam: "Messages",
    infocowork: "Le coworking", adresses: "Bonnes adresses", avis: "Laisser un avis", hipespaces: "Sites",
  };

  const nav = document.createElement("nav");
  nav.id = "nav-portail";
  nav.className = "nav-portail";
  nav.setAttribute("aria-label", "Navigation du portail");
  nav.hidden = true;
  document.body.appendChild(nav);

  function svg(name) {
    return '<svg class="nav-ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || ICONS.info) + "</svg>";
  }

  function escapeHtml(text) {
    const d = document.createElement("div");
    d.textContent = text == null ? "" : String(text);
    return d.innerHTML;
  }

  function visibleStep() {
    const sections = main.querySelectorAll('section[id^="step-"]');
    for (let i = 0; i < sections.length; i++) if (!sections[i].hidden) return sections[i].id;
    return null;
  }

  /** Affiche l'accueil (tableau de bord) en masquant tous les autres écrans. */
  function goHome() {
    main.querySelectorAll('section[id^="step-"]').forEach(function (s) { s.hidden = s.id !== "step-dashboard"; });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /** Fait ce que fait la case : un lien s'ouvre tel quel, une page part de l'accueil puis s'ouvre. */
  function openTile(id) {
    const tile = grid.querySelector('.tile[data-id="' + id + '"]');
    if (!tile) return;
    const isLink = tile.getAttribute("href") && tile.getAttribute("href") !== "#";
    if (!isLink) goHome();
    tile.click();
  }

  function clickById(id) {
    const el = document.getElementById(id);
    if (el) el.click();
  }

  /** Éléments du menu d'après les cases affichées sur l'accueil. */
  function items() {
    const tiles = Array.from(grid.querySelectorAll(".tile[data-id]"));
    const list = [{ order: 0, key: "home", label: "Accueil", icon: "home", mobile: true, desktop: true, run: goHome,
                    match: function (step) { return step === "step-dashboard"; } }];
    const used = {};
    tiles.forEach(function (tile) {
      const id = tile.getAttribute("data-id");
      const title = (tile.querySelector(".tile-title") || {}).textContent || id;
      const badge = tile.querySelector(".tile-badge");
      const group = MOBILE_GROUPS.find(function (g) { return g.ids.includes(id); });
      const isMobile = !!group && !used[group.label];
      if (isMobile) used[group.label] = true;
      list.push({
        order: group ? MOBILE_GROUPS.indexOf(group) + 1 : 5,
        key: "tile-" + id, label: DESKTOP_LABEL[id] || title.replace(/^⭐\s*/, "").trim(), short: group ? group.label : null,
        section: DESKTOP_SECTION[id] || "",
        icon: TILE_ICON[id] || "info", mobile: isMobile, desktop: true, tileId: id, groupIds: group ? group.ids : [id],
        badge: badge && !badge.hidden ? badge.textContent : "",
        run: function () { openTile(id); },
      });
    });
    list.push({ order: 9, key: "account", label: "Mon compte", icon: "user", mobile: true, desktop: false,
                run: function () { clickById("profile-link"); },
                match: function (step) { return ACCOUNT_STEPS.includes(step); } });
    list.push({ key: "profile", label: "Mon profil", icon: "user", mobile: false, desktop: true, section: "Mon compte",
                run: function () { clickById("profile-link"); },
                match: function (step) { return step === "step-profile"; } });
    list.push({ section: "Mon compte", key: "settings", label: "Paramètres", icon: "gear", mobile: false, desktop: true,
                run: function () { clickById("settings-link"); },
                match: function (step) { return step === "step-settings"; } });
    list.push({ section: "Mon compte", key: "logout", label: "Déconnexion", icon: "out", mobile: false, desktop: true,
                run: function () { clickById("logout-btn"); }, match: function () { return false; } });
    // Ordre du menu de l'ordinateur : par rubrique, dans l'ordre des cases (les onglets du téléphone suivent --o)
    return list.map(function (item, i) { return { item: item, i: i }; }).sort(function (a, b) {
      return (SECTIONS.indexOf(a.item.section || "") - SECTIONS.indexOf(b.item.section || "")) || (a.i - b.i);
    }).map(function (x) { return x.item; });
  }

  /** L'élément correspond-il à l'écran affiché ? Sur téléphone, un onglet couvre tout son groupe. */
  function isActive(item, step, onMobile) {
    if (item.match) return item.match(step);
    if (item.tileId === "gestion") return GESTION_STEPS.test(step);
    const owners = STEP_TILES[step] || [];
    if (onMobile && item.mobile) return item.groupIds.some(function (id) { return owners.includes(id); });
    // Sinon, la première case de l'accueil qui ouvre cet écran
    const first = owners.find(function (id) { return grid.querySelector('.tile[data-id="' + id + '"]'); });
    return first === item.tileId;
  }

  let current = [];
  let lastHtml = "";
  const desktopQuery = window.matchMedia("(min-width: 900px)");

  function render() {
    const step = visibleStep();
    const show = !!step && !PUBLIC_STEPS.includes(step) && grid.children.length > 0;
    nav.hidden = !show;
    document.body.classList.toggle("nav-on", show);
    if (!show) return;
    current = items();
    const onMobile = !desktopQuery.matches;
    let html = '<div class="nav-logo"><img src="Logo%20Hiptown%20site.png" alt="Hiptown"/></div><div class="nav-list">';
    let section = "";
    current.forEach(function (item, i) {
      if (item.desktop && (item.section || "") !== section) {
        section = item.section || "";
        if (section) html += '<div class="nav-group">' + escapeHtml(section) + "</div>";
      }
      const cls = "nav-item" + (item.mobile ? " nav-m" : "") + (item.desktop ? " nav-d" : "") +
                  (isActive(item, step, onMobile) ? " on" : "");
      html += '<button type="button" class="' + cls + '" data-i="' + i + '" style="--o:' + (item.order == null ? 5 : item.order) + '">' + svg(item.icon) +
        '<span class="nav-label nav-label-d">' + escapeHtml(item.label) + "</span>" +
        '<span class="nav-label nav-label-m">' + escapeHtml(item.short || item.label) + "</span>" +
        (item.badge ? '<span class="nav-badge">' + escapeHtml(item.badge) + "</span>" : "") + "</button>";
    });
    html += "</div>";
    if (html !== lastHtml) { nav.innerHTML = html; lastHtml = html; }
    addTileIcons();
  }

  /** Icône au trait sur chaque case : affichée à la place de l'émoji sur ordinateur (style.css). */
  function addTileIcons() {
    grid.querySelectorAll(".tile[data-id]").forEach(function (tile) {
      if (tile.querySelector(".tile-line")) return;
      const span = document.createElement("span");
      span.className = "tile-line";
      span.innerHTML = svg(TILE_ICON[tile.getAttribute("data-id")] || "info");
      tile.insertBefore(span, tile.firstChild);
    });
  }

  nav.addEventListener("click", function (e) {
    const btn = e.target.closest(".nav-item");
    if (!btn) return;
    const item = current[Number(btn.getAttribute("data-i"))];
    if (item) item.run();
  });

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; render(); });
  }

  // Écran affiché (attribut hidden des sections) et cases de l'accueil (ajout, ordre, pastilles)
  new MutationObserver(function (records) {
    if (records.some(function (r) { return r.target === nav || nav.contains(r.target); })) return;
    schedule();
  }).observe(main, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"], characterData: true });
  if (desktopQuery.addEventListener) desktopQuery.addEventListener("change", schedule);
  render();
})();
