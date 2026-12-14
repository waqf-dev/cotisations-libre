// Calcul de l'état des cotisations d'une période (le même calcul sert dans le logiciel de bureau).
// Période « 2026 » = janvier à décembre 2026 ; « 2026-2027 » = septembre 2026 à août 2027.
//  - engagement mensuel avec montant : un versement attendu par mois écoulé ; manquants = mois écoulés sans versement ;
//  - engagement annuel avec montant : à jour quand le total versé atteint le montant ;
//  - libre ou sans engagement : à jour dès qu'un versement existe dans la période.
(function (racine) {
  "use strict";
  const NOMS_MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
  function moisDe(periode) {
    const m = String(periode || "").match(/^(\d{4})(?:-(\d{4}))?$/); if (!m) return [];
    const a = +m[1];
    if (!m[2]) return Array.from({ length: 12 }, (_, i) => ({ an: a, mois: i + 1 }));
    return Array.from({ length: 12 }, (_, i) => { const k = (8 + i) % 12; return { an: k >= 8 ? a : a + 1, mois: k + 1 }; });
  }
  function moisEcoules(periode, jour = new Date()) {
    const n = jour.getFullYear() * 12 + jour.getMonth();
    return moisDe(periode).filter((x) => x.an * 12 + x.mois - 1 <= n);
  }
  // Renvoie, pour chaque adhérent : {a, e, verses (non annulés), total, moisPayes:Set, manquants:[mois], etat, libelle, relance (dernière), du}
  function etats(d, periode, jour = new Date()) {
    const ecoules = moisEcoules(periode, jour).map((x) => x.mois);
    const mp = moisDe(periode), der = mp[mp.length - 1], fin = der ? `${der.an}-${String(der.mois).padStart(2, "0")}-31` : "";
    const E = new Map(d.engagements.filter((e) => e.periode === periode).map((e) => [e.adherent_id, e]));
    const V = new Map(), R = new Map();
    for (const c of d.cotisations) if (c.periode === periode && !c.annule) { if (!V.has(c.adherent_id)) V.set(c.adherent_id, []); V.get(c.adherent_id).push(c); }
    for (const r of d.relances) if (r.periode === periode) { const x = R.get(r.adherent_id); if (!x || r.le > x.le) R.set(r.adherent_id, r); }
    return d.adherents.map((a) => {
      const e = E.get(a.id) || null, verses = V.get(a.id) || [];
      const total = verses.reduce((s, c) => s + Number(c.montant), 0);
      const moisPayes = new Set(verses.filter((c) => c.mois).map((c) => c.mois));
      let etat = "ajour", libelle = "À jour", manquants = [], du = 0;
      if (e && e.frequence === "mensuel" && e.montant) {
        manquants = ecoules.filter((m) => !moisPayes.has(m)); du = manquants.length * Number(e.montant);
        if (manquants.length) { etat = manquants.length >= 2 ? "retard" : "attente"; libelle = manquants.length === 1 ? "1 mois manquant" : manquants.length + " mois manquants"; }
      } else if (e && e.frequence === "annuel" && e.montant) {
        du = Math.max(0, Number(e.montant) - total);
        if (!total) { etat = "retard"; libelle = "Rien versé"; } else if (du > 0.009) { etat = "attente"; libelle = "Partiel"; }
      } else if (!verses.length) { etat = "retard"; libelle = "Rien versé"; }
      // Inactif : sauf s'il avait un engagement sur cette période (ex. parti en 2026 : reste « rien versé » en 2025)
      if (!a.actif && !e) { etat = "inactif"; libelle = "Inactif"; }
      else if (!e && !verses.length && fin && a.date_adhesion > fin) { etat = "inactif"; libelle = "Pas encore adhérent"; }
      return { a, e, verses, total, moisPayes, manquants, etat, libelle, relance: R.get(a.id) || null, du };
    });
  }
  const nomMois = (m) => NOMS_MOIS[m - 1] || "";
  const COTIS = { moisDe, moisEcoules, etats, nomMois, NOMS_MOIS };
  if (typeof module !== "undefined" && module.exports) module.exports = COTIS; else racine.COTIS = COTIS;
})(typeof window !== "undefined" ? window : globalThis);
