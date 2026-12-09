// ═══════════════════════════════════════════════════════
//  PORTAIL HIPTOWN — Pages intérieures : en-tête illustré
// ═══════════════════════════════════════════════════════
//  En haut de chaque page ouverte depuis l'accueil, un grand bandeau citron (style.css, « .page-hero ») :
//   - le bouton retour devient un lien « ‹ Accueil » ;
//   - le titre de la page, en grand, avec une phrase d'explication ;
//   - l'émoji du titre, en très grand, dans un rond bleu nuit ;
//   - sur certaines pages, le bouton de l'action principale (ex. « Réserver une salle »).
//  Le bouton retour et le titre d'origine sont déplacés dans le bandeau (mêmes id, mêmes clics) :
//  les autres fichiers continuent de les modifier comme avant.
//  Aucun autre fichier n'a besoin d'appeler ce module : il observe les pages.

(function () {
  "use strict";
  const main = document.querySelector("main");
  if (!main || !window.MutationObserver) return;

  // Écrans sans compte connecté : pas de bandeau
  const SKIP = ["step-welcome", "step-choice", "step-site", "step-auth", "step-pending", "step-dashboard", "step-resa-salle"];

  // Phrase sous le titre, par page
  const SUBTITLES = {
    "step-salles": "Réservez en quelques secondes, confirmation immédiate par email.",
    "step-resa-cowork": "Choisissez une salle et un jour libre.",
    "step-mes-resa": "Vos réunions de ce mois-ci et à venir.",
    "step-messagerie": "Écrivez à l'équipe Hiptown ou à vos collègues.",
    "step-info-cowork": "Équipements, services et livret d'accueil.",
    "step-info": "Tout pour bien utiliser les équipements.",
    "step-services": "Ce qui est inclus et ce que vous pouvez ajouter.",
    "step-salle-info": "Internet, écran, accès : tout ce qu'il faut savoir.",
    "step-mes-infos": "Votre contrat et vos factures.",
    "step-contrat": "Les informations de votre contrat.",
    "step-hiptown-outils": "Les outils de l'équipe Hiptown.",
    "step-hiptown-espaces": "Les sites Hiptown et leurs contacts.",
    "step-contacts": "Les personnes à joindre sur chaque site.",
    "step-gestion": "Comptes, entreprises, salles et réglages du portail.",
    "step-settings": "Fond, couleur des cases et notifications.",
    "step-profile": "Votre photo, votre nom et vos coordonnées.",
  };

  // Action principale, mise en avant dans le bandeau : id de la case qu'elle déclenche
  const MAIN_ACTION = { "step-salles": "salles-book" };

  // Émoji du grand rond quand le titre n'en a pas
  const DEFAULT_ART = { "step-profile": "👤", "step-info": "ℹ️" };

  const LEADING_EMOJI = /^\s*((?:\p{Extended_Pictographic}|\p{Regional_Indicator})(?:️|‍\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*/u;

  function build(section) {
    const back = section.querySelector(":scope > .back-btn");
    const title = section.querySelector(":scope > .step-title");
    if (!back || !title) return;

    const hero = document.createElement("div");
    hero.className = "page-hero";
    const text = document.createElement("div");
    text.className = "page-hero-text";
    back.classList.add("page-hero-back");
    text.append(back, title);
    if (SUBTITLES[section.id]) {
      const sub = document.createElement("p");
      sub.className = "page-hero-sub";
      sub.textContent = SUBTITLES[section.id];
      text.append(sub);
    }
    const tileId = MAIN_ACTION[section.id];
    const tile = tileId && document.getElementById(tileId);
    if (tile) {
      const cta = document.createElement("button");
      cta.type = "button";
      cta.className = "page-hero-cta";
      cta.innerHTML = '<span class="page-hero-cta-label"></span><span class="page-hero-cta-arrow" aria-hidden="true">→</span>';
      cta.querySelector(".page-hero-cta-label").textContent = (tile.querySelector(".tile-title") || tile).textContent.trim();
      cta.addEventListener("click", () => tile.click());
      tile.classList.add("tile-in-hero"); // déjà dans le bandeau : retirée de la liste
      text.append(cta);
    }
    const art = document.createElement("div");
    art.className = "page-hero-art";
    art.setAttribute("aria-hidden", "true");
    hero.append(text, art);
    section.prepend(hero);
    section.classList.add("has-hero");
    refresh(section);
  }

  /** Titre : l'émoji du début passe dans le grand rond (le titre change parfois : revu à chaque fois). */
  function refresh(section) {
    const title = section.querySelector(".page-hero .step-title");
    const art = section.querySelector(".page-hero-art");
    if (!title || !art) return;
    const first = title.firstChild;
    if (first && first.nodeType === 3) {
      const m = first.nodeValue.match(LEADING_EMOJI);
      if (m) {
        first.nodeValue = first.nodeValue.slice(m[0].length);
        section.dataset.heroArt = m[1];
      }
    }
    const emoji = section.dataset.heroArt || DEFAULT_ART[section.id] || "";
    if (art.textContent !== emoji) art.textContent = emoji;
    art.hidden = !emoji;
  }

  function run() {
    main.querySelectorAll(":scope > section").forEach(section => {
      if (SKIP.includes(section.id)) return;
      if (section.classList.contains("has-hero")) refresh(section);
      else build(section);
    });
  }

  let pending = false;
  new MutationObserver(function () {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; run(); });
  }).observe(main, { subtree: true, childList: true, characterData: true });
  run();
})();
