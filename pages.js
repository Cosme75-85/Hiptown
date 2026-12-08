// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Pages intérieures dans l'esprit de l'accueil
// ═══════════════════════════════════════════════════════
//  Les émojis des cartes (cases des pages, cartes d'outils, services) deviennent des icônes
//  au trait jaunes dans un rond bleu marine (style.css), comme les actions rapides de l'accueil.
//  L'émoji du titre de chaque page est retiré : le titre reste seul, en grand.
//  Un émoji sans icône correspondante est gardé tel quel, dans un rond clair.
//  Aucun autre fichier n'a besoin d'appeler ce module : il observe les pages.

(function () {
  "use strict";
  const main = document.querySelector("main");
  if (!main || !window.MutationObserver) return;

  // Émoji (sans variante) → icône de nav.js (window.navIcon)
  const EMOJI_ICON = {
    "🗓": "cal", "📅": "cal", "💶": "euro", "💳": "card", "📝": "doc", "📄": "doc", "🧾": "doc", "📎": "clip",
    "ℹ": "info", "✨": "spark", "📘": "book", "👥": "users", "🏢": "bld", "🏷": "tag", "🚪": "door", "☕": "coffee",
    "📊": "chart", "📈": "chart", "🎄": "gift", "👁": "eye", "📡": "wifi", "📋": "clipb", "🌵": "plant",
    "🔔": "bell", "🍽": "food", "🥡": "food", "🚲": "bike", "🖨": "print", "💧": "drop", "🌐": "globe", "🚿": "shower",
    "🍎": "apple", "📞": "phone", "🧑‍💼": "user", "🅿": "park", "🥐": "croiss", "🔑": "key", "⚠": "alert",
    "📍": "pin", "💬": "msg", "👤": "user", "🛠": "tools", "➕": "plus", "⭐": "star",
  };
  const ICON_BOXES = "section:not(#step-dashboard) .tile-icon, .outil-logo, .service-card-icon";
  const LEADING_EMOJI = /^\s*(?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍(?:\p{Extended_Pictographic})|\p{Emoji_Modifier})*\s*/u;

  function iconFor(text) {
    const key = String(text || "").trim().replace(/️/g, "");
    return EMOJI_ICON[key] || null;
  }

  function convertBox(box) {
    if (box.dataset.ic) return;
    const hasImage = !!box.querySelector("img");
    const name = hasImage ? null : iconFor(box.textContent);
    box.dataset.ic = name ? "line" : "keep";
    if (name && window.navIcon) {
      box.innerHTML = window.navIcon(name);
      box.removeAttribute("style"); // fonds colorés d'origine (cases de la page Salle de réunion)
    }
  }

  /** Titre de page : l'émoji du début est retiré (le texte change parfois, il est revu à chaque fois). */
  function cleanTitle(title) {
    const first = title.firstChild;
    if (!first || first.nodeType !== 3) return;
    const cleaned = first.nodeValue.replace(LEADING_EMOJI, "");
    if (cleaned !== first.nodeValue) first.nodeValue = cleaned;
  }

  function run() {
    main.querySelectorAll(ICON_BOXES).forEach(convertBox);
    main.querySelectorAll(".step-title").forEach(cleanTitle);
  }

  let pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; run(); });
  }).observe(main, { subtree: true, childList: true, characterData: true });
  run();
})();
