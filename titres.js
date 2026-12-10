// Titres des pages comme sur « Salle de réunion » : petit lien « ‹ Accueil »,
// grand titre posé sur le fond (sans émoji) et phrase d'explication en dessous.
(function () {
  var EMOJI = /^\s*(?:\p{Extended_Pictographic}|️|‍)+\s*/u;
  function nettoyer(titre) {
    var t = titre.firstChild;
    if (t && t.nodeType === 3 && EMOJI.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(EMOJI, "");
  }
  document.querySelectorAll(".container > section").forEach(function (section) {
    var retour = section.querySelector(":scope > .back-btn");
    var titre = section.querySelector(":scope > .step-title");
    if (!retour || !titre || titre.tagName !== "H2") return;
    section.classList.add("titre-e");
    nettoyer(titre);
    // Certains titres changent ensuite (Messagerie, Mes réservations, fiche d'un site)
    new MutationObserver(function () { nettoyer(titre); })
      .observe(titre, { childList: true, characterData: true, subtree: true });
  });
})();
